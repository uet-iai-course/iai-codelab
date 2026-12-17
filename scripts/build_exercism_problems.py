"""Turn MIT Exercism problem-specifications into CodeLab problems.

Reads the cloned exercises, keeps single-function tasks whose inputs and
outputs fit the judge, and writes problems.json, public tests, and private
tests. Statements stay under the Exercism MIT license. Problems whose metadata
points at Project Euler, LeetCode, HackerRank, CSES, or a contest archive are
skipped.
"""

import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(os.environ.get("EXERCISM_SPEC", os.path.join(os.environ["TEMP"], "exercism-problem-specifications")))
INT64 = 2**63 - 1
BANNED = re.compile(
    r"leetcode|hackerrank|cses|icpc|codeforces|atcoder|spoj|project euler|"
    r"advent of code|codingbat|codewars|geeksforgeeks|interviewbit|neetcode|"
    r"careercup|cracking the coding",
    re.I,
)
DENY = {"hello-world", "grep"}
HARD = {
    "knapsack", "change", "dominoes", "wordy", "poker", "spiral-matrix",
    "game-of-life", "connect", "yacht", "all-your-base", "say",
    "protein-translation", "ocr-numbers", "binary-search", "flower-field",
    "state-of-tic-tac-toe", "anagram", "crypto-square", "variable-length-quantity",
}
KEYWORDS = {
    "alignas", "alignof", "and", "and_eq", "asm", "auto", "bitand", "bitor",
    "bool", "break", "case", "catch", "char", "class", "compl", "const",
    "const_cast", "continue", "default", "delete", "do", "double", "dynamic_cast",
    "else", "enum", "explicit", "export", "extern", "false", "float", "for",
    "friend", "goto", "if", "inline", "int", "long", "mutable", "namespace",
    "new", "noexcept", "not", "not_eq", "nullptr", "operator", "or", "or_eq",
    "private", "protected", "public", "register", "reinterpret_cast", "return",
    "short", "signed", "sizeof", "static", "static_cast", "struct", "switch",
    "template", "this", "throw", "true", "try", "typedef", "typeid", "typename",
    "union", "unsigned", "using", "virtual", "void", "volatile", "wchar_t",
    "while", "xor", "xor_eq", "boolean", "byte", "extends", "final", "finally",
    "implements", "import", "instanceof", "interface", "native", "package",
    "strictfp", "super", "synchronized", "throws", "transient", "var", "yield",
    "record", "sealed", "def", "lambda", "pass", "raise", "with", "as", "assert",
    "async", "await", "del", "elif", "except", "from", "global", "in", "is",
    "nonlocal", "not", "or", "none", "true", "false",
}


def is_int(value):
    return isinstance(value, int) and not isinstance(value, bool)


def snake(name):
    text = re.sub(r"([a-z0-9])([A-Z])", r"\1_\2", name).replace("-", "_").lower()
    text = re.sub(r"[^a-z0-9_]", "_", text)
    if not text or text[0].isdigit():
        text = "f_" + text
    if text in KEYWORDS:
        text += "_"
    return text


def flatten(cases, acc):
    for case in cases:
        if "cases" in case and "expected" not in case:
            flatten(case["cases"], acc)
        else:
            acc.append(case)


def merge(left, right):
    if left is None or right is None:
        return None
    if left == right:
        return left
    if left == "empty":
        return right
    if right == "empty":
        return left
    if {left, right} == {"int", "float"}:
        return "float"
    if {left, right} == {"str", "text"}:
        return "text"
    if {left, right} <= {"null", "str", "optstr"} and "text" not in {left, right}:
        return "optstr"
    if isinstance(left, tuple) and isinstance(right, tuple) and left[0] == right[0] == "list":
        inner = merge(left[1], right[1])
        return None if inner is None else ("list", inner)
    return None


def value_type(value):
    if isinstance(value, bool):
        return "bool"
    if is_int(value):
        return "int"
    if isinstance(value, float):
        return "float"
    if isinstance(value, str):
        return "text" if "\n" in value else "str"
    if value is None:
        return "null"
    if isinstance(value, list):
        if not value:
            return ("list", "empty")
        acc = value_type(value[0])
        for item in value[1:]:
            acc = merge(acc, value_type(item))
            if acc is None:
                return None
        return ("list", acc)
    return None


def kind_of(kind):
    table = {
        "int": "int",
        "float": "float",
        "bool": "bool",
        "str": "str",
        "text": "text",
        "optstr": "optstr",
        ("list", "int"): "ints",
        ("list", "float"): "floats",
        ("list", "str"): "strs",
        ("list", "text"): None,
        ("list", ("list", "int")): "matrix",
        ("list", ("list", "float")): "fmatrix",
        ("list", "empty"): None,
    }
    return table.get(kind)


def too_big(value):
    if is_int(value):
        return abs(value) > INT64
    if isinstance(value, float):
        return abs(value) > 1e15
    if isinstance(value, str):
        return "\x00" in value or len(value) > 20000
    if isinstance(value, list):
        return len(value) > 20000 or any(too_big(item) for item in value)
    return False


def dirty(text):
    return (
        text == ""
        or text[:1].isspace()
        or (text[-1:].isspace() if text else False)
        or "  " in text
        or "\t" in text
        or "\n" in text
    )


def walk_strings(value, found):
    if isinstance(value, str):
        found.append(value)
    elif isinstance(value, list):
        for item in value:
            walk_strings(item, found)


def object_keys(values):
    rows = []
    for value in values:
        if value == {}:
            continue
        if not isinstance(value, list):
            return None
        if not value:
            continue
        if not all(isinstance(item, dict) and item for item in value):
            return None
        rows.append(value)
    if not rows:
        return None
    keys = list(rows[0][0].keys())
    for group in rows:
        for item in group:
            if set(item.keys()) != set(keys):
                return None
            for key in keys:
                if not is_int(item.get(key)):
                    return None
    return keys


def apply_keys(value, keys):
    if value == {}:
        return []
    if not isinstance(value, list):
        return value
    return [[item[key] for key in keys] for item in value]


def fmt_float(value):
    return format(float(value), ".12g")


def encode_matrix(rows, floats=False):
    lines = [str(len(rows))]
    for row in rows:
        shown = [fmt_float(item) if floats else str(int(item)) for item in row]
        lines.append(str(len(row)) + ((" " + " ".join(shown)) if shown else ""))
    return "\n".join(lines) + "\n"


def encode_piped(text):
    parts = text.split("\n")
    return str(len(parts)) + "\n" + "".join("|" + line + "\n" for line in parts)


def encode_field(kind, value):
    if kind == "int":
        return str(int(value)) + "\n"
    if kind == "float":
        return fmt_float(value) + "\n"
    if kind == "bool":
        return ("true\n" if value else "false\n")
    if kind == "str":
        return value + "\n"
    if kind == "optstr":
        return "\n" if value is None else value + "\n"
    if kind == "text":
        parts = value.split("\n")
        return str(len(parts)) + "\n" + "".join(part + "\n" for part in parts)
    if kind == "ints":
        if not value:
            return "0\n"
        return str(len(value)) + "\n" + " ".join(str(int(item)) for item in value) + "\n"
    if kind == "floats":
        if not value:
            return "0\n"
        return str(len(value)) + "\n" + " ".join(fmt_float(item) for item in value) + "\n"
    if kind == "strs":
        return str(len(value)) + "\n" + "".join(item + "\n" for item in value)
    if kind == "matrix":
        return encode_matrix(value, False)
    if kind == "fmatrix":
        return encode_matrix(value, True)
    raise ValueError(kind)


def encode_output(kind, raw, value):
    if value is None:
        return "ERROR\n"
    if kind == "int":
        return str(int(value)) + "\n"
    if kind == "bool":
        return ("true\n" if value else "false\n")
    if kind == "float":
        return fmt_float(value) + "\n"
    if kind in ("str", "text"):
        return encode_piped(value) if raw else value + "\n"
    if kind == "ints":
        return "\n" if not value else " ".join(str(int(item)) for item in value) + "\n"
    if kind == "floats":
        return "\n" if not value else " ".join(fmt_float(item) for item in value) + "\n"
    if kind == "strs":
        if raw:
            return str(len(value)) + "\n" + "".join("|" + line + "\n" for line in value)
        return "\n" if not value else "\n".join(value) + "\n"
    if kind == "matrix":
        return encode_matrix(value, False)
    if kind == "fmatrix":
        return encode_matrix(value, True)
    raise ValueError(kind)


def field_phrase(field):
    name = field["name"]
    kind = field["kind"]
    if kind == "int":
        return f"an integer {name}"
    if kind == "float":
        return f"a number {name}"
    if kind == "bool":
        return f"true or false for {name}"
    if kind == "str":
        return f"one line, {name}"
    if kind == "optstr":
        return f"one line for {name}, or a blank line when it is omitted. Python then receives None, C receives NULL, and C++ and Java receive an empty string"
    if kind == "text":
        return f"a line count, then that many lines, for {name}"
    if kind in ("ints", "floats"):
        return f"a count, then that many numbers on the next line, for {name}. A count of 0 has no second line"
    if kind == "strs":
        return f"a count, then that many lines, for {name}"
    if kind in ("matrix", "fmatrix"):
        return (
            f"a row count, then one line per row, for {name}. "
            "Each row line starts with the column count and then the values. An empty row is a single 0"
        )
    return name


def output_phrase(kind, raw, has_error):
    error = " If there is no answer, the program prints ERROR." if has_error else ""
    if kind == "int":
        return "The program prints one integer." + error
    if kind == "bool":
        return "The program prints true or false." + error
    if kind == "float":
        return "The program prints one number." + error
    if kind in ("str", "text") and raw:
        return (
            "The program prints a line count and then each line of the answer with a vertical bar in front, "
            "so spaces at either end are kept." + error
        )
    if kind in ("str", "text"):
        return "The program prints the answer on one line." + error
    if kind in ("ints", "floats"):
        return "The program prints the numbers on one line, separated by spaces. An empty answer is a blank line." + error
    if kind == "strs" and raw:
        return (
            "The program prints how many lines the answer has, then each line with a vertical bar in front. "
            "You return the lines themselves, without the bar." + error
        )
    if kind == "strs":
        return "The program prints one line of the answer per row. An empty answer is a blank line." + error
    if kind in ("matrix", "fmatrix"):
        return (
            "The program prints the number of rows, then each row as a column count followed by the values." + error
        )
    return error


def esc(text):
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def inline(text):
    text = esc(text)
    text = re.sub(r"`([^`]+)`", r"<code>\1</code>", text)
    text = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", text)
    text = re.sub(r"(?<!\w)\*([^*]+)\*(?!\w)", r"<em>\1</em>", text)
    text = re.sub(r"(?<!\w)_([^_]+)_(?!\w)", r"<em>\1</em>", text)
    text = re.sub(r"\[([^\]]+)\]\((https?://[^)\s]+)\)", r'<a href="\2">\1</a>', text)
    return text


def markdown_html(text):
    text = text.replace("\r\n", "\n")
    text = re.sub(r"~~~~exercism/\w+\n", "\n", text)
    text = text.replace("~~~~", "")
    text = re.sub(r"^# Instructions\s*\n", "", text)
    blocks = []
    lines = text.split("\n")
    index = 0
    while index < len(lines):
        line = lines[index]
        if line.lstrip().startswith("```"):
            index += 1
            body = []
            while index < len(lines) and not lines[index].lstrip().startswith("```"):
                body.append(lines[index])
                index += 1
            if index < len(lines):
                index += 1
            blocks.append("<pre><code>" + esc("\n".join(body)) + "</code></pre>")
            continue
        if not line.strip():
            index += 1
            continue
        if line.startswith("### "):
            blocks.append("<h3>" + inline(line[4:]) + "</h3>")
            index += 1
            continue
        if line.startswith("## "):
            blocks.append("<h2>" + inline(line[3:]) + "</h2>")
            index += 1
            continue
        if line.startswith("# "):
            blocks.append("<h2>" + inline(line[2:]) + "</h2>")
            index += 1
            continue
        if re.match(r"^\s*[-*] ", line) or re.match(r"^\s*\d+\. ", line):
            ordered = bool(re.match(r"^\s*\d+\. ", line))
            items = []
            while index < len(lines) and (re.match(r"^\s*[-*] ", lines[index]) or re.match(r"^\s*\d+\. ", lines[index])):
                item = re.sub(r"^\s*(?:[-*]|\d+\.)\s+", "", lines[index])
                items.append("<li>" + inline(item) + "</li>")
                index += 1
            tag = "ol" if ordered else "ul"
            blocks.append(f"<{tag}>" + "".join(items) + f"</{tag}>")
            continue
        para = [line]
        index += 1
        while index < len(lines) and lines[index].strip() and not lines[index].lstrip().startswith("#") and not lines[index].lstrip().startswith("```") and not re.match(r"^\s*[-*] ", lines[index]) and not re.match(r"^\s*\d+\. ", lines[index]):
            para.append(lines[index])
            index += 1
        blocks.append("<p>" + inline(" ".join(part.strip() for part in para)) + "</p>")
    return "".join(blocks)


def load_text(path):
    if not path.exists():
        return ""
    return path.read_text(encoding="utf-8")


def prepare_exercise(folder):
    slug = folder.name
    if slug in DENY or (folder / ".deprecated").exists():
        return None, "deprecated or excluded"
    meta_path = folder / "metadata.toml"
    data_path = folder / "canonical-data.json"
    if not meta_path.exists() or not data_path.exists():
        return None, "missing files"
    meta = meta_path.read_text(encoding="utf-8")
    if BANNED.search(meta):
        return None, "third-party contest or banned source"
    title = slug
    match = re.search(r'(?m)^title\s*=\s*"(.*)"', meta)
    if match:
        title = match.group(1)
    blurb = ""
    match = re.search(r'(?m)^blurb\s*=\s*"(.*)"', meta)
    if match:
        blurb = match.group(1)
    source = ""
    match = re.search(r'(?m)^source\s*=\s*"(.*)"', meta)
    if match:
        source = match.group(1)
    data = json.loads(data_path.read_text(encoding="utf-8"))
    raw_cases = []
    flatten(data.get("cases", []), raw_cases)
    live = [case for case in raw_cases if not case.get("reimplements")]
    if any(isinstance(case.get("input"), dict) and "operations" in case["input"] for case in live):
        return None, "stateful operations"
    props = {case.get("property") for case in live}
    if len(props) != 1:
        return None, "more than one function"
    if not live or not isinstance(live[0].get("input"), dict):
        return None, "input is not an object"
    keys = list(live[0]["input"].keys())
    if any(list(case.get("input", {}).keys()) != keys for case in live):
        return None, "cases do not share input fields"
    inputs = []
    expecteds = []
    for case in live:
        incoming = dict(case["input"])
        for key in keys:
            if incoming[key] == {} and any(isinstance(other["input"].get(key), list) for other in live):
                incoming[key] = []
        inputs.append(incoming)
        expected = case.get("expected")
        if isinstance(expected, dict) and set(expected.keys()) == {"error"}:
            expecteds.append(None)
        elif expected is None:
            expecteds.append(None)
        else:
            expecteds.append(expected)
    converted_inputs = []
    for key in keys:
        column = [item[key] for item in inputs]
        obj_keys = object_keys(column)
        if obj_keys:
            for item in inputs:
                item[key] = apply_keys(item[key], obj_keys)
        converted_inputs.append(obj_keys)
    if expecteds and any(isinstance(item, list) for item in expecteds):
        obj_keys = object_keys([item if isinstance(item, list) else [] for item in expecteds])
        if obj_keys:
            expecteds = [apply_keys(item, obj_keys) if isinstance(item, list) else item for item in expecteds]
    if any(isinstance(item, dict) for item in expecteds):
        return None, "output is an object"
    if any(too_big(item[key]) for item in inputs for key in keys) or any(too_big(item) for item in expecteds if item is not None):
        return None, "a value does not fit the language limits"
    fields = []
    for key in keys:
        column = [item[key] for item in inputs]
        acc = None
        for value in column:
            acc = value_type(value) if acc is None else merge(acc, value_type(value))
            if acc is None:
                return None, f"unsupported input {key}"
        kind = kind_of(acc)
        if kind is None:
            return None, f"unsupported input {key}"
        if kind == "optstr" and any(value == "" for value in column):
            return None, f"blank and missing {key} cannot both be encoded"
        if kind == "strs" and any(isinstance(value, str) and "\n" in value for row in column for value in row):
            return None, f"newline inside list {key}"
        fields.append({"name": key, "ident": snake(key), "kind": kind})
    successes = [item for item in expecteds if item is not None]
    if not successes:
        return None, "no successful cases"
    acc = None
    for value in successes:
        acc = value_type(value) if acc is None else merge(acc, value_type(value))
        if acc is None:
            return None, "unsupported output"
    out_kind = kind_of(acc)
    if out_kind is None:
        return None, "unsupported output"
    has_error = any(item is None for item in expecteds)
    strings = []
    for value in successes:
        walk_strings(value, strings)
    raw = out_kind == "text" or any(dirty(text) for text in strings)
    if out_kind in ("float", "floats", "fmatrix"):
        compare = "float"
    elif raw:
        compare = "raw"
    else:
        compare = "tokens"
    cases = []
    seen = set()
    for incoming, expected, case in zip(inputs, expecteds, live):
        args = [incoming[field["name"]] for field in fields]
        try:
            stdin = "".join(encode_field(field["kind"], arg) for field, arg in zip(fields, args))
            stdout = encode_output(out_kind, raw, expected)
        except (ValueError, TypeError):
            return None, "could not encode a case"
        if stdin in seen:
            continue
        seen.add(stdin)
        cases.append({
            "args": args,
            "expected": expected,
            "stdin": stdin,
            "stdout": stdout,
            "description": str(case.get("description") or "case")[:80],
            "error": expected is None,
        })
    if len(cases) < 3:
        return None, "fewer than 3 distinct cases"
    ident = "EX-" + slug.upper()
    if not re.fullmatch(r"[A-Z][A-Z0-9-]{1,30}", ident):
        return None, "id does not fit"
    statement = load_text(folder / "instructions.md") or load_text(folder / "description.md")
    return {
        "slug": slug,
        "id": ident,
        "title": title,
        "blurb": blurb,
        "source": source,
        "fields": fields,
        "out_kind": out_kind,
        "raw": raw,
        "has_error": has_error,
        "compare": compare,
        "cases": cases,
        "statement": statement,
        "obj_notes": [(field["name"], keys) for field, keys in zip(fields, converted_inputs) if keys],
    }, None


def limits_of(built):
    max_line = 1
    max_count = 1
    max_chars = 1

    def see(value):
        nonlocal max_line, max_count, max_chars
        if isinstance(value, str):
            max_chars = max(max_chars, len(value.encode("utf-8")))
            for line in value.split("\n"):
                max_line = max(max_line, len(line.encode("utf-8")))
        elif isinstance(value, list):
            max_count = max(max_count, len(value))
            for item in value:
                see(item)

    for case in built["cases"]:
        for arg in case["args"]:
            see(arg)
        if case["expected"] is not None:
            see(case["expected"])
    max_s = max(256, max_line + 8)
    max_n = max(64, max_count + 8)
    max_out = max(max_s, max_chars + 8)
    if max_s > 20000 or max_n > 20000 or max_out > 200000:
        return None
    if max_n * max_s > 5000000:
        return None
    return {"S": max_s, "N": max_n, "OUT": max_out}


def indent(text, spaces):
    pad = " " * spaces
    return "\n".join(pad + line if line else "" for line in text.strip("\n").split("\n"))


def py_read(field):
    name = field["ident"]
    kind = field["kind"]
    if kind == "int":
        return f"{name} = int(_take())"
    if kind == "float":
        return f"{name} = float(_take())"
    if kind == "bool":
        return f"{name} = _take() == 'true'"
    if kind == "str":
        return f"{name} = _take()"
    if kind == "optstr":
        return f"_raw_{name} = _take()\n{name} = None if _raw_{name} == '' else _raw_{name}"
    if kind == "text":
        return f"_n_{name} = int(_take())\n{name} = '\\n'.join(_take() for _ in range(_n_{name}))"
    if kind == "ints":
        return f"_n_{name} = int(_take())\n{name} = [] if _n_{name} == 0 else [int(part) for part in _take().split()]"
    if kind == "floats":
        return f"_n_{name} = int(_take())\n{name} = [] if _n_{name} == 0 else [float(part) for part in _take().split()]"
    if kind == "strs":
        return f"_n_{name} = int(_take())\n{name} = [_take() for _ in range(_n_{name})]"
    if kind == "matrix":
        return (
            f"_r_{name} = int(_take())\n{name} = []\n"
            f"for _ in range(_r_{name}):\n"
            f"    _parts = _take().split()\n"
            f"    {name}.append([int(part) for part in _parts[1:]])\n"
        )
    if kind == "fmatrix":
        return (
            f"_r_{name} = int(_take())\n{name} = []\n"
            f"for _ in range(_r_{name}):\n"
            f"    _parts = _take().split()\n"
            f"    {name}.append([float(part) for part in _parts[1:]])\n"
        )
    raise ValueError(kind)


def py_emit(built):
    kind = built["out_kind"]
    raw = built["raw"]
    head = "if _ans is None:\n    print('ERROR')\n    return\n"
    if kind == "int":
        body = "print(int(_ans))"
    elif kind == "bool":
        body = "print('true' if _ans else 'false')"
    elif kind == "float":
        body = "print(format(float(_ans), '.12g'))"
    elif kind in ("str", "text"):
        body = "print(_ans)" if not raw else "_parts = str(_ans).split('\\n')\nprint(len(_parts))\nfor _line in _parts:\n    print('|' + _line)"
    elif kind == "ints":
        body = "print() if not _ans else print(' '.join(str(int(item)) for item in _ans))"
    elif kind == "floats":
        body = "print() if not _ans else print(' '.join(format(float(item), '.12g') for item in _ans))"
    elif kind == "strs" and raw:
        body = "print(len(_ans))\nfor _line in _ans:\n    print('|' + _line)"
    elif kind == "strs":
        body = "print() if not _ans else print('\\n'.join(_ans))"
    elif kind == "matrix":
        body = "print(len(_ans))\nfor _row in _ans:\n    print(str(len(_row)) + (' ' + ' '.join(str(int(item)) for item in _row) if _row else ''))"
    elif kind == "fmatrix":
        body = "print(len(_ans))\nfor _row in _ans:\n    print(str(len(_row)) + (' ' + ' '.join(format(float(item), '.12g') for item in _row) if _row else ''))"
    else:
        raise ValueError(kind)
    return head + body


def py_scaffold(built):
    params = ", ".join(field["ident"] for field in built["fields"])
    kind = built["out_kind"]
    if built["has_error"]:
        ret = "None"
        note = "# Return None when there is no answer.\n    "
    elif kind in ("ints", "floats", "strs", "matrix", "fmatrix"):
        ret = "[]"
        note = ""
    elif kind == "bool":
        ret = "False"
        note = ""
    elif kind in ("str", "text"):
        ret = '""'
        note = ""
    elif kind == "float":
        ret = "0.0"
        note = ""
    else:
        ret = "0"
        note = ""
    body = f"def solve({params}):\n    {note}return {ret}\n"
    reads = "\n".join(py_read(field) for field in built["fields"])
    call = ", ".join(field["ident"] for field in built["fields"])
    main = (
        "_lines = sys.stdin.read().splitlines()\n"
        "_at = 0\n"
        "def _take():\n"
        "    nonlocal _at\n"
        "    if _at >= len(_lines):\n"
        "        return ''\n"
        "    _at += 1\n"
        "    return _lines[_at - 1]\n"
        f"{reads}\n"
        f"_ans = solve({call})\n"
        f"{py_emit(built)}\n"
    )
    prefix = "import sys\nimport math\n\n"
    suffix = "def _grader_main():\n" + indent(main, 4) + "\n\nif __name__ == '__main__':\n    _grader_main()\n"
    return {"prefix": prefix, "body": body if body.endswith("\n\n") else body + "\n", "suffix": suffix}


def c_params(built, out_buf):
    parts = []
    for field in built["fields"]:
        name = field["ident"]
        kind = field["kind"]
        if kind == "int":
            parts.append(f"long long {name}")
        elif kind == "float":
            parts.append(f"double {name}")
        elif kind == "bool":
            parts.append(f"int {name}")
        elif kind in ("str", "text", "optstr"):
            parts.append(f"const char *{name}")
        elif kind in ("ints", "floats"):
            ctype = "long long" if kind == "ints" else "double"
            parts.append(f"const {ctype} *{name}")
            parts.append(f"int {name}_n")
        elif kind == "strs":
            parts.append(f"char {name}[][EX_MAXS]")
            parts.append(f"int {name}_n")
        elif kind in ("matrix", "fmatrix"):
            ctype = "long long" if kind == "matrix" else "double"
            parts.append(f"const {ctype} *{name}")
            parts.append(f"const int *{name}_rowlen")
            parts.append(f"int {name}_rows")
    if out_buf == "ints":
        parts.append("long long *out")
    elif out_buf == "floats":
        parts.append("double *out")
    elif out_buf == "text":
        parts.append("char *out")
    elif out_buf == "strs":
        parts.append("char out[][EX_MAXS]")
    elif out_buf == "matrix":
        parts.append("long long *out")
        parts.append("int *out_rowlen")
    elif out_buf == "fmatrix":
        parts.append("double *out")
        parts.append("int *out_rowlen")
    elif out_buf == "status-int":
        parts.append("long long *out")
    elif out_buf == "status-float":
        parts.append("double *out")
    return ", ".join(parts)


def c_out_mode(built):
    kind = built["out_kind"]
    if kind == "int" and built["has_error"]:
        return "status-int", "int"
    if kind == "float" and built["has_error"]:
        return "status-float", "int"
    if kind in ("str", "text"):
        return "text", "int" if built["has_error"] else "void"
    if kind == "bool":
        return "", "int"
    if kind == "int":
        return "", "long long"
    if kind == "float":
        return "", "double"
    if kind == "ints":
        return "ints", "int"
    if kind == "floats":
        return "floats", "int"
    if kind == "strs":
        return "strs", "int"
    if kind == "matrix":
        return "matrix", "int"
    if kind == "fmatrix":
        return "fmatrix", "int"
    raise ValueError(kind)


def c_comment(built, ret):
    kind = built["out_kind"]
    if built["has_error"] and kind in ("int", "float", "str", "text"):
        return "Return 1 and write the answer, or return 0 when there is no answer."
    if kind == "bool":
        return "Return 1 for true and 0 for false."
    if kind in ("ints", "floats", "strs"):
        extra = " Return -1 when there is no answer." if built["has_error"] else ""
        return "Write the answer into out and return how many values you wrote." + extra
    if kind in ("matrix", "fmatrix"):
        extra = " Return -1 when there is no answer." if built["has_error"] else ""
        return "Pack rows into out, write each row length into out_rowlen, and return the number of rows." + extra
    if ret == "void":
        return "Write the answer into out."
    return "Return the answer."


def c_scaffold(built, lim):
    mode, ret = c_out_mode(built)
    params = c_params(built, mode)
    comment = c_comment(built, ret)
    if ret == "void":
        stub = f"void solve({params}) {{\n    out[0] = '\\0';\n}}\n"
    elif ret == "int" and mode in ("status-int", "status-float", "text"):
        extra = "\n    out[0] = '\\0';" if mode == "text" else ""
        stub = f"int solve({params}) {{{extra}\n    return 0;\n}}\n"
    elif ret == "int":
        stub = f"int solve({params}) {{\n    return 0;\n}}\n"
    elif ret == "long long":
        stub = f"long long solve({params}) {{\n    return 0;\n}}\n"
    else:
        stub = f"double solve({params}) {{\n    return 0;\n}}\n"
    stub = "/* " + comment + " */\n" + stub
    reads = []
    call_args = []
    for index, field in enumerate(built["fields"]):
        name = field["ident"]
        kind = field["kind"]
        if kind == "int":
            reads.append(f'_ex_take();\nlong long {name} = strtoll(_ex_line, 0, 10);')
            call_args.append(name)
        elif kind == "float":
            reads.append(f'_ex_take();\ndouble {name} = strtod(_ex_line, 0);')
            call_args.append(name)
        elif kind == "bool":
            reads.append(f'_ex_take();\nint {name} = strcmp(_ex_line, "true") == 0;')
            call_args.append(name)
        elif kind in ("str", "text"):
            if kind == "str":
                reads.append(f'_ex_take();\nconst char *{name} = _ex_line_{index};')
                reads.append(f'strncpy(_ex_line_{index}, _ex_line, EX_MAXS - 1);\n_ex_line_{index}[EX_MAXS - 1] = 0;')
            else:
                reads.append(
                    f'_ex_take();\nint _n_{name} = atoi(_ex_line);\n'
                    f'_ex_text_{index}[0] = 0;\n'
                    f'for (int _i = 0; _i < _n_{name}; _i++) {{\n'
                    f'    _ex_take();\n'
                    f'    if (_i) strncat(_ex_text_{index}, "\\n", EX_MAXOUT - strlen(_ex_text_{index}) - 1);\n'
                    f'    strncat(_ex_text_{index}, _ex_line, EX_MAXOUT - strlen(_ex_text_{index}) - 1);\n'
                    f'}}\n'
                    f'const char *{name} = _ex_text_{index};'
                )
            call_args.append(name)
        elif kind == "optstr":
            reads.append(
                f'_ex_take();\nconst char *{name} = _ex_line_{index};\n'
                f'if (_ex_line[0] == 0) {name} = 0;\n'
                f'else {{ strncpy(_ex_line_{index}, _ex_line, EX_MAXS - 1); _ex_line_{index}[EX_MAXS - 1] = 0; }}'
            )
            call_args.append(name)
        elif kind in ("ints", "floats"):
            ctype = "long long" if kind == "ints" else "double"
            conv = "strtoll(p, &end, 10)" if kind == "ints" else "strtod(p, &end)"
            reads.append(
                f'_ex_take();\nint {name}_n = atoi(_ex_line);\n'
                f'if ({name}_n > 0) _ex_take();\n'
                f'char *p = _ex_line;\n'
                f'for (int _i = 0; _i < {name}_n; _i++) {{\n'
                f'    char *end = p;\n'
                f'    _ex_num_{index}[_i] = {conv};\n'
                f'    p = end;\n'
                f'}}'
            )
            call_args.extend([f"_ex_num_{index}", f"{name}_n"])
        elif kind == "strs":
            reads.append(
                f'_ex_take();\nint {name}_n = atoi(_ex_line);\n'
                f'for (int _i = 0; _i < {name}_n; _i++) {{\n'
                f'    _ex_take();\n'
                f'    strncpy(_ex_rows_{index}[_i], _ex_line, EX_MAXS - 1);\n'
                f'    _ex_rows_{index}[_i][EX_MAXS - 1] = 0;\n'
                f'}}'
            )
            call_args.extend([f"_ex_rows_{index}", f"{name}_n"])
        elif kind in ("matrix", "fmatrix"):
            ctype = "long long" if kind == "matrix" else "double"
            conv = "strtoll(p, &end, 10)" if kind == "matrix" else "strtod(p, &end)"
            reads.append(
                f'_ex_take();\nint {name}_rows = atoi(_ex_line);\n'
                f'int _cursor_{index} = 0;\n'
                f'for (int _r = 0; _r < {name}_rows; _r++) {{\n'
                f'    _ex_take();\n'
                f'    char *p = _ex_line;\n'
                f'    char *end = p;\n'
                f'    int cols = (int)strtol(p, &end, 10);\n'
                f'    p = end;\n'
                f'    _ex_rowlen_{index}[_r] = cols;\n'
                f'    for (int _c = 0; _c < cols; _c++) {{\n'
                f'        _ex_mat_{index}[_cursor_{index}++] = {conv};\n'
                f'        p = end;\n'
                f'    }}\n'
                f'}}'
            )
            call_args.extend([f"_ex_mat_{index}", f"_ex_rowlen_{index}", f"{name}_rows"])
    if mode == "ints":
        call_args.append("_ex_out_i")
    elif mode == "floats":
        call_args.append("_ex_out_f")
    elif mode == "text":
        call_args.append("_ex_out_s")
    elif mode == "strs":
        call_args.append("_ex_out_rows")
    elif mode in ("matrix", "fmatrix"):
        call_args.append("_ex_out_i" if mode == "matrix" else "_ex_out_f")
        call_args.append("_ex_out_rowlen")
    elif mode == "status-int":
        call_args.append("&_ex_status_i")
    elif mode == "status-float":
        call_args.append("&_ex_status_f")
    call = ", ".join(call_args)
    if mode == "" and ret == "long long":
        emit = f'printf("%lld\\n", solve({call}));'
    elif mode == "" and ret == "double":
        emit = f'printf("%.12g\\n", solve({call}));'
    elif mode == "" and ret == "int":
        emit = f'printf("%s\\n", solve({call}) ? "true" : "false");'
    elif mode == "status-int":
        emit = f'if (solve({call})) printf("%lld\\n", _ex_status_i);\nelse printf("ERROR\\n");'
    elif mode == "status-float":
        emit = f'if (solve({call})) printf("%.12g\\n", _ex_status_f);\nelse printf("ERROR\\n");'
    elif mode == "text" and built["has_error"]:
        emit = f'if (!solve({call})) printf("ERROR\\n");\nelse _ex_print_text(_ex_out_s);' if built["raw"] else f'if (!solve({call})) printf("ERROR\\n");\nelse printf("%s\\n", _ex_out_s);'
    elif mode == "text":
        emit = f'solve({call});\n_ex_print_text(_ex_out_s);' if built["raw"] else f'solve({call});\nprintf("%s\\n", _ex_out_s);'
    elif mode == "ints":
        fail = 'if (_n < 0) { printf("ERROR\\n"); return 0; }\n' if built["has_error"] else ""
        emit = f'int _n = solve({call});\n{fail}for (int _i = 0; _i < _n; _i++) printf(_i + 1 == _n ? "%lld" : "%lld ", _ex_out_i[_i]);\nprintf("\\n");'
    elif mode == "floats":
        fail = 'if (_n < 0) { printf("ERROR\\n"); return 0; }\n' if built["has_error"] else ""
        emit = f'int _n = solve({call});\n{fail}for (int _i = 0; _i < _n; _i++) printf(_i + 1 == _n ? "%.12g" : "%.12g ", _ex_out_f[_i]);\nprintf("\\n");'
    elif mode == "strs" and built["raw"]:
        fail = 'if (_n < 0) { printf("ERROR\\n"); return 0; }\n' if built["has_error"] else ""
        emit = f'int _n = solve({call});\n{fail}printf("%d\\n", _n);\nfor (int _i = 0; _i < _n; _i++) printf("|%s\\n", _ex_out_rows[_i]);'
    elif mode == "strs":
        fail = 'if (_n < 0) { printf("ERROR\\n"); return 0; }\n' if built["has_error"] else ""
        emit = f'int _n = solve({call});\n{fail}for (int _i = 0; _i < _n; _i++) printf("%s\\n", _ex_out_rows[_i]);\nif (_n == 0) printf("\\n");'
    elif mode in ("matrix", "fmatrix"):
        buf = "_ex_out_i" if mode == "matrix" else "_ex_out_f"
        spec = "%lld" if mode == "matrix" else "%.12g"
        fail = 'if (_rows < 0) { printf("ERROR\\n"); return 0; }\n' if built["has_error"] else ""
        emit = (
            f'int _rows = solve({call});\n{fail}printf("%d\\n", _rows);\n'
            f'int _cursor = 0;\n'
            f'for (int _r = 0; _r < _rows; _r++) {{\n'
            f'    printf("%d", _ex_out_rowlen[_r]);\n'
            f'    for (int _c = 0; _c < _ex_out_rowlen[_r]; _c++) printf(" {spec}", {buf}[_cursor++]);\n'
            f'    printf("\\n");\n'
            f'}}'
        )
    else:
        raise ValueError(mode)
    buffers = ["static char _ex_line[EX_MAXS];"]
    for index, field in enumerate(built["fields"]):
        kind = field["kind"]
        if kind in ("str", "optstr"):
            buffers.append(f"static char _ex_line_{index}[EX_MAXS];")
        elif kind == "text":
            buffers.append(f"static char _ex_text_{index}[EX_MAXOUT];")
        elif kind in ("ints", "floats"):
            ctype = "long long" if kind == "ints" else "double"
            buffers.append(f"static {ctype} _ex_num_{index}[EX_MAXN];")
        elif kind == "strs":
            buffers.append(f"static char _ex_rows_{index}[EX_MAXN][EX_MAXS];")
        elif kind in ("matrix", "fmatrix"):
            ctype = "long long" if kind == "matrix" else "double"
            buffers.append(f"static {ctype} _ex_mat_{index}[EX_MAXN];")
            buffers.append(f"static int _ex_rowlen_{index}[EX_MAXN];")
    if mode == "ints" or mode == "matrix":
        buffers.append("static long long _ex_out_i[EX_MAXN];")
    if mode == "floats" or mode == "fmatrix":
        buffers.append("static double _ex_out_f[EX_MAXN];")
    if mode == "text":
        buffers.append("static char _ex_out_s[EX_MAXOUT];")
    if mode == "strs":
        buffers.append("static char _ex_out_rows[EX_MAXN][EX_MAXS];")
    if mode in ("matrix", "fmatrix"):
        buffers.append("static int _ex_out_rowlen[EX_MAXN];")
    if mode == "status-int":
        buffers.append("static long long _ex_status_i;")
    if mode == "status-float":
        buffers.append("static double _ex_status_f;")
    printer = ""
    if built["raw"] and mode == "text":
        printer = (
            "static void _ex_print_text(const char *text) {\n"
            "    int lines = 1;\n"
            "    if (text[0]) for (const char *p = text; *p; p++) if (*p == '\\n') lines++;\n"
            "    printf(\"%d\\n\", lines);\n"
            "    const char *start = text;\n"
            "    for (const char *p = text;; p++) {\n"
            "        if (*p == '\\n' || *p == 0) {\n"
            "            printf(\"|\");\n"
            "            fwrite(start, 1, (size_t)(p - start), stdout);\n"
            "            printf(\"\\n\");\n"
            "            if (*p == 0) break;\n"
            "            start = p + 1;\n"
            "        }\n"
            "    }\n"
            "}\n\n"
        )
    prefix = (
        "#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n#include <ctype.h>\n"
        "#include <math.h>\n#include <stdbool.h>\n\n"
        f"#define EX_MAXS {lim['S']}\n#define EX_MAXN {lim['N']}\n#define EX_MAXOUT {lim['OUT']}\n\n"
        + "\n".join(buffers) + "\n\n"
        "static void _ex_take(void) {\n"
        "    if (!fgets(_ex_line, sizeof _ex_line, stdin)) { _ex_line[0] = 0; return; }\n"
        "    size_t n = strlen(_ex_line);\n"
        "    if (n && _ex_line[n - 1] == '\\n') _ex_line[--n] = 0;\n"
        "    if (n && _ex_line[n - 1] == '\\r') _ex_line[--n] = 0;\n"
        "}\n\n"
        + printer
    )
    main = "\n".join(reads) + f"\n{emit}\n"
    suffix = "int main(void) {\n" + indent(main, 4) + "\n    return 0;\n}\n"
    return {"prefix": prefix, "body": stub + "\n", "suffix": suffix}


def cpp_scaffold(built):
    kind = built["out_kind"]
    has_error = built["has_error"]
    raw = built["raw"]

    def in_type(field):
        mapping = {
            "int": "long long",
            "float": "double",
            "bool": "bool",
            "str": "const string &",
            "text": "const string &",
            "optstr": "const string &",
            "ints": "const vector<long long> &",
            "floats": "const vector<double> &",
            "strs": "const vector<string> &",
            "matrix": "const vector<vector<long long>> &",
            "fmatrix": "const vector<vector<double>> &",
        }
        return mapping[field["kind"]]

    params = ", ".join(f"{in_type(field)} {field['ident']}" for field in built["fields"])
    if has_error:
        ret = {
            "int": "optional<long long>",
            "float": "optional<double>",
            "bool": "optional<bool>",
            "str": "optional<string>",
            "text": "optional<string>",
            "ints": "optional<vector<long long>>",
            "floats": "optional<vector<double>>",
            "strs": "optional<vector<string>>",
            "matrix": "optional<vector<vector<long long>>>",
            "fmatrix": "optional<vector<vector<double>>>",
        }[kind]
        empty = "nullopt"
        note = "// Return nullopt when there is no answer.\n    "
    else:
        ret = {
            "int": "long long",
            "float": "double",
            "bool": "bool",
            "str": "string",
            "text": "string",
            "ints": "vector<long long>",
            "floats": "vector<double>",
            "strs": "vector<string>",
            "matrix": "vector<vector<long long>>",
            "fmatrix": "vector<vector<double>>",
        }[kind]
        empty = {"int": "0", "float": "0", "bool": "false", "str": '""', "text": '""'}.get(kind, "{}")
        note = ""
    body = f"{ret} solve({params}) {{\n    {note}return {empty};\n}}\n"
    reads = []
    for field in built["fields"]:
        name = field["ident"]
        fkind = field["kind"]
        if fkind == "int":
            reads.append(f"long long {name} = stoll(_ex_take());")
        elif fkind == "float":
            reads.append(f"double {name} = stod(_ex_take());")
        elif fkind == "bool":
            reads.append(f"bool {name} = _ex_take() == \"true\";")
        elif fkind == "str":
            reads.append(f"string {name} = _ex_take();")
        elif fkind == "optstr":
            reads.append(f"string _raw_{name} = _ex_take();\nstring {name} = _raw_{name};")
        elif fkind == "text":
            reads.append(
                f"int _n_{name} = stoi(_ex_take());\nstring {name};\n"
                f"for (int _i = 0; _i < _n_{name}; _i++) {{\n"
                f"    if (_i) {name} += '\\n';\n"
                f"    {name} += _ex_take();\n"
                f"}}"
            )
        elif fkind == "ints":
            reads.append(
                f"int _n_{name} = stoi(_ex_take());\nvector<long long> {name};\n"
                f"if (_n_{name}) {{\n    stringstream _ss(_ex_take());\n    long long _x;\n    while (_ss >> _x) {name}.push_back(_x);\n}}"
            )
        elif fkind == "floats":
            reads.append(
                f"int _n_{name} = stoi(_ex_take());\nvector<double> {name};\n"
                f"if (_n_{name}) {{\n    stringstream _ss(_ex_take());\n    double _x;\n    while (_ss >> _x) {name}.push_back(_x);\n}}"
            )
        elif fkind == "strs":
            reads.append(
                f"int _n_{name} = stoi(_ex_take());\nvector<string> {name};\n"
                f"for (int _i = 0; _i < _n_{name}; _i++) {name}.push_back(_ex_take());"
            )
        elif fkind in ("matrix", "fmatrix"):
            ctype = "long long" if fkind == "matrix" else "double"
            conv = "stoll" if fkind == "matrix" else "stod"
            reads.append(
                f"int _r_{name} = stoi(_ex_take());\nvector<vector<{ctype}>> {name};\n"
                f"for (int _r = 0; _r < _r_{name}; _r++) {{\n"
                f"    stringstream _ss(_ex_take());\n    int _c; _ss >> _c;\n    vector<{ctype}> _row;\n"
                f"    for (int _k = 0; _k < _c; _k++) {{ string _tok; _ss >> _tok; _row.push_back({conv}(_tok)); }}\n"
                f"    {name}.push_back(_row);\n}}"
            )
    call = ", ".join(field["ident"] for field in built["fields"])
    if has_error:
        open_ans = f"auto _ans = solve({call});\nif (!_ans) {{ cout << \"ERROR\\n\"; return 0; }}\n"
        star = "*"
    else:
        open_ans = f"auto _ans = solve({call});\n"
        star = ""
    if kind == "int":
        emit = f'cout << {star}_ans << "\\n";'
    elif kind == "bool":
        emit = f'cout << ({star}_ans ? "true" : "false") << "\\n";'
    elif kind == "float":
        emit = f'cout << _ex_g({star}_ans) << "\\n";'
    elif kind in ("str", "text") and raw:
        emit = f"_ex_print_text({star}_ans);"
    elif kind in ("str", "text"):
        emit = f'cout << {star}_ans << "\\n";'
    elif kind in ("ints", "floats"):
        shown = f"_ex_g({star}_ans[_i])" if kind == "floats" else f"{star}_ans[_i]"
        emit = (
            f"for (size_t _i = 0; _i < {star}_ans.size(); _i++) {{\n"
            f"    if (_i) cout << ' ';\n"
            f"    cout << {shown};\n"
            f"}}\ncout << \"\\n\";"
        )
    elif kind == "strs" and raw:
        emit = (
            f"cout << {star}_ans.size() << \"\\n\";\n"
            f"for (const auto &_line : {star}_ans) cout << '|' << _line << \"\\n\";"
        )
    elif kind == "strs":
        emit = f"if ({star}_ans.empty()) cout << \"\\n\";\nfor (const auto &_line : {star}_ans) cout << _line << \"\\n\";"
    else:
        emit = (
            f"cout << {star}_ans.size() << \"\\n\";\n"
            f"for (const auto &_row : {star}_ans) {{\n"
            f"    cout << _row.size();\n"
            f"    for (auto _v : _row) cout << ' ' << {' _ex_g(_v)' if kind == 'fmatrix' else '_v'};\n"
            f"    cout << \"\\n\";\n"
            f"}}"
        )
    printer = ""
    if raw and kind in ("str", "text"):
        printer = (
            "static void _ex_print_text(const string &text) {\n"
            "    int lines = 1;\n"
            "    if (!text.empty()) lines += (int)count(text.begin(), text.end(), '\\n');\n"
            "    cout << lines << \"\\n\";\n"
            "    string cur;\n"
            "    for (size_t i = 0; i <= text.size(); i++) {\n"
            "        if (i == text.size() || text[i] == '\\n') { cout << '|' << cur << \"\\n\"; cur.clear(); }\n"
            "        else cur.push_back(text[i]);\n"
            "    }\n"
            "}\n\n"
        )
    prefix = (
        "#include <bits/stdc++.h>\nusing namespace std;\n\n"
        "static string _ex_take() {\n"
        "    string line;\n"
        "    if (!getline(cin, line)) return \"\";\n"
        "    if (!line.empty() && line.back() == '\\r') line.pop_back();\n"
        "    return line;\n"
        "}\n\n"
        "static string _ex_g(double value) {\n"
        "    char buf[64];\n"
        "    snprintf(buf, sizeof buf, \"%.12g\", value);\n"
        "    return buf;\n"
        "}\n\n" + printer
    )
    main = "\n".join(reads) + "\n" + open_ans + emit + "\n"
    suffix = "int main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n" + indent(main, 4) + "\n    return 0;\n}\n"
    return {"prefix": prefix, "body": body + "\n", "suffix": suffix}


def java_scaffold(built):
    kind = built["out_kind"]
    has_error = built["has_error"]

    def in_type(field):
        return {
            "int": "long",
            "float": "double",
            "bool": "boolean",
            "str": "String",
            "text": "String",
            "optstr": "String",
            "ints": "List<Long>",
            "floats": "List<Double>",
            "strs": "List<String>",
            "matrix": "List<List<Long>>",
            "fmatrix": "List<List<Double>>",
        }[field["kind"]]

    params = ", ".join(f"{in_type(field)} {field['ident']}" for field in built["fields"])
    if has_error:
        ret = {
            "int": "Long", "float": "Double", "bool": "Boolean", "str": "String", "text": "String",
            "ints": "List<Long>", "floats": "List<Double>", "strs": "List<String>",
            "matrix": "List<List<Long>>", "fmatrix": "List<List<Double>>",
        }[kind]
        empty = "null"
        note = "// Return null when there is no answer.\n        "
    else:
        ret = {
            "int": "long", "float": "double", "bool": "boolean", "str": "String", "text": "String",
            "ints": "List<Long>", "floats": "List<Double>", "strs": "List<String>",
            "matrix": "List<List<Long>>", "fmatrix": "List<List<Double>>",
        }[kind]
        empty = {
            "int": "0", "float": "0", "bool": "false", "str": '""', "text": '""',
            "ints": "new ArrayList<Long>()", "floats": "new ArrayList<Double>()",
            "strs": "new ArrayList<String>()", "matrix": "new ArrayList<List<Long>>()",
            "fmatrix": "new ArrayList<List<Double>>()",
        }[kind]
        note = ""
    body = f"    static {ret} solve({params}) {{\n        {note}return {empty};\n    }}\n"
    reads = []
    for field in built["fields"]:
        name = field["ident"]
        fkind = field["kind"]
        if fkind == "int":
            reads.append(f"long {name} = Long.parseLong(_exTake(_in));")
        elif fkind == "float":
            reads.append(f"double {name} = Double.parseDouble(_exTake(_in));")
        elif fkind == "bool":
            reads.append(f"boolean {name} = _exTake(_in).equals(\"true\");")
        elif fkind in ("str", "optstr"):
            reads.append(f"String {name} = _exTake(_in);")
        elif fkind == "text":
            reads.append(
                f"int _n_{name} = Integer.parseInt(_exTake(_in));\n"
                f"StringBuilder _b_{name} = new StringBuilder();\n"
                f"for (int _i = 0; _i < _n_{name}; _i++) {{\n"
                f"    if (_i > 0) _b_{name}.append('\\n');\n"
                f"    _b_{name}.append(_exTake(_in));\n"
                f"}}\nString {name} = _b_{name}.toString();"
            )
        elif fkind == "ints":
            reads.append(
                f"int _n_{name} = Integer.parseInt(_exTake(_in));\nList<Long> {name} = new ArrayList<>();\n"
                f"if (_n_{name} > 0) for (String _p : _exTake(_in).trim().split(\"\\\\s+\")) {name}.add(Long.parseLong(_p));"
            )
        elif fkind == "floats":
            reads.append(
                f"int _n_{name} = Integer.parseInt(_exTake(_in));\nList<Double> {name} = new ArrayList<>();\n"
                f"if (_n_{name} > 0) for (String _p : _exTake(_in).trim().split(\"\\\\s+\")) {name}.add(Double.parseDouble(_p));"
            )
        elif fkind == "strs":
            reads.append(
                f"int _n_{name} = Integer.parseInt(_exTake(_in));\nList<String> {name} = new ArrayList<>();\n"
                f"for (int _i = 0; _i < _n_{name}; _i++) {name}.add(_exTake(_in));"
            )
        elif fkind in ("matrix", "fmatrix"):
            box = "Long" if fkind == "matrix" else "Double"
            parse = "Long.parseLong" if fkind == "matrix" else "Double.parseDouble"
            reads.append(
                f"int _r_{name} = Integer.parseInt(_exTake(_in));\nList<List<{box}>> {name} = new ArrayList<>();\n"
                f"for (int _r = 0; _r < _r_{name}; _r++) {{\n"
                f"    String[] _p = _exTake(_in).trim().split(\"\\\\s+\");\n"
                f"    int _c = Integer.parseInt(_p[0]);\n"
                f"    List<{box}> _row = new ArrayList<>();\n"
                f"    for (int _k = 0; _k < _c; _k++) _row.add({parse}(_p[_k + 1]));\n"
                f"    {name}.add(_row);\n}}"
            )
    call = ", ".join(field["ident"] for field in built["fields"])
    guard = f"{ret} _ans = solve({call});\nif (_ans == null) {{ System.out.println(\"ERROR\"); return; }}\n" if has_error else f"{ret} _ans = solve({call});\n"
    if kind == "int":
        emit = "System.out.println(_ans);"
    elif kind == "bool":
        emit = "System.out.println(_ans ? \"true\" : \"false\");"
    elif kind == "float":
        emit = 'System.out.printf("%.12g%n", _ans);'
    elif kind in ("str", "text") and built["raw"]:
        emit = "_exPrintText(_ans);"
    elif kind in ("str", "text"):
        emit = "System.out.println(_ans);"
    elif kind in ("ints", "floats"):
        emit = "StringBuilder _sb = new StringBuilder();\nfor (int _i = 0; _i < _ans.size(); _i++) { if (_i > 0) _sb.append(' '); _sb.append(_ans.get(_i)); }\nSystem.out.println(_sb);"
    elif kind == "strs" and built["raw"]:
        emit = "System.out.println(_ans.size());\nfor (String _line : _ans) System.out.println(\"|\" + _line);"
    elif kind == "strs":
        emit = "if (_ans.isEmpty()) System.out.println();\nfor (String _line : _ans) System.out.println(_line);"
    else:
        emit = (
            "System.out.println(_ans.size());\n"
            "for (var _row : _ans) {\n"
            "    StringBuilder _sb = new StringBuilder();\n"
            "    _sb.append(_row.size());\n"
            "    for (var _v : _row) { _sb.append(' '); _sb.append(_v); }\n"
            "    System.out.println(_sb);\n"
            "}"
        )
    helper = (
        "    static String _exTake(BufferedReader in) throws Exception {\n"
        "        String line = in.readLine();\n"
        "        return line == null ? \"\" : line;\n"
        "    }\n"
    )
    if built["raw"] and kind in ("str", "text"):
        helper += (
            "    static void _exPrintText(String text) {\n"
            "        String[] parts = text.split(\"\\n\", -1);\n"
            "        System.out.println(parts.length);\n"
            "        for (String line : parts) System.out.println(\"|\" + line);\n"
            "    }\n"
        )
    prefix = "import java.util.*;\nimport java.io.*;\nimport java.nio.charset.StandardCharsets;\n\npublic class Main {\n" + helper + "\n"
    main = "\n".join(reads) + "\n" + guard + emit
    suffix = (
        "    public static void main(String[] args) throws Exception {\n"
        "        BufferedReader _in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));\n"
        + indent(main, 8) + "\n    }\n}\n"
    )
    return {"prefix": prefix, "body": body + "\n", "suffix": suffix}


def same(left, right):
    if isinstance(left, float) or isinstance(right, float):
        if left is None or right is None:
            return False
        scale = max(1.0, abs(float(left)), abs(float(right)))
        return abs(float(left) - float(right)) <= 1e-9 * scale
    if isinstance(left, list) or isinstance(right, list):
        return isinstance(left, list) and isinstance(right, list) and len(left) == len(right) and all(same(a, b) for a, b in zip(left, right))
    return left == right


def check_python(scaffold, built):
    import io
    for case in built["cases"]:
        source = scaffold["python"]["prefix"] + "def solve(*_args):\n    _seen.append(_args)\n    return _expected\n\n" + scaffold["python"]["suffix"]
        ns = {"_seen": [], "_expected": case["expected"]}
        old_in, old_out = sys.stdin, sys.stdout
        sys.stdin = io.StringIO(case["stdin"])
        sys.stdout = io.StringIO()
        try:
            exec(source, ns)
            ns["_grader_main"]()
            got = sys.stdout.getvalue()
        finally:
            sys.stdin, sys.stdout = old_in, old_out
        if len(ns["_seen"]) != 1 or len(ns["_seen"][0]) != len(case["args"]) or any(not same(a, b) for a, b in zip(ns["_seen"][0], case["args"])):
            raise RuntimeError("stdin parsed to " + repr(ns["_seen"]) + " for " + case["description"])
        if got != case["stdout"]:
            raise RuntimeError("stdout mismatch for " + case["description"] + "\n" + repr(got) + "\n" + repr(case["stdout"]))


def difficulty(built):
    if built["slug"] in HARD:
        return "hard"
    scalar_in = all(field["kind"] in ("int", "float", "bool", "str", "optstr") for field in built["fields"])
    scalar_out = built["out_kind"] in ("int", "float", "bool", "str")
    if scalar_in and scalar_out:
        return "easy"
    return "medium"


def category(built):
    slug = built["slug"]
    named = {
        "binary-search": "Search",
        "sieve": "Primes",
        "prime-factors": "Primes",
        "knapsack": "Dynamic programming",
        "change": "Dynamic programming",
        "dominoes": "Graphs",
        "flower-field": "Grids",
        "game-of-life": "Grids",
        "spiral-matrix": "Grids",
        "pascals-triangle": "Grids",
    }
    if slug in named:
        return named[slug]
    if built["out_kind"] in ("matrix", "fmatrix") or any(field["kind"] in ("matrix", "fmatrix") for field in built["fields"]):
        return "Grids"
    if any(field["kind"] in ("str", "text", "optstr", "strs") for field in built["fields"]) or built["out_kind"] in ("str", "text", "strs"):
        return "Strings"
    return "Math"


def statement_html(built):
    fields = built["fields"]
    io = "<p>Write <code>solve</code>. The locked part of the editor reads stdin and prints what you return. In Python, C++ and Java, return the answer. In C, follow the comment on the starter function. Do not print the answer yourself.</p>"
    io += "<p>Input, in order: " + "; ".join(field_phrase(field) for field in fields) + ".</p>"
    for name, keys in built["obj_notes"]:
        io += f"<p>Each {esc(name)} row is {esc(', '.join(keys))}.</p>"
    io += "<p>" + esc(output_phrase(built["out_kind"], built["raw"], built["has_error"])) + "</p>"
    if built["blurb"]:
        io += "<p>" + inline(built["blurb"]) + "</p>"
    body = markdown_html(built["statement"]) if built["statement"] else ""
    credit = (
        f'<p>Adapted from the Exercism exercise "{esc(built["slug"])}" '
        f'(https://github.com/exercism/problem-specifications/tree/main/exercises/{esc(built["slug"])}), MIT License. '
        "Copyright (c) 2014, 2019, 2021 Exercism.</p>"
    )
    if built["source"]:
        credit += "<p>Exercise source note: " + esc(built["source"]) + ".</p>"
    return io + body + credit


def order_cases(cases):
    def key(case):
        empty = case["stdout"].strip() == ""
        return (1 if case["error"] else 0, 1 if empty else 0, len(case["stdin"]) + len(case["stdout"]), case["description"])
    return sorted(cases, key=key)


def dump_problem(problem):
    text = json.dumps(problem, indent=2, ensure_ascii=False)
    return "\n".join(("    " + line) if line else line for line in text.splitlines())


def main():
    exercises = SOURCE / "exercises"
    if not exercises.is_dir():
        raise SystemExit(f"Missing Exercism checkout at {exercises}")
    catalog = json.loads((ROOT / "problems.json").read_text(encoding="utf-8"))
    have = {item["id"] for item in catalog["problems"]}
    made = []
    skipped = []
    for folder in sorted(path for path in exercises.iterdir() if path.is_dir()):
        if "EX-" + folder.name.upper() in have:
            continue
        try:
            built, reason = prepare_exercise(folder)
        except Exception as error:
            skipped.append((folder.name, str(error)))
            continue
        if built is None:
            skipped.append((folder.name, reason))
            continue
        lim = limits_of(built)
        if lim is None:
            skipped.append((folder.name, "limits"))
            continue
        try:
            scaffold = {
                "python": py_scaffold(built),
                "c": c_scaffold(built, lim),
                "cpp": cpp_scaffold(built),
                "java": java_scaffold(built),
            }
            compile(scaffold["python"]["prefix"] + scaffold["python"]["body"] + scaffold["python"]["suffix"], folder.name, "exec")
            check_python(scaffold, built)
        except Exception as error:
            skipped.append((folder.name, "scaffold: " + str(error).splitlines()[-1][:180]))
            continue
        ranked = order_cases(built["cases"])
        public_n = 1 if len(ranked) < 4 else min(3, len(ranked) - 1)
        public = ranked[:public_n]
        private = ranked[public_n:]
        level = difficulty(built)
        labels = {"easy": "Dễ", "medium": "Trung bình", "hard": "Khó"}
        problem = {
            "id": built["id"],
            "title": built["title"],
            "difficulty": level,
            "difficultyLabel": labels[level],
            "points": {"easy": 100, "medium": 200, "hard": 300}[level],
            "type": "Exercism",
            "tags": ["Exercism", category(built)],
            "timeLimitMs": 2000,
            "memoryMb": 256,
            "compare": built["compare"],
            "statementHtml": statement_html(built),
            "examples": [{
                "test": public[0]["stdin"].rstrip("\n"),
                "result": public[0]["stdout"].rstrip("\n"),
            }],
            "attribution": "Adapted from Exercism problem-specifications, MIT License. Copyright (c) 2014, 2019, 2021 Exercism.",
            "scaffold": scaffold,
        }
        made.append((problem, public, private))
    if not made:
        print("No problems generated")
        for name, reason in skipped:
            print(f"  {name}: {reason}")
        return
    public_dir = ROOT / "public-tests"
    private_root = ROOT / "codelab-judge" / "tests"
    for problem, public, private in made:
        pid = problem["id"]
        public_cases = []
        for index, case in enumerate(public):
            public_cases.append({
                "test": case["description"],
                "stdin": case["stdin"],
                "testcode": "",
                "output": case["stdout"],
                "example": index == 0,
            })
        (public_dir / f"{pid}.json").write_text(json.dumps(public_cases, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        hidden = [{
            "test": "hidden",
            "stdin": case["stdin"],
            "testcode": "",
            "output": case["stdout"],
        } for case in private]
        dest = private_root / pid / "private"
        dest.mkdir(parents=True, exist_ok=True)
        (dest / "tests.json").write_text(json.dumps(hidden, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    path = ROOT / "problems.json"
    raw = path.read_text(encoding="utf-8")
    needle = "\n  ]\n}\n"
    if not raw.endswith(needle):
        raise SystemExit("problems.json does not end as expected")
    blob = ",\n".join(dump_problem(problem) for problem, _, _ in made)
    raw = re.sub(r'"count"\s*:\s*\d+', f'"count": {len(catalog["problems"]) + len(made)}', raw, count=1)
    raw = raw[:-len(needle)] + ",\n" + blob + needle
    path.write_text(raw, encoding="utf-8")
    print(f"added {len(made)}")
    for problem, public, private in made:
        print(f"  {problem['id']} {problem['difficulty']} public={len(public)} private={len(private)} {problem['compare']}")
    print(f"skipped {len(skipped)}")
    for name, reason in skipped:
        print(f"  {name}: {reason}")


if __name__ == "__main__":
    main()
