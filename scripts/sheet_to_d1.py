"""Đổi CSV xuất từ Google Sheet thành file SQL để nạp vào D1.

Xuất ba trang Users, Submissions, Solves ra CSV (UTF-8), rồi:

    python scripts/sheet_to_d1.py users.csv submissions.csv solves.csv -o migrate.sql
"""

import argparse
import csv
import json
from datetime import datetime, timezone
from pathlib import Path


def cell(row, *names):
    for name in names:
        if name in row and row[name] is not None:
            return str(row[name])
    return ""


def unsheet(value):
    text = str(value or "")
    if text.startswith("'") and len(text) > 1 and text[1] in "=+-@":
        return text[1:]
    return text


def iso(value):
    text = str(value or "").strip()
    if not text:
        return ""
    if text.endswith("Z") or "T" in text:
        try:
            parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
            return parsed.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"
        except ValueError:
            pass
    for fmt in ("%m/%d/%Y %H:%M:%S", "%d/%m/%Y %H:%M:%S", "%Y-%m-%d %H:%M:%S", "%m/%d/%Y %H:%M", "%d/%m/%Y %H:%M"):
        try:
            parsed = datetime.strptime(text, fmt).replace(tzinfo=timezone.utc)
            return parsed.strftime("%Y-%m-%dT%H:%M:%S.000Z")
        except ValueError:
            continue
    return text


def sql(value):
    if value is None or value == "":
        return "NULL"
    return "'" + str(value).replace("'", "''") + "'"


def number(value):
    text = str(value or "").strip()
    if text == "":
        return "NULL"
    try:
        return str(int(float(text)))
    except ValueError:
        return "NULL"


def read_csv(path):
    with Path(path).open(encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("users")
    parser.add_argument("submissions")
    parser.add_argument("solves")
    parser.add_argument("-o", "--output", default="migrate.sql")
    args = parser.parse_args()

    lines = []
    users = 0
    for row in read_csv(args.users):
        email = cell(row, "email").strip().lower()
        if not email:
            continue
        created = iso(cell(row, "createdAt", "created_at")) or iso(cell(row, "lastLogin", "last_login"))
        login = iso(cell(row, "lastLogin", "last_login")) or created
        lines.append(
            "INSERT OR REPLACE INTO users (email, name, picture, created_at, last_login) VALUES ("
            + ", ".join([
                sql(email),
                sql(cell(row, "name") or email),
                sql(cell(row, "picture")),
                sql(created or "1970-01-01T00:00:00.000Z"),
                sql(login or "1970-01-01T00:00:00.000Z"),
            ])
            + ");"
        )
        users += 1

    submissions = 0
    for row in read_csv(args.submissions):
        sid = cell(row, "id").strip()
        email = cell(row, "email").strip().lower()
        if not sid or not email:
            continue
        report = cell(row, "publicReport", "public_report")
        if report:
            try:
                json.loads(report)
            except json.JSONDecodeError:
                report = "[]"
        lines.append(
            "INSERT OR REPLACE INTO submissions ("
            "id, email, problem_id, language, mode, verdict, message, created_at, finished_at, "
            "public_report, compile_log, source, score, run_ms, compile_ms, memory_bytes, "
            "passed_cases, total_cases, case_scope) VALUES ("
            + ", ".join([
                sql(sid),
                sql(email),
                sql(cell(row, "problemId", "problem_id")),
                sql(cell(row, "language")),
                sql(cell(row, "mode")),
                sql(cell(row, "verdict") or "SYSTEM"),
                sql(cell(row, "message")),
                sql(iso(cell(row, "createdAt", "created_at")) or "1970-01-01T00:00:00.000Z"),
                sql(iso(cell(row, "finishedAt", "finished_at"))),
                sql(report),
                sql(cell(row, "compileLog", "compile_log")),
                sql(unsheet(cell(row, "source"))),
                number(cell(row, "score")),
                number(cell(row, "runMs", "run_ms")),
                number(cell(row, "compileMs", "compile_ms")),
                number(cell(row, "memoryBytes", "memory_bytes")),
                number(cell(row, "passedCases", "passed_cases")),
                number(cell(row, "totalCases", "total_cases")),
                sql(cell(row, "caseScope", "case_scope")),
            ])
            + ");"
        )
        submissions += 1

    solves = 0
    for row in read_csv(args.solves):
        email = cell(row, "email").strip().lower()
        problem = cell(row, "problemId", "problem_id").strip()
        if not email or not problem:
            continue
        lines.append(
            "INSERT OR REPLACE INTO solves ("
            "email, problem_id, points, attempts, solved_at, score, best_verdict, "
            "run_ms, memory_bytes, updated_at, code) VALUES ("
            + ", ".join([
                sql(email),
                sql(problem),
                number(cell(row, "points")) if cell(row, "points").strip() else "0",
                number(cell(row, "attempts")) if cell(row, "attempts").strip() else "0",
                sql(iso(cell(row, "solvedAt", "solved_at"))),
                number(cell(row, "score")),
                sql(cell(row, "bestVerdict", "best_verdict")),
                number(cell(row, "runMs", "run_ms")),
                number(cell(row, "memoryBytes", "memory_bytes")),
                sql(iso(cell(row, "updatedAt", "updated_at"))),
                sql(unsheet(cell(row, "code"))),
            ])
            + ");"
        )
        solves += 1

    Path(args.output).write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"users {users}, submissions {submissions}, solves {solves} -> {args.output}")


if __name__ == "__main__":
    main()
