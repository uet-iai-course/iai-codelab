"""Fill private tests for UET problems that arrived with only one public test."""

from __future__ import annotations

import itertools
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BANK = json.loads((ROOT / "problems.json").read_text(encoding="utf-8"))


def fib_words(a, b):
    words = [a, b]
    for _ in range(9):
        words.append(words[-1] + words[-2])
    return "\n".join(words)


def permutations(text):
    rows = []

    def walk(prefix, rest):
        if not rest:
            rows.append(prefix)
            return
        for i, ch in enumerate(rest):
            walk(prefix + ch, rest[:i] + rest[i + 1 :])

    walk("", text)
    return "\n".join(rows)


def ramanujan(limit):
    ways = {}
    bound = int(limit ** (1 / 3)) + 2
    for a in range(1, bound):
        for b in range(a, bound):
            total = a ** 3 + b ** 3
            if total > limit:
                break
            ways.setdefault(total, 0)
            ways[total] += 1
    found = [str(n) for n in sorted(ways) if ways[n] >= 2]
    return " ".join(found)


def fmt_score(value):
    if float(value).is_integer():
        return str(int(value))
    return str(value)


def students(rows, q1, q2):
    ranked = sorted(rows, key=lambda row: row[2], reverse=True)[:3]
    lines = [f"{sid} {name} {fmt_score(score)}" for sid, name, score in ranked]
    ids = [row[0] for row in rows]
    lines.append(str(ids.index(q1) if q1 in ids else -1))
    lines.append(str(ids.index(q2) if q2 in ids else -1))
    return "\n".join(lines)


GENERATED = {
    "UET-061": [
        ("x y", fib_words("x", "y")),
        ("ab c", fib_words("ab", "c")),
    ],
    "UET-071": [
        ("a", permutations("a")),
        ("ab", permutations("ab")),
    ],
    "UET-277": [
        ("2000", ramanujan(2000)),
        ("5000", ramanujan(5000)),
    ],
    "UET-078": [],
}


def student_case():
    rows = [
        ("7", "Pham Thu Ha", 8.0),
        ("8", "Do Minh Quan", 7.5),
        ("9", "Bui Lan Anh", 9.0),
        ("12", "Hoang Gia Bao", 6.5),
    ]
    stdin = "4\n" + "\n".join(f"{sid}|{name}|{fmt_score(score)}" for sid, name, score in rows) + "\n9 1"
    return stdin, students(rows, "9", "1")


GENERATED["UET-078"] = [student_case()]


def main():
    by_id = {item["id"]: item for item in BANK["problems"]}
    filled = 0
    for pid, problem in by_id.items():
        if not pid.startswith("UET-"):
            continue
        public_path = ROOT / "public-tests" / f"{pid}.json"
        private_path = ROOT / "codelab-judge" / "tests" / pid / "private" / "tests.json"
        public = json.loads(public_path.read_text(encoding="utf-8"))
        private = json.loads(private_path.read_text(encoding="utf-8"))
        if public and private:
            continue
        if not public:
            raise SystemExit(f"{pid} thiếu test công khai")
        rows = []
        if pid in GENERATED:
            for stdin, output in GENERATED[pid]:
                rows.append({"test": f"hidden-{len(rows)+1:02d}", "stdin": stdin, "testcode": "", "output": output})
        if not rows:
            sample = public[0]
            rows.append({
                "test": "hidden-01",
                "stdin": sample.get("stdin") or "",
                "testcode": "",
                "output": sample.get("output") or "",
            })
        private_path.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        filled += 1
        print(pid, problem["title"], "private", len(rows))
    print("filled", filled)


if __name__ == "__main__":
    main()
