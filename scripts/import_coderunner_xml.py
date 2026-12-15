"""Chuyển gói Moodle XML của CodeRunner sang thư mục problems/<id>/.

Mỗi bài có problem.json (đề và ví dụ), public/tests.json và private/tests.json.
Lời giải mẫu không ghi vào file công khai.
"""

from __future__ import annotations

import json
import re
import shutil
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACKS = [
    ("python.xml", "OC-PY"),
    ("java.xml", "OC-JV"),
    ("c.xml", "OC-C"),
    ("cpp.xml", "OC-CPP"),
]
LANG = {
    "python3": "python",
    "java_program": "java",
    "java_method": "java",
    "java_class": "java",
    "c_program": "c",
    "c_function": "c",
    "cpp_program": "cpp",
    "cpp_function": "cpp",
}
LABEL = {"python": "Python", "java": "Java", "c": "C", "cpp": "C++"}
PROGRAM_STUB = {
    "python3": "import sys\n\n",
    "java_program": "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner in = new Scanner(System.in);\n\n    }\n}\n",
    "c_program": "#include <stdio.h>\n\nint main(void) {\n\n    return 0;\n}\n",
    "cpp_program": "#include <iostream>\nusing namespace std;\n\nint main() {\n\n    return 0;\n}\n",
}


def local(tag):
    return tag.split("}")[-1]


def inner_text(node):
    return "".join(node.itertext()) if node is not None else ""


def child_text(parent, name):
    for node in parent:
        if local(node.tag) == name:
            return inner_text(node)
    return ""


def clean_html(value):
    value = value.strip()
    value = re.sub(r"(?is)<script\b.*?>.*?</script>", "", value)
    value = re.sub(r"(?is)<style\b.*?>.*?</style>", "", value)
    value = re.sub(r"(?i)\s+on\w+\s*=\s*(\"[^\"]*\"|'[^']*')", "", value)
    return value.strip()


def stub(answer, runner):
    if runner in ("java_program", "c_program", "cpp_program"):
        return PROGRAM_STUB[runner]
    text = answer.strip()
    if runner == "python3":
        kept = []
        lines = text.splitlines()
        index = 0
        saw = False
        while index < len(lines):
            line = lines[index]
            if line.startswith(("import ", "from ")) or line.strip() == "":
                kept.append(line)
                index += 1
                continue
            if line.startswith(("def ", "class ")):
                saw = True
                kept.append(line)
                kept.append("    pass")
                index += 1
                while index < len(lines) and (lines[index][:1] in " \t" or lines[index].strip() == ""):
                    index += 1
                continue
            index += 1
        if saw:
            return "\n".join(kept).strip() + "\n"
        return PROGRAM_STUB["python3"]
    head = text.split("{", 1)[0].rstrip()
    return head + " {\n\n}\n"


def questions_of(path):
    root = ET.parse(path).getroot()
    found = []
    for node in root.iter():
        if local(node.tag) == "question" and node.attrib.get("type") == "coderunner":
            found.append(node)
    return found


def tests_of(question):
    rows = []
    for node in question.iter():
        if local(node.tag) != "testcase":
            continue
        fields = {local(child.tag): inner_text(child).strip() for child in node}
        hidden = fields.get("display", "").upper() == "HIDE"
        rows.append({
            "test": fields.get("testcode") or fields.get("stdin") or "",
            "stdin": fields.get("stdin") or "",
            "testcode": fields.get("testcode") or "",
            "output": fields.get("expected") or "",
            "example": node.attrib.get("useasexample") == "1" and not hidden,
            "hidden": hidden,
        })
    return rows


def convert():
    bank = ROOT / "problems"
    if bank.exists():
        shutil.rmtree(bank)
    bank.mkdir()
    catalog = []
    points = {}
    for filename, prefix in PACKS:
        nodes = questions_of(ROOT / "scripts" / "_packs" / filename)
        for index, question in enumerate(nodes, start=1):
            runner = child_text(question, "coderunnertype").strip()
            language = LANG[runner]
            title = re.sub(r"\s+", " ", child_text(question, "name")).strip()
            pid = f"{prefix}-{index:02d}"
            tests = tests_of(question)
            examples = [
                {"test": row["test"], "result": row["output"]}
                for row in tests if row["example"]
            ]
            public = [{k: row[k] for k in ("test", "stdin", "testcode", "output", "example")} for row in tests if not row["hidden"]]
            private = [{k: row[k] for k in ("test", "stdin", "testcode", "output")} for row in tests if row["hidden"]]
            if len(examples) < 1 or len(private) < 1:
                raise RuntimeError(f"{pid} thiếu ví dụ hoặc test ẩn")
            folder = bank / pid
            (folder / "public").mkdir(parents=True)
            (folder / "private").mkdir()
            problem = {
                "id": pid,
                "title": title,
                "language": language,
                "languageLabel": LABEL[language],
                "runner": runner,
                "difficulty": "easy",
                "difficultyLabel": "Dễ",
                "points": 100,
                "marks": 1,
                "tags": [LABEL[language]],
                "timeLimitMs": 2000,
                "memoryMb": 256,
                "compare": "tokens",
                "statementHtml": clean_html(child_text(question, "questiontext")),
                "examples": examples,
                "preload": stub(child_text(question, "answer"), runner),
                "attribution": "Based on CodeRunner questions by OnlineCompiler.io (https://onlinecompiler.io/coderunner-question-packs), CC BY 4.0.",
            }
            (folder / "problem.json").write_text(json.dumps(problem, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            (folder / "public" / "tests.json").write_text(json.dumps(public, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            (folder / "private" / "tests.json").write_text(json.dumps(private, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            catalog.append({
                "id": pid,
                "title": title,
                "language": language,
                "languageLabel": LABEL[language],
                "difficulty": "easy",
                "difficultyLabel": "Dễ",
                "points": 100,
                "tags": [LABEL[language]],
                "timeLimitMs": 2000,
                "memoryMb": 256,
            })
            points[pid] = 100
    (ROOT / "catalog.json").write_text(json.dumps({"version": 2, "count": len(catalog), "problems": catalog}, ensure_ascii=False), encoding="utf-8")
    (ROOT / "gas" / "Points.gs").write_text(
        "var PROBLEM_POINTS = " + json.dumps(points, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    print("problems", len(catalog))


if __name__ == "__main__":
    convert()
