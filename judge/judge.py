#!/usr/bin/env python3
"""Máy chấm IAI CodeLab chạy trên GitHub Actions.

Mã sinh viên chỉ được mount vào container. Bộ test nằm trong bộ nhớ của tiến
trình chủ, không gắn vào container. Kết quả test ẩn không kèm dữ liệu vào/ra.
"""

from __future__ import annotations

import base64
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from compare import match_output  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
MAX_SOURCE = 30000
MAX_OUTPUT = 1_000_000
MAX_STDERR = 8_000
REPORT_FIELD = 800

LANGS = {
    "python": {"file": "main.py", "image": "python:3.12-alpine"},
    "cpp": {"file": "main.cpp", "image": "gcc:14"},
    "c": {"file": "main.c", "image": "gcc:14"},
    "java": {"file": "Main.java", "image": "eclipse-temurin:21-jdk-alpine"},
}


class JudgeError(Exception):
    def __init__(self, verdict, message, public_report=None, compile_log=""):
        super().__init__(message)
        self.verdict = verdict
        self.message = message
        self.public_report = public_report or []
        self.compile_log = compile_log


def load_event():
    path = os.environ.get("GITHUB_EVENT_PATH", "")
    if not path:
        raise JudgeError("SYSTEM", "Thiếu GITHUB_EVENT_PATH")
    with open(path, "r", encoding="utf-8") as handle:
        event = json.load(handle)
    payload = event.get("client_payload") or event.get("inputs") or {}
    if not isinstance(payload, dict):
        raise JudgeError("SYSTEM", "Payload không hợp lệ")
    return payload


def decode_source(payload):
    raw = payload.get("source_b64") or ""
    if not raw or len(raw) > MAX_SOURCE * 2:
        raise JudgeError("CE", "Mã nguồn rỗng hoặc quá dài")
    try:
        source = base64.b64decode(raw, validate=True).decode("utf-8")
    except Exception as exc:
        raise JudgeError("CE", "Không đọc được mã nguồn base64") from exc
    if "\x00" in source:
        raise JudgeError("CE", "Mã nguồn chứa ký tự không hợp lệ")
    if len(source) > MAX_SOURCE:
        raise JudgeError("CE", "Mã nguồn vượt quá 30000 ký tự")
    return source


def load_json(path):
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def load_problem(problem_id):
    if not re.fullmatch(r"[A-Z][A-Z0-9-]{1,30}", problem_id):
        raise JudgeError("SYSTEM", "Mã bài không hợp lệ")
    folder = ROOT / "problems" / problem_id
    meta_path = folder / "problem.json"
    if not meta_path.is_file():
        raise JudgeError("SYSTEM", "Không tìm thấy bộ test của bài")
    meta = load_json(meta_path)
    public = load_json(folder / "public" / "tests.json")
    private_path = folder / "private" / "tests.json"
    private = load_json(private_path) if private_path.is_file() else []
    if meta.get("id") != problem_id:
        raise JudgeError("SYSTEM", "Bộ test không khớp mã bài")
    return meta, public, private


def program_of(language, student):
    text = student.replace("\r\n", "\n")
    if not text.endswith("\n"):
        text += "\n"
    if language == "python":
        return text, "main.py", None
    if language == "c":
        return text, "main.c", None
    if language == "cpp":
        return text, "main.cpp", None
    if language == "java":
        if not re.search(r"public\s+class\s+Main\b", text):
            raise JudgeError("CE", "Java cần public class Main và không được đặt package.")
        return text, "Main.java", "Main"
    raise JudgeError("CE", "Ngôn ngữ không được hỗ trợ")


def clip(text, limit=REPORT_FIELD):
    text = "" if text is None else str(text)
    if len(text) <= limit:
        return text
    return text[:limit] + "\n…(đã cắt)"


def callback(body):
    url = os.environ.get("GAS_CALLBACK_URL", "").strip()
    secret = os.environ.get("JUDGE_SECRET", "").strip()
    if not url or not secret:
        print("CALLBACK_SKIPPED")
        return
    body = dict(body)
    body["action"] = "callback"
    body["secret"] = secret
    data = json.dumps(body, ensure_ascii=False).encode("utf-8")
    request = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "text/plain;charset=utf-8"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=40) as response:
            print("CALLBACK", response.status)
    except urllib.error.HTTPError as exc:
        print("CALLBACK_HTTP", exc.code)
    except Exception as exc:
        print("CALLBACK_ERROR", type(exc).__name__)


def kill_container(name):
    if not name:
        return
    subprocess.run(
        ["docker", "rm", "-f", name],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=False,
    )


def run_container(name, image, args, mounts, stdin_bytes, timeout_s, memory_mb, pids, readonly, as_root):
    cmd = [
        "docker", "run", "--rm", "--name", name,
        "--network", "none",
        "--cap-drop", "ALL",
        "--security-opt", "no-new-privileges",
        "--memory", f"{int(memory_mb)}m",
        "--memory-swap", f"{int(memory_mb)}m",
        "--cpus", "1" if as_root else "0.75",
        "--pids-limit", str(pids),
        "-w", "/tmp",
        "--tmpfs", "/tmp:rw,exec,size=128m",
        "-i",
    ]
    if not as_root:
        cmd.extend(["--user", "65534:65534"])
    if readonly:
        cmd.append("--read-only")
    for host, guest, mode in mounts:
        cmd.extend(["-v", f"{host}:{guest}:{mode}"])
    cmd.append(image)
    cmd.extend(args)

    proc = subprocess.Popen(
        cmd,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    stderr_box = {"data": b""}
    state = {"tle": False}

    def drain_err():
        chunks = []
        size = 0
        while True:
            piece = proc.stderr.read(4096)
            if not piece:
                break
            size += len(piece)
            if size <= MAX_STDERR:
                chunks.append(piece)
        stderr_box["data"] = b"".join(chunks)

    def write_in():
        try:
            if stdin_bytes:
                view = memoryview(stdin_bytes)
                sent = 0
                while sent < len(view):
                    wrote = proc.stdin.write(view[sent:sent + 65536])
                    if not wrote:
                        break
                    sent += wrote
            proc.stdin.close()
        except Exception:
            try:
                proc.stdin.close()
            except Exception:
                pass

    def on_timeout():
        state["tle"] = True
        kill_container(name)

    timer = threading.Timer(timeout_s, on_timeout)
    err_thread = threading.Thread(target=drain_err, daemon=True)
    in_thread = threading.Thread(target=write_in, daemon=True)
    err_thread.start()
    in_thread.start()
    timer.start()
    stdout = bytearray()
    overflow = False
    try:
        while True:
            piece = proc.stdout.read(65536)
            if not piece:
                break
            stdout.extend(piece)
            if len(stdout) > MAX_OUTPUT:
                overflow = True
                kill_container(name)
                break
        proc.wait(timeout=15)
    except Exception:
        kill_container(name)
        try:
            proc.wait(timeout=10)
        except Exception:
            proc.kill()
    finally:
        timer.cancel()
    in_thread.join(timeout=2)
    err_thread.join(timeout=2)
    stderr = stderr_box["data"].decode("utf-8", errors="replace")
    out_text = bytes(stdout[:MAX_OUTPUT]).decode("utf-8", errors="replace")
    code = proc.returncode
    if overflow:
        return {"status": "OLE", "stdout": out_text, "stderr": stderr}
    if state["tle"] or code in (124, 137, 143):
        return {"status": "TLE", "stdout": out_text, "stderr": stderr}
    if code != 0:
        return {"status": "RE", "stdout": out_text, "stderr": stderr, "code": code}
    return {"status": "OK", "stdout": out_text, "stderr": stderr}


class Session:
    def __init__(self, language):
        self.language = language
        self.tmp = tempfile.TemporaryDirectory(prefix="iai-")
        root = Path(self.tmp.name)
        self.src = root / "src"
        self.out = root / "out"
        self.src.mkdir()
        self.out.mkdir()
        os.chmod(self.src, 0o755)
        os.chmod(self.out, 0o777)
        self.image = LANGS[language]["image"]
        self.prefix = f"iai{os.getpid()}"
        self.filename = LANGS[language]["file"]
        self.run_class = "Main"
        self.prepared = None

    def prepare(self, source, filename, run_class):
        key = (source, filename, run_class)
        if key == self.prepared:
            return
        for old in self.src.iterdir():
            old.unlink()
        for old in self.out.iterdir():
            if old.is_file():
                old.unlink()
        path = self.src / filename
        path.write_text(source, encoding="utf-8")
        os.chmod(path, 0o644)
        self.filename = filename
        self.run_class = run_class or "Main"
        self.prepared = None
        self.compile(source)
        self.prepared = key

    def close(self):
        kill_container(self.prefix + "-c")
        self.tmp.cleanup()

    def compile(self, source):
        if self.language == "python":
            return
        if self.language == "cpp":
            script = f"g++ -O2 -std=c++17 -pipe -o /out/main /src/{self.filename} && chmod 755 /out/main"
        elif self.language == "c":
            script = f"gcc -O2 -std=c11 -pipe -lm -o /out/main /src/{self.filename} && chmod 755 /out/main"
        else:
            if "public class Main" not in source and "class Main" not in source:
                raise JudgeError("CE", "Bài Java cần lớp Main để chạy test.", compile_log=self.filename)
            script = f"javac -encoding UTF-8 -d /out /src/{self.filename} && chmod -R a+rX /out"
        result = run_container(
            name=self.prefix + "-c",
            image=self.image,
            args=["sh", "-c", script],
            mounts=[(str(self.src.resolve()), "/src", "ro"), (str(self.out.resolve()), "/out", "rw")],
            stdin_bytes=b"",
            timeout_s=30,
            memory_mb=768,
            pids=128,
            readonly=False,
            as_root=True,
        )
        if result["status"] != "OK":
            log = clip((result.get("stderr") or "") + "\n" + (result.get("stdout") or ""), 4000)
            if result["status"] == "TLE":
                raise JudgeError("CE", "Biên dịch quá thời gian.", compile_log=log)
            raise JudgeError("CE", "Biên dịch thất bại.", compile_log=log or "Không có log biên dịch")

    def run_case(self, stdin_text, time_limit_s, memory_mb, name_suffix):
        data = (stdin_text or "").encode("utf-8")
        if self.language == "python":
            mounts = [(str(self.src.resolve()), "/src", "ro")]
            args = ["python", "-I", "-B", "/src/main.py"]
        elif self.language == "java":
            mounts = [(str(self.out.resolve()), "/out", "ro")]
            args = [
                "java", "-Xmx192m", "-Xss512k",
                "-Duser.home=/tmp", "-Djava.io.tmpdir=/tmp",
                "-cp", "/out", self.run_class,
            ]
        else:
            mounts = [(str(self.out.resolve()), "/out", "ro")]
            args = ["/out/main"]
        inner = ["timeout", "-s", "KILL", str(max(1, int(time_limit_s))), *args]
        result = run_container(
            name=f"{self.prefix}-{name_suffix}",
            image=self.image,
            args=inner,
            mounts=mounts,
            stdin_bytes=data,
            timeout_s=time_limit_s + 2,
            memory_mb=memory_mb,
            pids=64,
            readonly=True,
            as_root=False,
        )
        err = (result.get("stderr") or "").lower()
        missing_timeout = result["status"] == "RE" and "timeout" in err and (
            "not found" in err or "can't execute" in err or "applet" in err
        )
        if missing_timeout:
            result = run_container(
                name=f"{self.prefix}-{name_suffix}b",
                image=self.image,
                args=args,
                mounts=mounts,
                stdin_bytes=data,
                timeout_s=time_limit_s + 2,
                memory_mb=memory_mb,
                pids=64,
                readonly=True,
                as_root=False,
            )
        return result


def shown_got(status, got):
    if status == "TLE":
        return "(quá thời gian)"
    if status == "OLE":
        return "(quá nhiều dữ liệu ra)"
    if status == "RE":
        return "(lỗi khi chạy)"
    return clip(got)


def row_for(case, status, got):
    return {
        "test": clip(case.get("test") or case.get("input") or "", 500),
        "ok": status == "AC",
        "status": status,
        "expected": clip(case.get("output") or ""),
        "got": shown_got(status, got),
        "hidden": False,
    }


def hidden_row(status):
    return {
        "test": "Hidden test",
        "ok": False,
        "status": status,
        "expected": "",
        "got": "",
        "hidden": True,
    }


def classify(result, expected, compare_mode):
    status = result["status"]
    if status == "OK":
        if match_output(expected or "", result.get("stdout") or "", compare_mode):
            return "AC"
        return "WA"
    if status in ("TLE", "OLE", "RE"):
        return status
    return "RE"


RANK = {"AC": 0, "WA": 1, "RE": 2, "TLE": 3, "OLE": 4}


def run_cases(session, student, tests, compare_mode, time_limit_s, memory_mb, label, reveal):
    report = []
    worst = "AC"
    source, filename, run_class = program_of(session.language, student)
    session.prepare(source, filename, run_class)
    for index, case in enumerate(tests, start=1):
        data = case.get("stdin")
        if data is None:
            data = case.get("input") or ""
        result = session.run_case(data, time_limit_s, memory_mb, f"{label}{index}")
        status = classify(result, case.get("output") or "", compare_mode)
        if RANK.get(status, 1) > RANK.get(worst, 0):
            worst = status
        if reveal:
            report.append(row_for(case, status, result.get("stdout") or ""))
        elif status != "AC":
            return status, report
    return worst, report


def finish(payload, verdict, message, public_report=None, compile_log=""):
    body = {
        "submissionId": payload.get("submission_id") or "",
        "verdict": verdict,
        "message": message,
        "publicReport": public_report or [],
        "compileLog": clip(compile_log, 4000),
    }
    print("VERDICT", verdict, payload.get("problem_id", ""), payload.get("language", ""))
    callback(body)


HIDDEN_TEXT = {
    "WA": "Có một test ẩn chưa đúng. Hệ thống không hiển thị dữ liệu của test ẩn.",
    "TLE": "Một test ẩn vượt quá thời gian. Hệ thống không chỉ ra test nào.",
    "RE": "Một test ẩn gặp lỗi khi chạy. Hệ thống không hiển thị stderr của test ẩn.",
    "OLE": "Một test ẩn in ra quá nhiều dữ liệu.",
}


def main():
    payload = {}
    try:
        if shutil.which("docker") is None:
            raise JudgeError("SYSTEM", "Runner không có Docker")
        payload = load_event()
        submission_id = str(payload.get("submission_id") or "")
        problem_id = str(payload.get("problem_id") or "")
        language = str(payload.get("language") or "").lower()
        mode = str(payload.get("mode") or "")
        if not re.fullmatch(r"[A-Za-z0-9-]{8,80}", submission_id):
            raise JudgeError("SYSTEM", "Mã lượt nộp không hợp lệ")
        if language not in LANGS:
            raise JudgeError("CE", "Ngôn ngữ không được hỗ trợ")
        if mode not in ("precheck", "submit"):
            raise JudgeError("SYSTEM", "Chế độ chấm không hợp lệ")
        source = decode_source(payload)
        meta, public, private = load_problem(problem_id)
        compare_mode = meta.get("compare") or "tokens"
        time_limit_ms = int(meta.get("timeLimitMs") or 2000)
        memory_mb = min(512, max(128, int(meta.get("memoryMb") or 256)))
        time_limit_s = max(1, int(round(time_limit_ms / 1000)))
        if not public:
            raise JudgeError("SYSTEM", "Bài không có test công khai")
        examples = [case for case in public if case.get("example")] or public
        session = Session(language)
        try:
            if mode == "precheck":
                verdict, report = run_cases(
                    session, source, examples, compare_mode, time_limit_s, memory_mb, "p", True
                )
                if verdict == "AC":
                    message = "Các ví dụ đều đúng. Đây chỉ là pre-check, chưa tính điểm."
                else:
                    message = "Có ví dụ chưa đúng."
                finish(payload, verdict, message, report)
                return
            verdict, report = run_cases(
                session, source, public, compare_mode, time_limit_s, memory_mb, "v", True
            )
            if verdict != "AC":
                finish(payload, verdict, "Your code must pass all tests to earn any marks. Try again.", report)
                return
            if private:
                secret, _ = run_cases(
                    session, source, private, compare_mode, time_limit_s, memory_mb, "h", False
                )
                if secret != "AC":
                    report.append(hidden_row(secret))
                    finish(payload, secret, HIDDEN_TEXT.get(secret, "Bài nộp chưa được chấp nhận."), report)
                    return
            finish(payload, "AC", "Passed all tests!", report)
        finally:
            session.close()
    except JudgeError as exc:
        finish(payload, exc.verdict, exc.message, exc.public_report, exc.compile_log)
        if exc.verdict == "SYSTEM":
            sys.exit(1)
    except Exception:
        print("INTERNAL", "unhandled")
        finish(payload, "SYSTEM", "Hệ thống chấm gặp sự cố. Hãy nộp lại sau.")
        sys.exit(1)


def selftest():
    assert match_output("1 2\n", "1   2", "tokens")
    assert not match_output("YES\n", "Yes", "exact")
    assert match_output("YES\n", "YES  ", "exact")
    assert match_output("3.0", "3.0001", "float")
    assert not match_output("3.0", "3.1", "float")
    source, filename, run_class = program_of("java", "public class Main {\n}\n")
    assert filename == "Main.java" and run_class == "Main" and source.endswith("\n")
    source, filename, _ = program_of("c", "int main(void){return 0;}")
    assert filename == "main.c"
    print("compare ok")


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        selftest()
    else:
        main()
