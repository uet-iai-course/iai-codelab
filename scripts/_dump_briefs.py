import json
from pathlib import Path

root = Path(r"E:\documents\IAI-Coderunner")
bank = json.loads((root / "problems.json").read_text(encoding="utf-8"))
out = []
for problem in bank["problems"]:
    tests = json.loads((root / "public-tests" / f"{problem['id']}.json").read_text(encoding="utf-8"))
    body = problem["scaffold"]["python"]["body"]
    suffix = problem["scaffold"]["python"]["suffix"]
    first = tests[0]
    out.append(
        f"===== {problem['id']} {problem['title']} pub={len(tests)} compare={problem.get('compare')}\n"
        f"STMT {problem['statementHtml']}\n"
        f"BODY\n{body}\nSUFFIX\n{suffix}\n"
        f"SAMPLE stdin={first['stdin']!r}\noutput={first['output']!r}\n"
    )
(root / "scripts" / "_briefs.txt").write_text("\n".join(out), encoding="utf-8")
print(len(out))
