"""Build the locked editor scaffolds for every problem and language."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

PY_PREFIX = "import sys\nimport math\n\n"
C_PREFIX = (
    "#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n"
    "#include <ctype.h>\n#include <math.h>\n#include <stdbool.h>\n\n"
)
CPP_PREFIX = "#include <bits/stdc++.h>\nusing namespace std;\n\n"
JAVA_PREFIX = "import java.util.*;\nimport java.io.*;\n\npublic class Main {\n"


def indent(text, spaces=4):
    pad = " " * spaces
    lines = text.strip("\n").split("\n")
    return "\n".join(pad + line if line else "" for line in lines)


def finish_body(body):
    text = body if body.endswith("\n") else body + "\n"
    if not text.endswith("\n\n"):
        text += "\n"
    return text


def py_pack(body, main):
    suffix = "def _grader_main():\n" + indent(main) + "\n\nif __name__ == \"__main__\":\n    _grader_main()\n"
    return {"prefix": PY_PREFIX, "body": finish_body(body), "suffix": suffix}


def c_pack(body, main):
    suffix = "int main(void) {\n" + indent(main) + "\n    return 0;\n}\n"
    return {"prefix": C_PREFIX, "body": finish_body(body), "suffix": suffix}


def cpp_pack(body, main):
    suffix = "int main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n" + indent(main) + "\n    return 0;\n}\n"
    return {"prefix": CPP_PREFIX, "body": finish_body(body), "suffix": suffix}


def java_pack(body, main):
    suffix = "    public static void main(String[] args) throws Exception {\n        Scanner sc = new Scanner(System.in);\n" + indent(main, 8) + "\n    }\n}\n"
    return {"prefix": JAVA_PREFIX, "body": finish_body(body), "suffix": suffix}


def pack(py_body, py_main, c_body, c_main, cpp_body, cpp_main, java_body, java_main):
    return {
        "python": py_pack(py_body, py_main),
        "c": c_pack(c_body, c_main),
        "cpp": cpp_pack(cpp_body, cpp_main),
        "java": java_pack(java_body, java_main),
    }


def show(lang, expr, kind):
    if kind == "void":
        return expr if lang == "python" else expr + ";"
    if kind == "int":
        return {
            "python": f"print({expr})",
            "c": f'printf("%lld\\n", (long long)({expr}));',
            "cpp": f'cout << ({expr}) << "\\n";',
            "java": f"System.out.println({expr});",
        }[lang]
    if kind == "float2":
        return {
            "python": f'print(f"{{{expr}:.2f}}")',
            "c": f'printf("%.2f\\n", (double)({expr}));',
            "cpp": f'cout << fixed << setprecision(2) << ({expr}) << "\\n";',
            "java": f'System.out.printf("%.2f%n", (double)({expr}));',
        }[lang]
    if kind == "float1":
        return {
            "python": f'print(f"{{{expr}:.1f}}")',
            "c": f'printf("%.1f\\n", (double)({expr}));',
            "cpp": f'cout << fixed << setprecision(1) << ({expr}) << "\\n";',
            "java": f'System.out.printf("%.1f%n", (double)({expr}));',
        }[lang]
    if kind == "plain":
        return {
            "python": f"print({expr})",
            "c": f'printf("%g\\n", (double)({expr}));',
            "cpp": f'cout << ({expr}) << "\\n";',
            "java": f"System.out.println({expr});",
        }[lang]
    if kind == "pybool":
        return {
            "python": f"print({expr})",
            "c": f'printf("%s\\n", ({expr}) ? "True" : "False");',
            "cpp": f'cout << (({expr}) ? "True" : "False") << "\\n";',
            "java": f'System.out.println(({expr}) ? "True" : "False");',
        }[lang]
    if kind == "javabool":
        return {
            "python": f'print("true" if {expr} else "false")',
            "c": f'printf("%s\\n", ({expr}) ? "true" : "false");',
            "cpp": f'cout << (({expr}) ? "true" : "false") << "\\n";',
            "java": f"System.out.println({expr});",
        }[lang]
    if kind == "cbool":
        return {
            "python": f'print(1 if {expr} else 0)',
            "c": f'printf("%d\\n", ({expr}) ? 1 : 0);',
            "cpp": f'cout << (({expr}) ? 1 : 0) << "\\n";',
            "java": f'System.out.println(({expr}) ? 1 : 0);',
        }[lang]
    if kind == "text":
        return {
            "python": f"text = {expr}\nsys.stdout.write(text if text.endswith(\"\\n\") else text + \"\\n\")",
            "c": f'printf("%s\\n", {expr});',
            "cpp": f'cout << ({expr}) << "\\n";',
            "java": f"System.out.println({expr});",
        }[lang]
    if kind == "pair_lines":
        return {
            "python": f"first, second = {expr}\nprint(first)\nprint(second)",
            "c": f"long long first = 0, second = 0;\n{expr};\nprintf(\"%lld\\n%lld\\n\", first, second);",
            "cpp": f"auto ans = {expr};\ncout << ans.first << \"\\n\" << ans.second << \"\\n\";",
            "java": f"long[] ans = {expr};\nSystem.out.println(ans[0]);\nSystem.out.println(ans[1]);",
        }[lang]
    if kind == "pair_fixed2":
        return {
            "python": f"area, peri = {expr}\nprint(f\"{{area:.2f}} {{peri:.2f}}\")",
            "c": f"double area = 0, peri = 0;\n{expr};\nprintf(\"%.2f %.2f\\n\", area, peri);",
            "cpp": f"auto ans = {expr};\ncout << fixed << setprecision(2) << ans.first << \" \" << ans.second << \"\\n\";",
            "java": f"double[] ans = {expr};\nSystem.out.printf(\"%.2f %.2f%n\", ans[0], ans[1]);",
        }[lang]
    if kind == "space2":
        return {
            "python": f"first, second = {expr}\nprint(first, second)",
            "c": f"long long first = 0, second = 0;\n{expr};\nprintf(\"%lld %lld\\n\", first, second);",
            "cpp": f"auto ans = {expr};\ncout << ans.first << \" \" << ans.second << \"\\n\";",
            "java": f"long[] ans = {expr};\nSystem.out.println(ans[0] + \" \" + ans[1]);",
        }[lang]
    raise ValueError(kind)


def read_ints(lang, names, kind="int"):
    if lang == "python":
        cast = "int" if kind == "int" else "float"
        lines = ["parts = sys.stdin.read().split()"]
        for index, name in enumerate(names):
            lines.append(f"{name} = {cast}(parts[{index}])")
        return "\n".join(lines)
    if lang == "c":
        ctype = "long long" if kind == "int" else "double"
        spec = "%lld" if kind == "int" else "%lf"
        decl = ", ".join(names)
        args = ", ".join("&" + name for name in names)
        return f"{ctype} {decl};\nscanf(\"{' '.join([spec] * len(names))}\", {args});"
    if lang == "cpp":
        ctype = "long long" if kind == "int" else "double"
        decl = ", ".join(names)
        reads = " >> ".join(names)
        return f"{ctype} {decl};\ncin >> {reads};"
    ctype = "long" if kind == "int" else "double"
    method = "nextLong" if kind == "int" else "nextDouble"
    return "\n".join(f"{ctype} {name} = sc.{method}();" for name in names)


def read_line(lang, name="text"):
    if lang == "python":
        return f'{name} = sys.stdin.read().splitlines()\n{name} = {name}[0] if {name} else ""'
    if lang == "c":
        return (
            f"char {name}[8192];\n"
            f"if (!fgets({name}, sizeof {name}, stdin)) {name}[0] = 0;\n"
            f"else {{ size_t n = strlen({name}); if (n && {name}[n - 1] == '\\n') {name}[--n] = 0; if (n && {name}[n - 1] == '\\r') {name}[--n] = 0; }}"
        )
    if lang == "cpp":
        return f"string {name};\ngetline(cin, {name});"
    return f'String {name} = sc.hasNextLine() ? sc.nextLine() : "";'


def read_line_int(lang, name="text", number="k"):
    if lang == "python":
        return f'rows = sys.stdin.read().splitlines()\n{name} = rows[0] if rows else ""\n{number} = int(rows[1]) if len(rows) > 1 and rows[1] != "" else 0'
    if lang == "c":
        return read_line("c", name) + f"\nint {number} = 0;\nscanf(\"%d\", &{number});"
    if lang == "cpp":
        return f"string {name};\nint {number} = 0;\ngetline(cin, {name});\ncin >> {number};"
    return (
        f'String {name} = sc.hasNextLine() ? sc.nextLine() : "";\n'
        f'int {number} = sc.hasNextLine() ? Integer.parseInt(sc.nextLine().trim()) : 0;'
    )


def read_all_ints(lang, name="nums"):
    if lang == "python":
        return f"{name} = [int(part) for part in sys.stdin.read().split()]"
    if lang == "c":
        return (
            f"long long {name}[10000];\nint n = 0, value;\n"
            f"while (n < 10000 && scanf(\"%d\", &value) == 1) {name}[n++] = value;"
        )
    if lang == "cpp":
        return f"vector<long long> {name};\nlong long value;\nwhile (cin >> value) {name}.push_back(value);"
    return (
        f"ArrayList<Long> {name} = new ArrayList<>();\n"
        f"while (sc.hasNextLong()) {name}.add(sc.nextLong());"
    )


def scalar(pid, fn, args, kind, py_def, c_def, cpp_def, java_def, reader):
    langs = ("python", "c", "cpp", "java")
    bodies = {"python": py_def, "c": c_def, "cpp": cpp_def, "java": java_def}
    mains = {}
    for lang in langs:
        mains[lang] = reader(lang) + "\n" + show(lang, f"{fn}({args})", kind)
    return pack(bodies["python"], mains["python"], bodies["c"], mains["c"], bodies["cpp"], mains["cpp"], bodies["java"], mains["java"])


def ints_problem(fn, names, kind, py, c, cpp, java, number="int"):
    args = ", ".join(names)
    return scalar(fn, fn, args, kind, py, c, cpp, java, lambda lang: read_ints(lang, names, number))


def line_problem(fn, kind, py, c, cpp, java, arg="text"):
    return scalar(fn, fn, arg, kind, py, c, cpp, java, lambda lang: read_line(lang, arg))


PROBLEMS = {}

PROBLEMS["OC-PY-01"] = pack(
    "def solve(a, b):\n    # Return the sum and the difference.\n    return 0, 0\n",
    read_ints("python", ["a", "b"]) + "\n" + show("python", "solve(a, b)", "pair_lines"),
    "void solve(long long a, long long b, long long *first, long long *second) {\n    *first = 0;\n    *second = 0;\n}\n",
    read_ints("c", ["a", "b"]) + "\n" + show("c", "solve(a, b, &first, &second)", "pair_lines"),
    "pair<long long, long long> solve(long long a, long long b) {\n    return {0, 0};\n}\n",
    read_ints("cpp", ["a", "b"]) + "\n" + show("cpp", "solve(a, b)", "pair_lines"),
    "    static long[] solve(long a, long b) {\n        return new long[] {0, 0};\n    }\n",
    read_ints("java", ["a", "b"]) + "\n" + show("java", "solve(a, b)", "pair_lines"),
)

PROBLEMS["OC-PY-02"] = ints_problem(
    "solve", ["seconds"], "text",
    "def solve(seconds):\n    return \"0:00:00\"\n",
    "const char *solve(long long seconds) {\n    return \"0:00:00\";\n}\n",
    "string solve(long long seconds) {\n    return \"0:00:00\";\n}\n",
    "    static String solve(long seconds) {\n        return \"0:00:00\";\n    }\n",
)
PROBLEMS["OC-JV-01"] = PROBLEMS["OC-PY-02"]

PROBLEMS["OC-PY-03"] = ints_problem(
    "distance", ["x1", "y1", "x2", "y2"], "float2",
    "def distance(x1, y1, x2, y2):\n    return 0.0\n",
    "double distance(double x1, double y1, double x2, double y2) {\n    return 0;\n}\n",
    "double distance(double x1, double y1, double x2, double y2) {\n    return 0;\n}\n",
    "    static double distance(double x1, double y1, double x2, double y2) {\n        return 0;\n    }\n",
    "float",
)
PROBLEMS["OC-PY-04"] = ints_problem(
    "ticket_price", ["age"], "int",
    "def ticket_price(age):\n    return 0\n",
    "long long ticket_price(long long age) {\n    return 0;\n}\n",
    "long long ticket_price(long long age) {\n    return 0;\n}\n",
    "    static long ticket_price(long age) {\n        return 0;\n    }\n",
)
PROBLEMS["OC-PY-05"] = ints_problem(
    "is_leap_year", ["year"], "pybool",
    "def is_leap_year(year):\n    return False\n",
    "bool is_leap_year(long long year) {\n    return false;\n}\n",
    "bool is_leap_year(long long year) {\n    return false;\n}\n",
    "    static boolean is_leap_year(long year) {\n        return false;\n    }\n",
)
PROBLEMS["OC-C-03"] = ints_problem(
    "is_leap_year", ["year"], "cbool",
    "def is_leap_year(year):\n    return False\n",
    "bool is_leap_year(long long year) {\n    return false;\n}\n",
    "bool is_leap_year(long long year) {\n    return false;\n}\n",
    "    static boolean is_leap_year(long year) {\n        return false;\n    }\n",
)
PROBLEMS["OC-JV-03"] = ints_problem(
    "isLeapYear", ["year"], "javabool",
    "def isLeapYear(year):\n    return False\n",
    "bool isLeapYear(long long year) {\n    return false;\n}\n",
    "bool isLeapYear(long long year) {\n    return false;\n}\n",
    "    static boolean isLeapYear(long year) {\n        return false;\n    }\n",
)
PROBLEMS["OC-PY-06"] = ints_problem(
    "quadrant", ["x", "y"], "int",
    "def quadrant(x, y):\n    return 0\n",
    "long long quadrant(long long x, long long y) {\n    return 0;\n}\n",
    "long long quadrant(long long x, long long y) {\n    return 0;\n}\n",
    "    static long quadrant(long x, long y) {\n        return 0;\n    }\n",
)
PROBLEMS["OC-C-04"] = PROBLEMS["OC-PY-06"]
PROBLEMS["OC-PY-07"] = ints_problem(
    "solve", ["n"], "text",
    "def solve(n):\n    return \"\"\n",
    "const char *solve(long long n) {\n    return \"\";\n}\n",
    "string solve(long long n) {\n    return \"\";\n}\n",
    "    static String solve(long n) {\n        return \"\";\n    }\n",
)
PROBLEMS["OC-PY-08"] = ints_problem(
    "digit_sum", ["n"], "int",
    "def digit_sum(n):\n    return 0\n",
    "long long digit_sum(long long n) {\n    return 0;\n}\n",
    "long long digit_sum(long long n) {\n    return 0;\n}\n",
    "    static long digit_sum(long n) {\n        return 0;\n    }\n",
)
PROBLEMS["OC-PY-09"] = ints_problem(
    "collatz_steps", ["n"], "int",
    "def collatz_steps(n):\n    return 0\n",
    "long long collatz_steps(long long n) {\n    return 0;\n}\n",
    "long long collatz_steps(long long n) {\n    return 0;\n}\n",
    "    static long collatz_steps(long n) {\n        return 0;\n    }\n",
)
PROBLEMS["OC-CPP-04"] = PROBLEMS["OC-PY-09"]
PROBLEMS["OC-C-07"] = ints_problem(
    "factorial", ["n"], "int",
    "def factorial(n):\n    return 0\n",
    "long long factorial(long long n) {\n    return 0;\n}\n",
    "long long factorial(long long n) {\n    return 0;\n}\n",
    "    static long factorial(long n) {\n        return 0;\n    }\n",
)
PROBLEMS["OC-C-08"] = ints_problem(
    "is_prime", ["n"], "cbool",
    "def is_prime(n):\n    return False\n",
    "bool is_prime(long long n) {\n    return false;\n}\n",
    "bool is_prime(long long n) {\n    return false;\n}\n",
    "    static boolean is_prime(long n) {\n        return false;\n    }\n",
)
PROBLEMS["OC-JV-02"] = ints_problem(
    "maxOfThree", ["a", "b", "c"], "int",
    "def maxOfThree(a, b, c):\n    return 0\n",
    "long long maxOfThree(long long a, long long b, long long c) {\n    return 0;\n}\n",
    "long long maxOfThree(long long a, long long b, long long c) {\n    return 0;\n}\n",
    "    static long maxOfThree(long a, long b, long c) {\n        return 0;\n    }\n",
)
PROBLEMS["OC-JV-05"] = ints_problem(
    "printStaircase", ["n"], "void",
    "def printStaircase(n):\n    pass\n",
    "void printStaircase(long long n) {\n}\n",
    "void printStaircase(long long n) {\n}\n",
    "    static void printStaircase(long n) {\n    }\n",
)
PROBLEMS["OC-JV-06"] = ints_problem(
    "solve", ["celsius"], "float2",
    "def solve(celsius):\n    return 0.0\n",
    "double solve(double celsius) {\n    return 0;\n}\n",
    "double solve(double celsius) {\n    return 0;\n}\n",
    "    static double solve(double celsius) {\n        return 0;\n    }\n",
    "float",
)
PROBLEMS["OC-C-01"] = ints_problem(
    "solve", ["celsius"], "float1",
    "def solve(celsius):\n    return 0.0\n",
    "double solve(double celsius) {\n    return 0;\n}\n",
    "double solve(double celsius) {\n    return 0;\n}\n",
    "    static double solve(double celsius) {\n        return 0;\n    }\n",
    "float",
)
PROBLEMS["OC-C-02"] = ints_problem(
    "print_duration", ["seconds"], "void",
    "def print_duration(seconds):\n    pass\n",
    "void print_duration(long long seconds) {\n}\n",
    "void print_duration(long long seconds) {\n}\n",
    "    static void print_duration(long seconds) {\n    }\n",
)
PROBLEMS["OC-C-06"] = ints_problem(
    "floyd", ["rows"], "void",
    "def floyd(rows):\n    pass\n",
    "void floyd(long long rows) {\n}\n",
    "void floyd(long long rows) {\n}\n",
    "    static void floyd(long rows) {\n    }\n",
)
PROBLEMS["OC-CPP-01"] = pack(
    "def solve(width, height):\n    return 0.0, 0.0\n",
    read_ints("python", ["width", "height"], "float") + "\n" + show("python", "solve(width, height)", "pair_fixed2"),
    "void solve(double width, double height, double *area, double *peri) {\n    *area = 0;\n    *peri = 0;\n}\n",
    read_ints("c", ["width", "height"], "float") + "\n" + show("c", "solve(width, height, &area, &peri)", "pair_fixed2"),
    "pair<double, double> solve(double width, double height) {\n    return {0, 0};\n}\n",
    read_ints("cpp", ["width", "height"], "float") + "\n" + show("cpp", "solve(width, height)", "pair_fixed2"),
    "    static double[] solve(double width, double height) {\n        return new double[] {0, 0};\n    }\n",
    read_ints("java", ["width", "height"], "float") + "\n" + show("java", "solve(width, height)", "pair_fixed2"),
)
PROBLEMS["OC-CPP-02"] = ints_problem(
    "days_in_month", ["month", "year"], "int",
    "def days_in_month(month, year):\n    return 0\n",
    "long long days_in_month(long long month, long long year) {\n    return 0;\n}\n",
    "long long days_in_month(long long month, long long year) {\n    return 0;\n}\n",
    "    static long days_in_month(long month, long year) {\n        return 0;\n    }\n",
)
PROBLEMS["OC-CPP-03"] = ints_problem(
    "triangle_type", ["a", "b", "c"], "int",
    "def triangle_type(a, b, c):\n    return 0\n",
    "long long triangle_type(long long a, long long b, long long c) {\n    return 0;\n}\n",
    "long long triangle_type(long long a, long long b, long long c) {\n    return 0;\n}\n",
    "    static long triangle_type(long a, long b, long c) {\n        return 0;\n    }\n",
)
PROBLEMS["OC-CPP-06"] = pack(
    "def sort_three(a, b, c):\n    return a, b, c\n",
    read_ints("python", ["a", "b", "c"]) + "\na, b, c = sort_three(a, b, c)\nprint(a, b, c)",
    "void sort_three(long long *a, long long *b, long long *c) {\n}\n",
    read_ints("c", ["a", "b", "c"]) + "\nsort_three(&a, &b, &c);\nprintf(\"%lld %lld %lld\\n\", a, b, c);",
    "void sort_three(long long &a, long long &b, long long &c) {\n}\n",
    read_ints("cpp", ["a", "b", "c"]) + "\nsort_three(a, b, c);\ncout << a << \" \" << b << \" \" << c << \"\\n\";",
    "    static long[] sort_three(long a, long b, long c) {\n        return new long[] {a, b, c};\n    }\n",
    read_ints("java", ["a", "b", "c"]) + "\nlong[] ans = sort_three(a, b, c);\nSystem.out.println(ans[0] + \" \" + ans[1] + \" \" + ans[2]);",
)
PROBLEMS["OC-CPP-08"] = ints_problem(
    "hanoi", ["n", "start", "goal", "via"], "void",
    "def hanoi(n, start, goal, via):\n    pass\n",
    "void hanoi(long long n, long long start, long long goal, long long via) {\n}\n",
    "void hanoi(long long n, long long start, long long goal, long long via) {\n}\n",
    "    static void hanoi(long n, long start, long goal, long via) {\n    }\n",
)
PROBLEMS["OC-JV-15"] = pack(
    "def hanoi(n, source, target, spare):\n    pass\n",
    'rows = sys.stdin.read().splitlines()\nn = int(rows[0])\nsource = rows[1]\ntarget = rows[2]\nspare = rows[3]\nhanoi(n, source, target, spare)',
    "void hanoi(long long n, char source, char target, char spare) {\n}\n",
    "long long n;\nchar source, target, spare;\nif (scanf(\"%lld %c %c %c\", &n, &source, &target, &spare) == 4) hanoi(n, source, target, spare);",
    "void hanoi(long long n, char source, char target, char spare) {\n}\n",
    "long long n;\nchar source, target, spare;\nif (cin >> n >> source >> target >> spare) hanoi(n, source, target, spare);",
    "    static void hanoi(long n, char source, char target, char spare) {\n    }\n",
    "long n = sc.nextLong();\nchar source = sc.next().charAt(0);\nchar target = sc.next().charAt(0);\nchar spare = sc.next().charAt(0);\nhanoi(n, source, target, spare);",
)
PROBLEMS["OC-PY-11"] = line_problem(
    "count_vowels", "int",
    "def count_vowels(text):\n    return 0\n",
    "long long count_vowels(const char *text) {\n    return 0;\n}\n",
    "long long count_vowels(const string &text) {\n    return 0;\n}\n",
    "    static long count_vowels(String text) {\n        return 0;\n    }\n",
)
PROBLEMS["OC-PY-12"] = line_problem(
    "is_palindrome", "pybool",
    "def is_palindrome(text):\n    return False\n",
    "bool is_palindrome(const char *text) {\n    return false;\n}\n",
    "bool is_palindrome(const string &text) {\n    return false;\n}\n",
    "    static boolean is_palindrome(String text) {\n        return false;\n    }\n",
)
PROBLEMS["OC-JV-09"] = line_problem(
    "isPalindrome", "javabool",
    "def isPalindrome(text):\n    return False\n",
    "bool isPalindrome(const char *text) {\n    return false;\n}\n",
    "bool isPalindrome(const string &text) {\n    return false;\n}\n",
    "    static boolean isPalindrome(String text) {\n        return false;\n    }\n",
)
PROBLEMS["OC-C-11"] = line_problem(
    "is_palindrome", "cbool",
    "def is_palindrome(text):\n    return False\n",
    "bool is_palindrome(const char *text) {\n    return false;\n}\n",
    "bool is_palindrome(const string &text) {\n    return false;\n}\n",
    "    static boolean is_palindrome(String text) {\n        return false;\n    }\n",
)
PROBLEMS["OC-JV-08"] = line_problem(
    "initials", "text",
    "def initials(name):\n    return \"\"\n",
    "const char *initials(const char *name) {\n    return \"\";\n}\n",
    "string initials(const string &name) {\n    return \"\";\n}\n",
    "    static String initials(String name) {\n        return \"\";\n    }\n",
)
PROBLEMS["OC-JV-12"] = line_problem(
    "mostFrequentWord", "text",
    "def mostFrequentWord(text):\n    return \"\"\n",
    "const char *mostFrequentWord(const char *text) {\n    return \"\";\n}\n",
    "string mostFrequentWord(const string &text) {\n    return \"\";\n}\n",
    "    static String mostFrequentWord(String text) {\n        return \"\";\n    }\n",
)
PROBLEMS["OC-CPP-09"] = line_problem(
    "solve", "text",
    "def solve(text):\n    return \"\"\n",
    "const char *solve(const char *text) {\n    return \"\";\n}\n",
    "string solve(const string &text) {\n    return \"\";\n}\n",
    "    static String solve(String text) {\n        return \"\";\n    }\n",
)
PROBLEMS["OC-CPP-10"] = line_problem(
    "compress", "text",
    "def compress(text):\n    return \"\"\n",
    "const char *compress(const char *text) {\n    return \"\";\n}\n",
    "string compress(const string &text) {\n    return \"\";\n}\n",
    "    static String compress(String text) {\n        return \"\";\n    }\n",
)
PROBLEMS["OC-PY-13"] = pack(
    "def caesar(text, shift):\n    return \"\"\n",
    read_line_int("python", "text", "shift") + "\n" + show("python", "caesar(text, shift)", "text"),
    "void caesar(char *text, int shift) {\n}\n",
    read_line_int("c", "text", "shift") + "\ncaesar(text, shift);\nprintf(\"%s\\n\", text);",
    "string caesar(string text, int shift) {\n    return \"\";\n}\n",
    read_line_int("cpp", "text", "shift") + "\n" + show("cpp", "caesar(text, shift)", "text"),
    "    static String caesar(String text, int shift) {\n        return \"\";\n    }\n",
    read_line_int("java", "text", "shift") + "\n" + show("java", "caesar(text, shift)", "text"),
)
PROBLEMS["OC-C-12"] = PROBLEMS["OC-PY-13"]

PROBLEMS["OC-PY-17"] = pack(
    "def count_words(text):\n    return {}\n",
    read_line("python", "text") + "\nprint(sorted(count_words(text).items()))",
    "/* Fill words[i] and counts[i]. Return how many distinct words you stored. */\nint count_words(const char *text, char words[][64], long long *counts, int limit) {\n    return 0;\n}\n",
    read_line("c", "text") + "\nchar words[256][64];\nlong long counts[256];\nint n = count_words(text, words, counts, 256);\nprintf(\"[\");\nfor (int i = 0; i < n; i++) printf(\"%s('%s', %lld)\", i ? \", \" : \"\", words[i], counts[i]);\nprintf(\"]\\n\");",
    "map<string, long long> count_words(const string &text) {\n    return {};\n}\n",
    read_line("cpp", "text") + "\nauto counts = count_words(text);\ncout << \"[\";\nbool first = true;\nfor (const auto &item : counts) {\n    if (!first) cout << \", \";\n    first = false;\n    cout << \"('\" << item.first << \"', \" << item.second << \")\";\n}\ncout << \"]\\n\";",
    "    static Map<String, Long> count_words(String text) {\n        return new TreeMap<>();\n    }\n",
    read_line("java", "text") + "\nMap<String, Long> counts = count_words(text);\nStringBuilder out = new StringBuilder(\"[\");\nboolean first = true;\nfor (Map.Entry<String, Long> item : counts.entrySet()) {\n    if (!first) out.append(\", \");\n    first = false;\n    out.append(\"('\").append(item.getKey()).append(\"', \").append(item.getValue()).append(\")\");\n}\nout.append(\"]\");\nSystem.out.println(out);",
)
PROBLEMS["OC-CPP-13"] = pack(
    "def word_count(text):\n    return {}\n",
    read_line("python", "text") + "\nfor word, count in sorted(word_count(text).items()):\n    print(word, count)",
    "int word_count(const char *text, char words[][64], long long *counts, int limit) {\n    return 0;\n}\n",
    read_line("c", "text") + "\nchar words[256][64];\nlong long counts[256];\nint n = word_count(text, words, counts, 256);\nfor (int i = 0; i < n; i++) printf(\"%s %lld\\n\", words[i], counts[i]);",
    "map<string, long long> word_count(const string &text) {\n    return {};\n}\n",
    read_line("cpp", "text") + "\nfor (const auto &item : word_count(text)) cout << item.first << \" \" << item.second << \"\\n\";",
    "    static Map<String, Long> word_count(String text) {\n        return new TreeMap<>();\n    }\n",
    read_line("java", "text") + "\nfor (Map.Entry<String, Long> item : word_count(text).entrySet()) System.out.println(item.getKey() + \" \" + item.getValue());",
)

def list_return(fn, py, c, cpp, java, style):
    py_main = read_all_ints("python") + f"\nprint({fn}(nums))"
    if style == "space":
        py_main = read_all_ints("python") + f"\nprint(*{fn}(nums))"
        c_print = f"for (int i = 0; i < n; i++) printf(\"%lld%c\", out[i], i + 1 == n ? '\\n' : ' ');"
        cpp_print = f"auto out = {fn}(nums);\nfor (size_t i = 0; i < out.size(); i++) cout << (i ? \" \" : \"\") << out[i];\ncout << \"\\n\";"
        java_print = f"long[] out = {fn}(nums.stream().mapToLong(Long::longValue).toArray());\nStringBuilder line = new StringBuilder();\nfor (int i = 0; i < out.length; i++) {{\n    if (i > 0) line.append(' ');\n    line.append(out[i]);\n}}\nSystem.out.println(line);"
    else:
        c_print = "printf(\"[\");\nfor (int i = 0; i < n; i++) printf(\"%s%lld\", i ? \", \" : \"\", out[i]);\nprintf(\"]\\n\");"
        cpp_print = f"auto out = {fn}(nums);\ncout << \"[\";\nfor (size_t i = 0; i < out.size(); i++) cout << (i ? \", \" : \"\") << out[i];\ncout << \"]\\n\";"
        java_print = f"long[] out = {fn}(nums.stream().mapToLong(Long::longValue).toArray());\nStringBuilder line = new StringBuilder(\"[\");\nfor (int i = 0; i < out.length; i++) {{\n    if (i > 0) line.append(\", \");\n    line.append(out[i]);\n}}\nline.append(']');\nSystem.out.println(line);"
    c_main = read_all_ints("c") + f"\nlong long out[10000];\nint count = {fn}(nums, n, out, 10000);\nn = count;\n" + c_print
    return pack(py, py_main, c, c_main, cpp, read_all_ints("cpp") + "\n" + cpp_print, java, read_all_ints("java") + "\n" + java_print)

PROBLEMS["OC-PY-14"] = list_return(
    "running_total",
    "def running_total(numbers):\n    return []\n",
    "int running_total(const long long *numbers, int n, long long *out, int limit) {\n    return 0;\n}\n",
    "vector<long long> running_total(const vector<long long> &numbers) {\n    return {};\n}\n",
    "    static long[] running_total(long[] numbers) {\n        return new long[0];\n    }\n",
    "py",
)
PROBLEMS["OC-PY-15"] = pack(
    "def second_largest(numbers):\n    return 0\n",
    read_all_ints("python") + "\n" + show("python", "second_largest(nums)", "int"),
    "long long second_largest(const long long *numbers, int n) {\n    return 0;\n}\n",
    read_all_ints("c") + "\n" + show("c", "second_largest(nums, n)", "int"),
    "long long second_largest(const vector<long long> &numbers) {\n    return 0;\n}\n",
    read_all_ints("cpp") + "\n" + show("cpp", "second_largest(nums)", "int"),
    "    static long second_largest(long[] numbers) {\n        return 0;\n    }\n",
    read_all_ints("java") + "\n" + show("java", "second_largest(nums.stream().mapToLong(Long::longValue).toArray())", "int"),
)
PROBLEMS["OC-PY-19"] = pack(
    "def nested_sum(items):\n    return 0\n",
    read_all_ints("python") + "\n" + show("python", "nested_sum(nums)", "int"),
    "long long nested_sum(const long long *items, int n) {\n    return 0;\n}\n",
    read_all_ints("c") + "\n" + show("c", "nested_sum(nums, n)", "int"),
    "long long nested_sum(const vector<long long> &items) {\n    return 0;\n}\n",
    read_all_ints("cpp") + "\n" + show("cpp", "nested_sum(nums)", "int"),
    "    static long nested_sum(long[] items) {\n        return 0;\n    }\n",
    read_all_ints("java") + "\n" + show("java", "nested_sum(nums.stream().mapToLong(Long::longValue).toArray())", "int"),
)
PROBLEMS["OC-PY-20"] = pack(
    "def binary_search(items, target):\n    return -1\n",
    read_all_ints("python") + "\nitems, target = nums[:-1], nums[-1]\n" + show("python", "binary_search(items, target)", "int"),
    "long long binary_search(const long long *items, int n, long long target) {\n    return -1;\n}\n",
    read_all_ints("c") + "\nlong long target = n ? nums[n - 1] : 0;\nif (n) n--;\n" + show("c", "binary_search(nums, n, target)", "int"),
    "long long binary_search(const vector<long long> &items, long long target) {\n    return -1;\n}\n",
    read_all_ints("cpp") + "\nlong long target = nums.empty() ? 0 : nums.back();\nif (!nums.empty()) nums.pop_back();\n" + show("cpp", "binary_search(nums, target)", "int"),
    "    static long binary_search(long[] items, long target) {\n        return -1;\n    }\n",
    read_all_ints("java") + "\nlong target = nums.isEmpty() ? 0 : nums.remove(nums.size() - 1);\n" + show("java", "binary_search(nums.stream().mapToLong(Long::longValue).toArray(), target)", "int"),
)
PROBLEMS["OC-JV-10"] = pack(
    "def indexOfMax(values):\n    return 0\n",
    read_all_ints("python") + "\n" + show("python", "indexOfMax(nums)", "int"),
    "long long indexOfMax(const long long *values, int n) {\n    return 0;\n}\n",
    read_all_ints("c") + "\n" + show("c", "indexOfMax(nums, n)", "int"),
    "long long indexOfMax(const vector<long long> &values) {\n    return 0;\n}\n",
    read_all_ints("cpp") + "\n" + show("cpp", "indexOfMax(nums)", "int"),
    "    static long indexOfMax(long[] values) {\n        return 0;\n    }\n",
    read_all_ints("java") + "\n" + show("java", "indexOfMax(nums.stream().mapToLong(Long::longValue).toArray())", "int"),
)
PROBLEMS["OC-CPP-11"] = pack(
    "def average(values):\n    return 0.0\n",
    read_all_ints("python") + "\n" + show("python", "average(nums)", "plain"),
    "double average(const long long *values, int n) {\n    return 0;\n}\n",
    read_all_ints("c") + "\n" + show("c", "average(nums, n)", "plain"),
    "double average(const vector<long long> &values) {\n    return 0;\n}\n",
    read_all_ints("cpp") + "\n" + show("cpp", "average(nums)", "plain"),
    "    static double average(long[] values) {\n        return 0;\n    }\n",
    read_all_ints("java") + "\n" + show("java", "average(nums.stream().mapToLong(Long::longValue).toArray())", "plain"),
)
PROBLEMS["OC-CPP-12"] = list_return(
    "remove_duplicates",
    "def remove_duplicates(values):\n    return []\n",
    "int remove_duplicates(const long long *values, int n, long long *out, int limit) {\n    return 0;\n}\n",
    "vector<long long> remove_duplicates(const vector<long long> &values) {\n    return {};\n}\n",
    "    static long[] remove_duplicates(long[] values) {\n        return new long[0];\n    }\n",
    "space",
)
PROBLEMS["OC-JV-11"] = list_return(
    "above_average",
    "def above_average(values):\n    return []\n",
    "int above_average(const long long *values, int n, long long *out, int limit) {\n    return 0;\n}\n",
    "vector<long long> above_average(const vector<long long> &values) {\n    return {};\n}\n",
    "    static long[] above_average(long[] values) {\n        return new long[0];\n    }\n",
    "space",
)
PROBLEMS["OC-C-05"] = pack(
    "def solve(values):\n    return 0, 0\n",
    read_all_ints("python") + "\n" + show("python", "solve(nums)", "space2"),
    "void solve(const long long *values, int n, long long *even, long long *odd) {\n    *even = 0;\n    *odd = 0;\n}\n",
    read_all_ints("c") + "\n" + show("c", "solve(nums, n, &first, &second)", "space2"),
    "pair<long long, long long> solve(const vector<long long> &values) {\n    return {0, 0};\n}\n",
    read_all_ints("cpp") + "\n" + show("cpp", "solve(nums)", "space2"),
    "    static long[] solve(long[] values) {\n        return new long[] {0, 0};\n    }\n",
    read_all_ints("java") + "\n" + show("java", "solve(nums.stream().mapToLong(Long::longValue).toArray())", "space2"),
)
PROBLEMS["OC-CPP-05"] = pack(
    "def solve(values):\n    return 0, 0\n",
    read_all_ints("python") + "\n" + show("python", "solve(nums)", "space2"),
    "void solve(const long long *values, int n, long long *largest, long long *smallest) {\n    *largest = 0;\n    *smallest = 0;\n}\n",
    read_all_ints("c") + "\n" + show("c", "solve(nums, n, &first, &second)", "space2"),
    "pair<long long, long long> solve(const vector<long long> &values) {\n    return {0, 0};\n}\n",
    read_all_ints("cpp") + "\n" + show("cpp", "solve(nums)", "space2"),
    "    static long[] solve(long[] values) {\n        return new long[] {0, 0};\n    }\n",
    read_all_ints("java") + "\n" + show("java", "solve(nums.stream().mapToLong(Long::longValue).toArray())", "space2"),
)
PROBLEMS["OC-JV-04"] = pack(
    "def solve(values):\n    return 0\n",
    'rows = sys.stdin.read().split()\nn = int(rows[0])\nvalues = [int(part) for part in rows[1:1 + n]]\n' + show("python", "solve(values)", "int"),
    "long long solve(const long long *values, int n) {\n    return 0;\n}\n",
    "int n = 0;\nscanf(\"%d\", &n);\nlong long values[10000];\nfor (int i = 0; i < n && i < 10000; i++) scanf(\"%lld\", &values[i]);\n" + show("c", "solve(values, n)", "int"),
    "long long solve(const vector<long long> &values) {\n    return 0;\n}\n",
    "int n = 0;\ncin >> n;\nvector<long long> values(n);\nfor (int i = 0; i < n; i++) cin >> values[i];\n" + show("cpp", "solve(values)", "int"),
    "    static long solve(long[] values) {\n        return 0;\n    }\n",
    "int n = sc.nextInt();\nlong[] values = new long[n];\nfor (int i = 0; i < n; i++) values[i] = sc.nextLong();\n" + show("java", "solve(values)", "int"),
)
PROBLEMS["OC-C-10"] = PROBLEMS["OC-JV-04"]
PROBLEMS["OC-JV-07"] = pack(
    "def gcd(a, b):\n    return 0\n\ndef lcm(a, b):\n    return 0\n",
    read_ints("python", ["a", "b"]) + "\nprint(gcd(a, b), lcm(a, b))",
    "long long gcd(long long a, long long b) {\n    return 0;\n}\n\nlong long lcm(long long a, long long b) {\n    return 0;\n}\n",
    "long long a, b, extra1, extra2;\nif (scanf(\"%lld %lld %lld %lld\", &a, &b, &extra1, &extra2) < 2) return 0;\nprintf(\"%lld %lld\\n\", gcd(a, b), lcm(a, b));",
    "long long gcd(long long a, long long b) {\n    return 0;\n}\n\nlong long lcm(long long a, long long b) {\n    return 0;\n}\n",
    "long long a, b;\ncin >> a >> b;\ncout << gcd(a, b) << \" \" << lcm(a, b) << \"\\n\";",
    "    static long gcd(long a, long b) {\n        return 0;\n    }\n\n    static long lcm(long a, long b) {\n        return 0;\n    }\n",
    "long a = sc.nextLong();\nlong b = sc.nextLong();\nSystem.out.println(gcd(a, b) + \" \" + lcm(a, b));",
)
PROBLEMS["OC-PY-10"] = pack(
    "def is_prime(n):\n    return False\n\ndef count_primes(a, b):\n    return 0\n\ndef solve(a, b):\n    # \"7 10\" prints is_prime(a) and is_prime(b).\n    # The other samples print count_primes(a, b).\n    pass\n",
    read_ints("python", ["a", "b"]) + "\nsolve(a, b)",
    "bool is_prime(long long n) {\n    return false;\n}\n\nlong long count_primes(long long a, long long b) {\n    return 0;\n}\n\nvoid solve(long long a, long long b) {\n}\n",
    read_ints("c", ["a", "b"]) + "\nsolve(a, b);",
    "bool is_prime(long long n) {\n    return false;\n}\n\nlong long count_primes(long long a, long long b) {\n    return 0;\n}\n\nvoid solve(long long a, long long b) {\n}\n",
    read_ints("cpp", ["a", "b"]) + "\nsolve(a, b);",
    "    static boolean is_prime(long n) {\n        return false;\n    }\n\n    static long count_primes(long a, long b) {\n        return 0;\n    }\n\n    static void solve(long a, long b) {\n    }\n",
    read_ints("java", ["a", "b"]) + "\nsolve(a, b);",
)
PROBLEMS["OC-PY-16"] = pack(
    "def transpose(matrix):\n    return []\n",
    "nums = [int(part) for part in sys.stdin.read().split()]\nrows = 2 if nums and len(nums) % 2 == 0 else 1\ncols = len(nums) // rows if rows else 0\nmatrix = [nums[i * cols:(i + 1) * cols] for i in range(rows)]\nprint(transpose(matrix))",
    "int transpose(const long long *matrix, int rows, int cols, long long *out) {\n    return 0;\n}\n",
    read_all_ints("c") + "\nint rows = (n && n % 2 == 0) ? 2 : 1;\nint cols = rows ? n / rows : 0;\nlong long out[10000];\ntranspose(nums, rows, cols, out);\nprintf(\"[\");\nfor (int r = 0; r < cols; r++) {\n    printf(\"%s[\", r ? \", \" : \"\");\n    for (int c = 0; c < rows; c++) printf(\"%s%lld\", c ? \", \" : \"\", out[r * rows + c]);\n    printf(\"]\");\n}\nprintf(\"]\\n\");",
    "vector<vector<long long>> transpose(const vector<vector<long long>> &matrix) {\n    return {};\n}\n",
    "vector<long long> nums;\nlong long value;\nwhile (cin >> value) nums.push_back(value);\nint rows = (!nums.empty() && nums.size() % 2 == 0) ? 2 : 1;\nint cols = rows ? (int)nums.size() / rows : 0;\nvector<vector<long long>> matrix(rows, vector<long long>(cols));\nfor (int i = 0; i < rows; i++) for (int j = 0; j < cols; j++) matrix[i][j] = nums[i * cols + j];\nauto out = transpose(matrix);\ncout << \"[\";\nfor (size_t r = 0; r < out.size(); r++) {\n    if (r) cout << \", \";\n    cout << \"[\";\n    for (size_t c = 0; c < out[r].size(); c++) cout << (c ? \", \" : \"\") << out[r][c];\n    cout << \"]\";\n}\ncout << \"]\\n\";",
    "    static long[][] transpose(long[][] matrix) {\n        return new long[0][0];\n    }\n",
    "ArrayList<Long> nums = new ArrayList<>();\nwhile (sc.hasNextLong()) nums.add(sc.nextLong());\nint rows = !nums.isEmpty() && nums.size() % 2 == 0 ? 2 : 1;\nint cols = rows == 0 ? 0 : nums.size() / rows;\nlong[][] matrix = new long[rows][cols];\nfor (int i = 0; i < rows; i++) for (int j = 0; j < cols; j++) matrix[i][j] = nums.get(i * cols + j);\nlong[][] out = transpose(matrix);\nStringBuilder line = new StringBuilder(\"[\");\nfor (int r = 0; r < out.length; r++) {\n    if (r > 0) line.append(\", \");\n    line.append('[');\n    for (int c = 0; c < out[r].length; c++) {\n        if (c > 0) line.append(\", \");\n        line.append(out[r][c]);\n    }\n    line.append(']');\n}\nline.append(']');\nSystem.out.println(line);",
)
PROBLEMS["OC-PY-18"] = pack(
    "def winner(names):\n    return \"\"\n",
    "rows = [line.strip() for line in sys.stdin.read().splitlines() if line.strip()]\nn = int(rows[0])\n" + show("python", "winner(rows[1:1 + n])", "text"),
    "const char *winner(char names[][128], int n) {\n    return \"\";\n}\n",
    "int n = 0;\nscanf(\"%d\", &n);\nchar names[1000][128];\nfor (int i = 0; i < n; i++) scanf(\"%127s\", names[i]);\n" + show("c", "winner(names, n)", "text"),
    "string winner(const vector<string> &names) {\n    return \"\";\n}\n",
    "int n = 0;\ncin >> n;\nvector<string> names(n);\nfor (int i = 0; i < n; i++) cin >> names[i];\n" + show("cpp", "winner(names)", "text"),
    "    static String winner(String[] names) {\n        return \"\";\n    }\n",
    "int n = Integer.parseInt(sc.nextLine().trim());\nString[] names = new String[n];\nfor (int i = 0; i < n; i++) names[i] = sc.nextLine().trim();\n" + show("java", "winner(names)", "text"),
)
PROBLEMS["OC-C-09"] = pack(
    "def reverse_array(values):\n    values.reverse()\n",
    read_all_ints("python") + "\nif nums and nums[-1] == len(nums) - 1:\n    nums = nums[:-1]\nreverse_array(nums)\nprint(*nums)",
    "void reverse_array(long long *values, int n) {\n}\n",
    read_all_ints("c") + "\nif (n >= 2 && nums[n - 1] == n - 1) n--;\nreverse_array(nums, n);\nfor (int i = 0; i < n; i++) printf(\"%lld%c\", nums[i], i + 1 == n ? '\\n' : ' ');",
    "void reverse_array(vector<long long> &values) {\n}\n",
    read_all_ints("cpp") + "\nif (nums.size() >= 2 && nums.back() == (long long)nums.size() - 1) nums.pop_back();\nreverse_array(nums);\nfor (size_t i = 0; i < nums.size(); i++) cout << (i ? \" \" : \"\") << nums[i];\ncout << \"\\n\";",
    "    static void reverse_array(long[] values) {\n    }\n",
    read_all_ints("java") + "\nif (nums.size() >= 2 && nums.get(nums.size() - 1) == nums.size() - 1) nums.remove(nums.size() - 1);\nlong[] values = nums.stream().mapToLong(Long::longValue).toArray();\nreverse_array(values);\nStringBuilder line = new StringBuilder();\nfor (int i = 0; i < values.length; i++) {\n    if (i > 0) line.append(' ');\n    line.append(values[i]);\n}\nSystem.out.println(line);",
)
PROBLEMS["OC-C-13"] = pack(
    "def min_max(values):\n    return 0, 0\n",
    read_all_ints("python") + "\nn, values = nums[0], nums[1:1 + nums[0]]\n" + show("python", "min_max(values)", "space2"),
    "void min_max(const long long *values, int n, long long *smallest, long long *largest) {\n    *smallest = 0;\n    *largest = 0;\n}\n",
    "int n = 0;\nscanf(\"%d\", &n);\nlong long values[10000];\nfor (int i = 0; i < n && i < 10000; i++) scanf(\"%lld\", &values[i]);\n" + show("c", "min_max(values, n, &first, &second)", "space2"),
    "pair<long long, long long> min_max(const vector<long long> &values) {\n    return {0, 0};\n}\n",
    "int n = 0;\ncin >> n;\nvector<long long> values(n);\nfor (int i = 0; i < n; i++) cin >> values[i];\n" + show("cpp", "min_max(values)", "space2"),
    "    static long[] min_max(long[] values) {\n        return new long[] {0, 0};\n    }\n",
    "int n = sc.nextInt();\nlong[] values = new long[n];\nfor (int i = 0; i < n; i++) values[i] = sc.nextLong();\n" + show("java", "min_max(values)", "space2"),
)
PROBLEMS["OC-C-14"] = pack(
    "def repeat(text, times):\n    return \"\"\n",
    read_line_int("python", "text", "times") + "\n" + show("python", "repeat(text, times)", "text"),
    "char *repeat(const char *text, int times) {\n    return \"\";\n}\n",
    read_line_int("c", "text", "times") + "\n" + show("c", "repeat(text, times)", "text"),
    "string repeat(const string &text, int times) {\n    return \"\";\n}\n",
    read_line_int("cpp", "text", "times") + "\n" + show("cpp", "repeat(text, times)", "text"),
    "    static String repeat(String text, int times) {\n        return \"\";\n    }\n",
    read_line_int("java", "text", "times") + "\n" + show("java", "repeat(text, times)", "text"),
)
PROBLEMS["OC-C-15"] = pack(
    "class Fraction:\n    def __init__(self, num, den):\n        self.num = num\n        self.den = den\n\ndef add_fractions(a, b):\n    return Fraction(0, 1)\n",
    read_ints("python", ["a", "b", "c", "d"]) + "\nresult = add_fractions(Fraction(a, b), Fraction(c, d))\nprint(f\"{result.num}/{result.den}\")",
    "struct Fraction {\n    long long num;\n    long long den;\n};\n\nstruct Fraction add_fractions(struct Fraction a, struct Fraction b) {\n    struct Fraction result = {0, 1};\n    return result;\n}\n",
    read_ints("c", ["a", "b", "c", "d"]) + "\nstruct Fraction left = {a, b};\nstruct Fraction right = {c, d};\nstruct Fraction result = add_fractions(left, right);\nprintf(\"%lld/%lld\\n\", result.num, result.den);",
    "struct Fraction {\n    long long num;\n    long long den;\n};\n\nFraction add_fractions(Fraction a, Fraction b) {\n    return {0, 1};\n}\n",
    read_ints("cpp", ["a", "b", "c", "d"]) + "\nFraction result = add_fractions(Fraction{a, b}, Fraction{c, d});\ncout << result.num << \"/\" << result.den << \"\\n\";",
    "    static final class Fraction {\n        long num;\n        long den;\n        Fraction(long num, long den) {\n            this.num = num;\n            this.den = den;\n        }\n    }\n\n    static Fraction add_fractions(Fraction a, Fraction b) {\n        return new Fraction(0, 1);\n    }\n",
    read_ints("java", ["a", "b", "c", "d"]) + "\nFraction result = add_fractions(new Fraction(a, b), new Fraction(c, d));\nSystem.out.println(result.num + \"/\" + result.den);",
)
PROBLEMS["OC-CPP-07"] = pack(
    "def area(radius, height=None):\n    return 0.0\n",
    "parts = [float(part) for part in sys.stdin.read().split()]\nif len(parts) >= 3:\n    " + show("python", "area(parts[1], parts[2])", "float2").replace("\n", "\n    ") + "\nelse:\n    " + show("python", "area(parts[1])", "float2"),
    "double area_circle(double radius) {\n    return 0;\n}\n\ndouble area_rectangle(double width, double height) {\n    return 0;\n}\n",
    "int count = 0;\ndouble values[4];\nwhile (count < 4 && scanf(\"%lf\", &values[count]) == 1) count++;\nif (count >= 3) printf(\"%.2f\\n\", area_rectangle(values[1], values[2]));\nelse if (count >= 2) printf(\"%.2f\\n\", area_circle(values[1]));",
    "double area(double radius) {\n    return 0;\n}\n\ndouble area(double width, double height) {\n    return 0;\n}\n",
    "vector<double> values;\ndouble value;\nwhile (cin >> value) values.push_back(value);\nif (values.size() >= 3) cout << fixed << setprecision(2) << area(values[1], values[2]) << \"\\n\";\nelse if (values.size() >= 2) cout << fixed << setprecision(2) << area(values[1]) << \"\\n\";",
    "    static double area(double radius) {\n        return 0;\n    }\n\n    static double area(double width, double height) {\n        return 0;\n    }\n",
    "ArrayList<Double> values = new ArrayList<>();\nwhile (sc.hasNextDouble()) values.add(sc.nextDouble());\nif (values.size() >= 3) System.out.printf(\"%.2f%n\", area(values.get(1), values.get(2)));\nelse if (values.size() >= 2) System.out.printf(\"%.2f%n\", area(values.get(1)));",
)

def drive(py, c, cpp, java):
    return pack(
        py,
        read_all_ints("python") + "\ndrive(nums)",
        c,
        read_all_ints("c") + "\ndrive(nums, n);",
        cpp,
        read_all_ints("cpp") + "\ndrive(nums);",
        java,
        read_all_ints("java") + "\ndrive(nums.stream().mapToLong(Long::longValue).toArray());",
    )

PROBLEMS["OC-JV-13"] = drive(
    "class Account:\n    def __init__(self, balance):\n        self.balance = balance\n\ndef drive(data):\n    pass\n",
    "typedef struct Account Account;\nstruct Account {\n    long long balance;\n};\n\nvoid drive(const long long *data, int n) {\n}\n",
    "class Account {\npublic:\n    explicit Account(long long balance) {}\n    void deposit(long long amount) {}\n    bool withdraw(long long amount) { return false; }\n    long long balance() const { return 0; }\n};\n\nvoid drive(const vector<long long> &data) {\n}\n",
    "    static class Account {\n        Account(long balance) {}\n        void deposit(long amount) {}\n        boolean withdraw(long amount) { return false; }\n        long balance() { return 0; }\n    }\n\n    static void drive(long[] data) {\n    }\n",
)
PROBLEMS["OC-CPP-14"] = PROBLEMS["OC-JV-13"]
PROBLEMS["OC-JV-14"] = drive(
    "class Fraction:\n    def __init__(self, num, den):\n        self.num = num\n        self.den = den\n\ndef drive(data):\n    pass\n",
    "typedef struct Fraction Fraction;\nstruct Fraction {\n    long long num;\n    long long den;\n};\n\nvoid drive(const long long *data, int n) {\n}\n",
    "struct Fraction {\n    long long num;\n    long long den;\n    Fraction(long long num, long long den) : num(num), den(den) {}\n};\n\nvoid drive(const vector<long long> &data) {\n}\n",
    "    static class Fraction {\n        long num;\n        long den;\n        Fraction(long num, long den) {\n            this.num = num;\n            this.den = den;\n        }\n    }\n\n    static void drive(long[] data) {\n    }\n",
)
PROBLEMS["OC-CPP-15"] = drive(
    "class Clock:\n    def __init__(self, hour, minute):\n        self.hour = hour\n        self.minute = minute\n\ndef drive(data):\n    pass\n",
    "typedef struct Clock Clock;\nstruct Clock {\n    int hour;\n    int minute;\n};\n\nvoid drive(const long long *data, int n) {\n}\n",
    "class Clock {\npublic:\n    Clock(int hour, int minute) {}\n    void addMinutes(int minutes) {}\n    string text() const { return \"\"; }\n};\n\nvoid drive(const vector<long long> &data) {\n}\n",
    "    static class Clock {\n        Clock(int hour, int minute) {}\n        void addMinutes(int minutes) {}\n        String text() { return \"\"; }\n    }\n\n    static void drive(long[] data) {\n    }\n",
)

NOTE = (
    "Imports and the code that reads stdin are already in the editor and cannot be changed. "
    "Write your function or functions in the editable area. You can add as many helper functions as you need. "
    "The checker runs the language you choose, compares stdout, and enforces the time and memory limits."
)
OLD = (
    "Write a complete program in C, C++, Python, or Java. Read the example input from stdin and print the result to stdout. "
    "The checker runs whichever language you choose, compares the output, and enforces the time and memory limits."
)


def main():
    catalog = json.loads((ROOT / "problems.json").read_text(encoding="utf-8"))
    ids = [item["id"] for item in catalog["problems"]]
    missing = [pid for pid in ids if pid not in PROBLEMS]
    extra = [pid for pid in PROBLEMS if pid not in ids]
    if missing or extra:
        raise SystemExit(f"missing {missing} extra {extra}")
    import ast
    for pid in ids:
        source = PROBLEMS[pid]["python"]["prefix"] + PROBLEMS[pid]["python"]["body"] + PROBLEMS[pid]["python"]["suffix"]
        ast.parse(source)
        for lang in ("python", "c", "cpp", "java"):
            part = PROBLEMS[pid][lang]
            if not part["body"].strip():
                raise SystemExit(f"empty body {pid} {lang}")
    for item in catalog["problems"]:
        item["statementHtml"] = item["statementHtml"].replace(OLD, NOTE)
        item["scaffold"] = PROBLEMS[item["id"]]
    (ROOT / "problems.json").write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    leftover = ROOT / "scaffolds.json"
    if leftover.exists():
        leftover.unlink()
    print("problems", len(PROBLEMS))


if __name__ == "__main__":
    main()
