"""Import unique INT2215 CodeRunner questions as UET problems.

Reads one Moodle export. The two uploaded files are identical, so only the
first is used. Hidden tests are written under codelab-judge/tests and are not
copied into the public web files. Student scaffolds keep includes and fixed
structure only.
"""

from __future__ import annotations

import html
import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import uet_more

ROOT = Path(__file__).resolve().parents[1]
XML = ROOT / "questions-INT2215_M-top-20261221-1422.xml"
PUBLIC = ROOT / "public-tests"
PRIVATE = ROOT / "codelab-judge" / "tests"
BANK = ROOT / "problems.json"

CPP_INCLUDES = (
    "#include <bits/stdc++.h>\n"
    "using namespace std;\n\n"
)
C_PREFIX = (
    "#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n"
    "#include <ctype.h>\n#include <math.h>\n#include <stdbool.h>\n\n"
)
PY_PREFIX = "import sys\nimport math\n\n"
JAVA_PREFIX = "import java.util.*;\nimport java.io.*;\n\npublic class Main {\n"

FILE_EXT = re.compile(r"(?i)\.(?:txt|bin|dat|csv|pgm|inp)\b")


def local(tag):
    return tag.split("}")[-1]


def field_text(node):
    if node is None:
        return ""
    for child in node:
        if local(child.tag) == "text":
            return child.text or ""
    return "".join(node.itertext())


def qtext(parent, name):
    for node in parent:
        if local(node.tag) == name:
            return field_text(node)
    return ""


def norm_stmt(statement):
    text = re.sub(r"<[^>]+>", " ", statement or "")
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip().lower()


def clean_io(value):
    text = (value or "").replace("\r\n", "\n").replace("\r", "\n")
    if text.endswith("\n"):
        text = text[:-1]
    return text


def clean_html(value):
    text = (value or "").strip()
    text = re.sub(r"(?is)<script\b.*?>.*?</script>", "", text)
    text = re.sub(r"(?is)<style\b.*?>.*?</style>", "", text)
    text = re.sub(r"(?i)\s+on\w+\s*=\s*(\"[^\"]*\"|'[^']*')", "", text)
    text = re.sub(r"\\\((.+?)\\\)", lambda m: html.escape(m.group(1).strip()), text)
    text = re.sub(r"\\\[(.+?)\\\]", lambda m: html.escape(m.group(1).strip()), text, flags=re.S)
    return text.strip()


def tests_of(question):
    rows = []
    for node in question.iter():
        if local(node.tag) != "testcase":
            continue
        fields = {}
        for child in node:
            fields[local(child.tag)] = field_text(child)
        display = (fields.get("display") or "").strip().upper()
        rows.append({
            "stdin": clean_io(fields.get("stdin")),
            "output": clean_io(fields.get("expected")),
            "testcode": (fields.get("testcode") or "").strip(),
            "extra": (fields.get("extra") or "").strip(),
            "display": display,
            "example": node.attrib.get("useasexample") == "1" and display == "SHOW",
        })
    return rows


def looks_like_file(text):
    sample = (text or "").strip()
    if not sample:
        return False
    first = sample.splitlines()[0].strip()
    if not first or len(first) > 80:
        return False
    if FILE_EXT.search(first):
        return True
    if first.startswith(("first_", "Bailey_")):
        return True
    if re.fullmatch(r"test\d+", first):
        return True
    return False


def needs_file(question, tests):
    if any(looks_like_file(row["stdin"]) for row in tests):
        return True
    if any(FILE_EXT.search(row["testcode"] or "") for row in tests):
        return True
    return False


def unique_questions(root):
    groups = {}
    order = []
    for question in root.iter():
        if local(question.tag) != "question" or question.attrib.get("type") != "coderunner":
            continue
        key = norm_stmt(qtext(question, "questiontext"))
        if not key:
            continue
        if key not in groups:
            groups[key] = []
            order.append(key)
        groups[key].append(question)
    chosen = []
    skipped_dup = 0
    for key in order:
        items = groups[key]
        skipped_dup += len(items) - 1
        items = sorted(items, key=lambda q: len(tests_of(q)), reverse=True)
        chosen.append(items[0])
    return chosen, skipped_dup


def strip_twig(text):
    text = text.replace("{{ STUDENT_ANSWER }}", "")
    text = re.sub(r"\{%\s*for TEST in TESTCASES\s*%\}", "", text)
    text = re.sub(r"\{%\s*endfor\s*%\}", "", text)
    text = re.sub(
        r"\{%\s*if not loop\.last\s*%\}.*?\{%\s*endif\s*%\}",
        "",
        text,
        flags=re.S,
    )
    return text


def template_parts(template):
    marker = "{{ STUDENT_ANSWER }}"
    if marker not in template:
        return template, ""
    before, after = template.split(marker, 1)
    return before, after


def empty_bodies(code):
    """Keep declarations and signatures. Drop statement bodies."""
    if not code.strip():
        return ""
    out = []
    i = 0
    n = len(code)
    while i < n:
        if code[i] == "{":
            depth = 1
            i += 1
            while i < n and depth:
                if code[i] == "{":
                    depth += 1
                elif code[i] == "}":
                    depth -= 1
                i += 1
            out.append("{\n    \n}")
            continue
        out.append(code[i])
        i += 1
    text = "".join(out)
    text = re.sub(r"\n{3,}", "\n\n", text).strip() + "\n"
    return text


def signatures_from_statement(statement):
    found = []
    for raw in re.findall(r"<code>(.*?)</code>", statement or "", flags=re.S | re.I):
        text = html.unescape(re.sub(r"<[^>]+>", "", raw))
        text = re.sub(r"\s+", " ", text).strip().strip(";")
        if "(" in text and ")" in text and not text.lower().startswith("cout"):
            if text not in found:
                found.append(text)
    return found


def stub_from_signature(sig):
    sig = sig.strip().rstrip(";")
    if "{" in sig:
        sig = sig.split("{", 1)[0].strip()
    return sig + " {\n    \n}\n"


def function_body(preload, statement, testcodes):
    cleaned = empty_bodies(preload)
    if cleaned.strip() and ("(" in cleaned or "class " in cleaned or "struct " in cleaned):
        # Drop dummy writes that survived only as comments; bodies are already empty.
        cleaned = re.sub(r"(?m)^\s*//.*(?:Your code|Change this|your code).*\n", "", cleaned)
        return cleaned if cleaned.endswith("\n") else cleaned + "\n"
    sigs = signatures_from_statement(statement)
    if not sigs:
        names = []
        for code in testcodes:
            for name in re.findall(r"\b([A-Za-z_]\w*)\s*\(", code):
                if name not in {"cin", "cout", "if", "for", "while", "print", "main", "vector", "string"}:
                    if name not in names:
                        names.append(name)
        if names:
            return "\n".join(f"// Viết hàm {name}.\n" for name in names)
        return "// Viết các hàm theo yêu cầu.\n"
    return "\n".join(stub_from_signature(sig) for sig in sigs) + "\n"


def program_scaffold():
    return {
        "python": {
            "prefix": PY_PREFIX,
            "body": "# Viết chương trình.\n",
            "suffix": "",
        },
        "c": {
            "prefix": C_PREFIX,
            "body": "int main(void) {\n    \n    return 0;\n}\n",
            "suffix": "",
        },
        "cpp": {
            "prefix": CPP_INCLUDES,
            "body": "int main() {\n    \n    return 0;\n}\n",
            "suffix": "",
        },
        "java": {
            "prefix": JAVA_PREFIX,
            "body": "    public static void main(String[] args) throws Exception {\n        \n    }\n",
            "suffix": "}\n",
        },
    }


def other_language_scaffold():
    pack = program_scaffold()
    pack["python"]["body"] = "# Đọc stdin và in stdout giống ví dụ.\n"
    pack["c"]["body"] = "int main(void) {\n    \n    return 0;\n}\n"
    pack["java"]["body"] = "    public static void main(String[] args) throws Exception {\n        \n    }\n"
    return pack


def cpp_function_scaffold(prefix, body, suffix):
    pack = other_language_scaffold()
    prefix = prefix.strip() + "\n\n" if prefix.strip() else CPP_INCLUDES
    if "using namespace std" not in prefix and "#include" in prefix:
        prefix = prefix.rstrip() + "\nusing namespace std;\n\n"
    if "#include" not in prefix:
        prefix = CPP_INCLUDES + prefix
    pack["cpp"] = {
        "prefix": prefix if prefix.endswith("\n") else prefix + "\n",
        "body": body if body.endswith("\n") else body + "\n",
        "suffix": suffix if suffix.endswith("\n") else suffix + "\n",
    }
    return pack


def default_function_main(testcode):
    code = testcode.strip()
    if code and not code.endswith(";") and not code.endswith("}"):
        code += ";"
    return (
        "\nint main() {\n"
        "    ios::sync_with_stdio(false);\n"
        "    cin.tie(nullptr);\n"
        + ("    " + code.replace("\n", "\n    ") + "\n" if code else "")
        + "    return 0;\n"
        "}\n"
    )


def convert_template_main(after, testcode, extra):
    text = strip_twig(after)
    text = text.replace("{{ TEST.testcode }}", testcode)
    text = text.replace("{{ TEST.extra }}", extra)
    if "{{" in text or "{%" in text:
        raise ValueError("template still has twig")
    return "\n" + text.strip() + "\n"


def note(statement, text):
    return statement + "<p><strong>Định dạng chấm:</strong> " + text + "</p>"


def rewrite(tests, stdin_fn):
    out = []
    for row in tests:
        item = dict(row)
        item["stdin"] = stdin_fn(row)
        out.append(item)
    return out


# --- custom harnesses for tests whose driver changes from case to case ---

def adapt_print_array(tests):
    def stdin_fn(row):
        nums = row["stdin"].split()
        return str(len(nums)) + "\n" + " ".join(nums)
    body = (
        "void readArray(int a[], int n) {\n    \n}\n\n"
        "void printArray(int a[], int n) {\n    \n}\n"
    )
    suffix = """
int main() {
    int n;
    if (!(cin >> n)) return 0;
    vector<int> a(n);
    readArray(a.data(), n);
    printArray(a.data(), n);
    return 0;
}
"""
    return rewrite(tests, stdin_fn), body, suffix, (
        "Dòng đầu là số phần tử n, dòng sau là n số nguyên. "
        "Khung chương trình gọi readArray rồi printArray."
    )


def adapt_sorted(tests):
    def stdin_fn(row):
        flag = "1" if "true" in row["testcode"] else "0"
        return flag + "\n" + row["stdin"]
    body = "void sort(float array[], int size, bool isAscending) {\n    \n}\n"
    suffix = """
int main() {
    int ascending;
    int n;
    cin >> ascending >> n;
    vector<float> array(n);
    for (int i = 0; i < n; i++) cin >> array[i];
    sort(array.data(), n, ascending != 0);
    cout << fixed << setprecision(2);
    for (int i = 0; i < n; i++) cout << array[i] << " ";
    return 0;
}
"""
    return rewrite(tests, stdin_fn), body, suffix, (
        "Dòng đầu là 1 nếu cần sắp xếp tăng dần, 0 nếu giảm dần. "
        "Dòng tiếp theo là n, dòng sau là n số thực."
    )


def adapt_reverse_like(tests, fn, body):
    def stdin_fn(row):
        code = row["testcode"]
        if "cin >> s" in code:
            return "0\n" + row["stdin"]
        if "*(s) = '\\0'" in code or '*(s) = \'\\0\'' in code:
            return "1\n"
        return "2\n"
    suffix = f"""
int main() {{
    int mode;
    cin >> mode;
    char *s = new char[50];
    if (mode == 0) {{
        cin >> s;
        {fn}(s);
        cout << s;
    }} else if (mode == 1) {{
        s[0] = '\\0';
        {fn}(s);
        cout << ":" << s;
    }} else {{
        for (int i = 0; i < 49; i++) s[i] = 'a';
        s[49] = '\\0';
        {fn}(s);
        cout << ":" << s << ":";
    }}
    return 0;
}}
"""
    return rewrite(tests, stdin_fn), body, suffix, (
        "Số đầu là chế độ kiểm tra. Chế độ 0: dòng sau là xâu cần xử lý. "
        "Chế độ 1 và 2 dùng xâu cố định trong khung chương trình."
    )


def adapt_square(tests):
    def stdin_fn(row):
        nums = re.findall(r"-?\d+", row["testcode"])
        rev = "1" if "size() - 1" in row["testcode"] else "0"
        return f"{nums[0]} {nums[1]} {rev}"
    body = "vector<int> listSquare(int a, int b) {\n    return {};\n}\n"
    suffix = """
int main() {
    int a, b, rev;
    cin >> a >> b >> rev;
    vector<int> values = listSquare(a, b);
    cout << values.size() << endl;
    if (!rev) {
        for (int i = 0; i < (int)values.size(); i++) cout << values[i] << " ";
    } else {
        for (int i = (int)values.size() - 1; i >= 0; i--) cout << values[i] << " ";
    }
    return 0;
}
"""
    return rewrite(tests, stdin_fn), body, suffix, (
        "Một dòng gồm a, b và cờ in. Cờ 0 in xuôi, cờ 1 in ngược. "
        "Khung chương trình gọi listSquare(a, b)."
    )


def adapt_combine(tests):
    def stdin_fn(row):
        words = re.findall(r'"([^"]*)"', row["testcode"])
        # Last quoted string is the comparison target used by the original driver.
        words = words[:-1]
        return str(len(words)) + "\n" + "\n".join(words)
    body = "string combine(vector<string> words) {\n    return \"\";\n}\n"
    suffix = """
int main() {
    int n;
    cin >> n;
    vector<string> words(n);
    for (int i = 0; i < n; i++) cin >> words[i];
    cout << combine(words) << endl;
    return 0;
}
"""
    # Original expected output ends with true/false from a self-check.
    # The combined string is already the first line, so the driver prints only that line.
    rewritten = rewrite(tests, stdin_fn)
    for row in rewritten:
        lines = row["output"].split("\n")
        if lines and lines[-1] in {"true", "false"}:
            row["output"] = "\n".join(lines[:-1])
    return rewritten, body, suffix, (
        "Dòng đầu là số từ n, n dòng sau mỗi dòng một từ. In ra xâu đã nối."
    )


def adapt_complex(tests):
    body = (
        "void print(Complex c) {\n    \n}\n\n"
        "Complex add(Complex a, Complex b) {\n    return a;\n}\n\n"
        "int compare(Complex a, Complex b) {\n    return 0;\n}\n"
    )
    # add returning a is a stub placeholder, not a solution. Use empty body instead.
    body = (
        "void print(Complex c) {\n    \n}\n\n"
        "Complex add(Complex a, Complex b) {\n    Complex r;\n    r.a = 0;\n    r.b = 0;\n    return r;\n}\n\n"
        "int compare(Complex a, Complex b) {\n    return 0;\n}\n"
    )
    suffix = """
int main() {
    int mode;
    cin >> mode;
    if (mode == 1) {
        Complex c1, c2;
        cin >> c1.a >> c1.b >> c2.a >> c2.b;
        print(add(c1, c2));
        cout << compare(c1, c2);
    } else {
        Complex c[5];
        for (int i = 0; i < 5; i++) cin >> c[i].a >> c[i].b;
        for (int i = 0; i < 5; i++) print(c[i]);
        cout << compare(c[0], c[1]) << endl;
        cout << compare(c[2], c[3]) << endl;
        cout << compare(c[4], add(c[4], c[3])) << endl;
        print(add(c[0], add(c[1], c[2])));
    }
    return 0;
}
"""
    stdins = ["1\n1 3\n2 1", "2\n-1 0\n1 -2\n0 1\n0 0\n2 1"]
    if len(tests) != 2:
        raise ValueError("Số phức test count")
    rewritten = []
    for row, stdin in zip(tests, stdins):
        item = dict(row)
        item["stdin"] = stdin
        rewritten.append(item)
    return rewritten, body, suffix, (
        "Số đầu là chế độ. Chế độ 1: hai số phức, mỗi số gồm phần thực và phần ảo. "
        "Chế độ 2: năm số phức theo cùng cách."
    )


def adapt_image(tests):
    def stdin_fn(row):
        nums = [int(x) for x in re.findall(r"-?\d+", row["testcode"])]
        # pixels then width then height, matching Image img = {pixels, width, height}
        width, height = nums[-2], nums[-1]
        pixels = nums[:-2]
        return f"{width} {height}\n" + " ".join(str(v) for v in pixels)
    body = (
        "void printImage(Image img) {\n    \n}\n\n"
        "Image halve(Image img) {\n    return img;\n}\n"
    )
    suffix = """
int main() {
    int width, height;
    cin >> width >> height;
    vector<int> pixels(width * height);
    for (int i = 0; i < width * height; i++) cin >> pixels[i];
    Image img;
    img.pixels = pixels.data();
    img.width = width;
    img.height = height;
    printImage(img);
    printImage(halve(img));
    return 0;
}
"""
    return rewrite(tests, stdin_fn), body, suffix, (
        "Dòng đầu là width và height. Các số sau là width*height điểm ảnh theo hàng."
    )


def adapt_student(tests):
    body = (
        "void print(const vector<Student>& student_list) {\n    \n}\n\n"
        "int find(const vector<Student>& student_list, string id) {\n    return -1;\n}\n\n"
        "vector<Student> top3(const vector<Student>& student_list) {\n    return {};\n}\n"
    )
    suffix = """
int main() {
    int n;
    cin >> n;
    vector<Student> students(n);
    for (int i = 0; i < n; i++) {
        cin >> students[i].id;
        string name;
        getline(cin, name);
        // name and score are on the rest of the line: name|score
    }
    return 0;
}
"""
    # The loop above is incomplete on purpose; replaced below with a real driver.
    suffix = """
int main() {
    int n;
    cin >> n;
    string line;
    getline(cin, line);
    vector<Student> students;
    for (int i = 0; i < n; i++) {
        getline(cin, line);
        size_t a = line.find('|');
        size_t b = line.rfind('|');
        Student s;
        s.id = line.substr(0, a);
        s.name = line.substr(a + 1, b - a - 1);
        s.gpa = atof(line.substr(b + 1).c_str());
        students.push_back(s);
    }
    string q1, q2;
    cin >> q1 >> q2;
    print(top3(students));
    cout << find(students, q1) << endl;
    cout << find(students, q2) << endl;
    return 0;
}
"""
    stdin = (
        "5\n"
        "1|Le Quang Duy|5.5\n"
        "2|Nguyen Tan Dat|6\n"
        "10|Cao Duy Manh|3\n"
        "4|Nguyen Van Ngoc|4.5\n"
        "3|Trieu Dinh Nguyen|4\n"
        "10 11"
    )
    rewritten = []
    for row in tests:
        item = dict(row)
        item["stdin"] = stdin
        rewritten.append(item)
    return rewritten, body, suffix, (
        "Dòng đầu là số sinh viên n. Mỗi dòng sau có dạng id|họ tên|điểm. "
        "Dòng cuối là hai mã cần tìm. Khung chương trình gọi top3 và find."
    )


def frac_body_methods():
    return """class MyFraction {
private:
    int a, b;
public:
    MyFraction(int _a = 1, int _b = 1);
    void print() const;
    MyFraction add(const MyFraction& f) const;
    MyFraction substract(const MyFraction& f) const;
    MyFraction multiply(const MyFraction& f) const;
    MyFraction divide(const MyFraction& f) const;
    void simplify();
    int compare(const MyFraction& f) const;
};

MyFraction::MyFraction(int _a, int _b) {
    
}
void MyFraction::print() const {
    
}
MyFraction MyFraction::add(const MyFraction& f) const {
    return *this;
}
MyFraction MyFraction::substract(const MyFraction& f) const {
    return *this;
}
MyFraction MyFraction::multiply(const MyFraction& f) const {
    return *this;
}
MyFraction MyFraction::divide(const MyFraction& f) const {
    return *this;
}
void MyFraction::simplify() {
    
}
int MyFraction::compare(const MyFraction& f) const {
    return 0;
}
"""


def adapt_fraction_class(tests):
    mapping = {
        tests[0]["testcode"]: "1\n1 3\n1 3",
    }
    # Build stdin from the literal constructors in each driver.
    rewritten = []
    drivers = []
    for index, row in enumerate(tests, start=1):
        nums = re.findall(r"-?\d+", row["testcode"])
        item = dict(row)
        item["stdin"] = str(index) + ("\n" + " ".join(nums) if nums else "")
        rewritten.append(item)
        drivers.append(row["testcode"])
    suffix = """
int main() {
    int mode;
    cin >> mode;
    if (mode == 1) {
        int a, b, c, d; cin >> a >> b >> c >> d;
        MyFraction x(a, b), y(c, d);
        x = x.add(y);
        x.print();
    } else if (mode == 2) {
        int a, b; cin >> a >> b;
        MyFraction x, y(a, b);
        x = x.substract(y);
        x.print();
    } else if (mode == 3) {
        int a, b, c, d; cin >> a >> b >> c >> d;
        MyFraction x(a, b), y(c, d);
        x = x.multiply(y);
        x.print();
    } else if (mode == 4) {
        int a, b, c, d, e, f; cin >> a >> b >> c >> d >> e >> f;
        MyFraction x(a, b), y(c, d), z(e, f);
        x = x.multiply(y.substract(z));
        x.print();
    } else if (mode == 5) {
        int a, b, c, d; cin >> a >> b >> c >> d;
        MyFraction x(a, b), y(c, d), z;
        MyFraction result = (x.multiply(y)).divide(z);
        result.print();
    } else if (mode == 6) {
        int a, b; cin >> a >> b;
        MyFraction x(a, b);
        x.print();
    } else if (mode == 7) {
        int a, b, c, d, e, f; cin >> a >> b >> c >> d >> e >> f;
        MyFraction x(a, b), y(c, d), z(e, f);
        MyFraction result1 = x.add(y);
        MyFraction result2 = y.substract(z);
        if (result1.compare(result2) == 1) cout << "result1 > result2";
        else cout << "result1 <= result2";
    } else {
        int a, b, c, d, e, f; cin >> a >> b >> c >> d >> e >> f;
        MyFraction x(a, b), y(c, d), z(e, f);
        MyFraction result1 = x.add(y);
        MyFraction result2 = y.substract(z);
        if (result1.compare(result2) == -1) cout << "result1 < result2";
        else cout << "result1 >= result2";
    }
    return 0;
}
"""
    if len(tests) != 8:
        raise ValueError("fraction class tests")
    return rewritten, frac_body_methods(), suffix, (
        "Số đầu là chế độ từ 1 đến 8, theo thứ tự các phép trong đề. "
        "Các số sau là tử và mẫu dùng cho chế độ đó."
    )


def adapt_named(name, tests, template, preload, statement):
    """Return (tests, prefix, body, suffix, note) or None."""
    prefix, _after = template_parts(template) if template.strip() else (CPP_INCLUDES, "")
    if name in {"06. PrintArray", "PrintArray"}:
        tests, body, suffix, text = adapt_print_array(tests)
        return tests, prefix or CPP_INCLUDES, body, suffix, text
    if name in {"08. SortedArray", "SortedArray"}:
        tests, body, suffix, text = adapt_sorted(tests)
        prefix = (prefix or CPP_INCLUDES)
        if "iomanip" not in prefix:
            prefix = "#include <iomanip>\n" + prefix
        return tests, prefix, body, suffix, text
    if name == "09. Đảo ngược xâu (con trỏ)":
        tests, body, suffix, text = adapt_reverse_like(
            tests, "reverse", "void reverse(char *s) {\n    \n}\n"
        )
        return tests, prefix, body, suffix, text
    if name == "10. Lọc phải (con trỏ)":
        tests, body, suffix, text = adapt_reverse_like(
            tests, "rFilter", "void rFilter(char *s) {\n    \n}\n"
        )
        return tests, prefix, body, suffix, text
    if name == "02. Số chính phương":
        tests, body, suffix, text = adapt_square(tests)
        return tests, prefix or CPP_INCLUDES, body, suffix, text
    if name == "05. Nối xâu":
        tests, body, suffix, text = adapt_combine(tests)
        return tests, prefix or CPP_INCLUDES, body, suffix, text
    if name == "01. Số phức":
        tests, body, suffix, text = adapt_complex(tests)
        return tests, prefix, body, suffix, text
    if name == "02. Ảnh":
        tests, body, suffix, text = adapt_image(tests)
        return tests, prefix, body, suffix, text
    if name == "03. Sinh viên":
        tests, body, suffix, text = adapt_student(tests)
        return tests, prefix, body, suffix, text
    if name == "04. Phân số (class, chưa nạp chồng toán tử)":
        tests, body, suffix, text = adapt_fraction_class(tests)
        return tests, prefix or CPP_INCLUDES, body, suffix, text
    extra = uet_more.adapt(name, tests, prefix or CPP_INCLUDES, preload)
    if extra:
        return extra
    return None


def difficulty_of(name, statement, runner):
    blob = (name + " " + statement).lower()
    hard_keys = (
        "class", "danh sách", "liên kết", "con trỏ", "ngoại lệ", "big",
        "số lớn", "đệ quy", "recursion", "tree", "cây",
    )
    medium_keys = (
        "mảng", "array", "xâu", "string", "vector", "sắp xếp", "sort",
        "ma trận", "matrix", "pointer",
    )
    if runner == "cpp_function" and any(k in blob for k in hard_keys):
        return "hard", "Khó", 300
    if any(k in blob for k in hard_keys):
        return "hard", "Khó", 300
    if any(k in blob for k in medium_keys):
        return "medium", "Trung bình", 200
    return "easy", "Dễ", 100


def compare_of(outputs):
    for output in outputs:
        for line in output.split("\n"):
            if line.startswith(" ") or line.endswith(" ") or "  " in line:
                return "exact"
    return "tokens"


def split_tests(tests):
    public = [row for row in tests if row["display"] == "SHOW"]
    private = [row for row in tests if row["display"] != "SHOW"]
    if not public and private:
        public = [private[0]]
        private = private[1:]
    if not private and len(public) >= 2:
        private = public[1:]
        public = public[:1]
    return public, private


def example_of(rows):
    row = min(rows, key=lambda item: len(item["stdin"]) + len(item["output"]))
    stdin = row["stdin"]
    output = row["output"]
    if len(stdin) > 400:
        stdin = stdin[:400] + "\n…"
    if len(output) > 400:
        output = output[:400] + "\n…"
    return {"test": stdin, "result": output}


def pack_public(rows):
    packed = []
    for index, row in enumerate(rows, start=1):
        packed.append({
            "test": row["stdin"] or f"public-{index:02d}",
            "stdin": row["stdin"],
            "testcode": "",
            "output": row["output"],
            "example": index == 1,
        })
    return packed


def pack_private(rows):
    packed = []
    for index, row in enumerate(rows, start=1):
        packed.append({
            "test": f"hidden-{index:02d}",
            "stdin": row["stdin"],
            "testcode": "",
            "output": row["output"],
        })
    return packed


def build_function(question, tests):
    name = qtext(question, "name").strip()
    template = qtext(question, "template")
    preload = qtext(question, "answerpreload")
    statement = qtext(question, "questiontext")
    custom = adapt_named(name, tests, template, preload, statement)
    if custom:
        tests, prefix, body, suffix, text = custom
        return tests, cpp_function_scaffold(prefix, body, suffix), text

    codes = []
    for row in tests:
        if row["testcode"] not in codes:
            codes.append(row["testcode"])
    extras = {row["extra"] for row in tests}
    if len(codes) != 1 or len(extras) != 1:
        raise ValueError("varying driver")

    if template.strip() and "{{ STUDENT_ANSWER }}" in template:
        prefix, after = template_parts(template)
        suffix = convert_template_main(after, codes[0], next(iter(extras)))
    else:
        prefix = CPP_INCLUDES
        suffix = default_function_main(codes[0])
    body = function_body(preload, statement, codes)
    return tests, cpp_function_scaffold(prefix, body, suffix), ""


def main():
    root = ET.parse(XML).getroot()
    chosen, skipped_dup = unique_questions(root)
    bank = json.loads(BANK.read_text(encoding="utf-8"))
    existing_stmt = {norm_stmt(item.get("statementHtml") or "") for item in bank["problems"]}

    imported = []
    skipped_file = []
    failed = []
    next_id = 1

    for question in chosen:
        name = qtext(question, "name").strip() or "Bài"
        statement = clean_html(qtext(question, "questiontext"))
        if norm_stmt(statement) in existing_stmt:
            skipped_dup += 1
            continue
        tests = tests_of(question)
        if not tests:
            failed.append((name, "no tests"))
            continue
        if needs_file(question, tests):
            skipped_file.append(name)
            continue
        runner = qtext(question, "coderunnertype").strip()
        note_text = ""
        try:
            if runner == "cpp_function":
                tests, scaffold, note_text = build_function(question, tests)
            else:
                scaffold = program_scaffold()
        except Exception as exc:
            failed.append((name, str(exc)))
            continue
        if note_text:
            statement = note(statement, note_text)
        public, private = split_tests(tests)
        pid = f"UET-{next_id:03d}"
        next_id += 1
        difficulty, label, points = difficulty_of(name, statement, runner)
        cpu = qtext(question, "cputimelimitsecs").strip()
        try:
            time_ms = int(float(cpu) * 1000) if cpu else 2000
        except ValueError:
            time_ms = 2000
        time_ms = max(1000, min(time_ms, 10000))
        problem = {
            "id": pid,
            "title": name,
            "difficulty": difficulty,
            "difficultyLabel": label,
            "points": points,
            "type": "C++",
            "tags": ["UET", "C++"],
            "timeLimitMs": time_ms,
            "memoryMb": 256,
            "compare": compare_of([row["output"] for row in tests]),
            "statementHtml": statement,
            "examples": [example_of(public)] if public else [],
            "attribution": "Bài từ bộ câu hỏi INT2215.",
            "scaffold": scaffold,
            "_public": public,
            "_private": private,
            "_name": name,
        }
        imported.append(problem)

    report = {
        "imported": len(imported),
        "skipped_dup": skipped_dup,
        "skipped_file": skipped_file,
        "failed": failed,
        "need_tests": [p["id"] + " " + p["_name"] for p in imported if not p["_public"] or not p["_private"]],
    }
    (ROOT / "scripts" / "_uet_import_report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(json.dumps({k: report[k] for k in ("imported", "skipped_dup", "failed", "need_tests")}, ensure_ascii=False, indent=2))
    print("skipped_file", len(skipped_file))
    if failed:
        print("FAILED")
        for name, reason in failed:
            print(" ", name, ":", reason)
        return

    # Write only when every kept problem converted.
    for problem in imported:
        pid = problem["id"]
        (PUBLIC / f"{pid}.json").write_text(
            json.dumps(pack_public(problem["_public"]), ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        dest = PRIVATE / pid / "private"
        dest.mkdir(parents=True, exist_ok=True)
        (dest / "tests.json").write_text(
            json.dumps(pack_private(problem["_private"]), ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        problem.pop("_public")
        problem.pop("_private")
        problem.pop("_name")
        bank["problems"].append(problem)
    bank["count"] = len(bank["problems"])
    bank["version"] = 4
    BANK.write_text(json.dumps(bank, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("wrote", bank["count"])


if __name__ == "__main__":
    main()
