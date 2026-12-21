"""Harnesses for UET function problems whose CodeRunner driver changes per test."""

from __future__ import annotations

import re


def _rewrite(tests, stdin_fn):
    rows = []
    for row in tests:
        item = dict(row)
        item["stdin"] = stdin_fn(row)
        rows.append(item)
    return rows


def _nums(text):
    return re.findall(r"-?\d+(?:\.\d+)?", text or "")


def adapt_base(tests):
    def stdin_fn(row):
        found = re.search(r"decimal_to_binary\((\d+)\)", row["testcode"])
        if not found:
            raise ValueError("base test")
        return found.group(1)
    body = "string decimal_to_binary(long long number) {\n    return \"\";\n}\n"
    suffix = """
int main() {
    long long number;
    cin >> number;
    cout << decimal_to_binary(number);
    return 0;
}
"""
    return _rewrite(tests, stdin_fn), body, suffix, "Một số nguyên. In dạng nhị phân."


def adapt_add(tests):
    def stdin_fn(row):
        if row["stdin"].strip():
            return row["stdin"].strip()
        nums = _nums(row["testcode"])
        return nums[0] + " " + nums[1]
    body = "void addFunction(int a, int b) {\n    \n}\n"
    suffix = """
int main() {
    int a, b;
    cin >> a >> b;
    addFunction(a, b);
    return 0;
}
"""
    return _rewrite(tests, stdin_fn), body, suffix, "Một dòng gồm hai số nguyên a và b."


def adapt_exception(tests):
    # Both drivers read the same stdin format. Keep the original tests.
    body = "double evaluateFractionString(string line) {\n    return 0;\n}\n"
    suffix = """
int main() {
    int n;
    cin >> n;
    cin.ignore();
    for (int i = 0; i < n; i++) {
        string line;
        getline(cin, line);
        try {
            double val = evaluateFractionString(line);
            cout << fixed << setprecision(2) << val << endl;
        } catch (const char* str) {
            cout << "Caught " << str << endl;
        }
    }
    return 0;
}
"""
    return tests, body, suffix, ""


def adapt_list_ops(tests):
    def stdin_fn(row):
        code = row["testcode"].strip()
        if code == "print(head);":
            op = "0"
        elif code.startswith("head = insertHead"):
            op = "1 " + _nums(code)[0]
        elif code.startswith("head = insertTail"):
            op = "2 " + _nums(code)[0]
        elif code.startswith("head = deleteNode"):
            op = "3 " + _nums(code)[0]
        elif code.startswith("cout << getValue"):
            op = "4 " + _nums(code)[0]
        else:
            raise ValueError("list op " + code)
        return row["stdin"].rstrip() + "\n" + op
    body = """void print(Node* head) {
    
}

Node* insertHead(Node* head, int value) {
    return head;
}

Node* insertTail(Node* head, int value) {
    return head;
}

Node* deleteNode(Node* head, int pos) {
    return head;
}

int getValue(Node* head, int pos) {
    return 0;
}
"""
    suffix = """
int main() {
    int n, x;
    cin >> n;
    vector<int> values;
    while (n--) {
        cin >> x;
        values.push_back(x);
    }
    Node* head = createLinkedList(values);
    int op;
    cin >> op;
    if (op == 0) print(head);
    else if (op == 1) { int v; cin >> v; head = insertHead(head, v); print(head); }
    else if (op == 2) { int v; cin >> v; head = insertTail(head, v); print(head); }
    else if (op == 3) { int v; cin >> v; head = deleteNode(head, v); print(head); }
    else { int v; cin >> v; cout << getValue(head, v); }
    return 0;
}
"""
    return _rewrite(tests, stdin_fn), body, suffix, (
        "Giữ nguyên dữ liệu danh sách. Dòng cuối là thao tác: 0 in, 1 x chèn đầu, "
        "2 x chèn cuối, 3 x xóa vị trí, 4 x lấy giá trị."
    )


def adapt_compare_lists(tests):
    codes = [
        "cout << compareLists(headA, headB);",
        "cout << compareLists(headA, headB);\ncout << compareLists(headB, headA);\ncout << compareLists(headA, headA);\ncout << compareLists(headB, headB);",
        "cout << compareLists(headA, headB);\ncout << compareLists(headB, headA);",
    ]
    def stdin_fn(row):
        code = row["testcode"].strip()
        if code not in codes:
            raise ValueError("compare lists")
        return row["stdin"].rstrip() + "\n" + str(codes.index(code))
    body = "bool compareLists(Node* headA, Node* headB) {\n    return false;\n}\n"
    suffix = """
int main() {
    int n, m, x, mode;
    cin >> n >> m;
    vector<int> a, b;
    while (n--) { cin >> x; a.push_back(x); }
    while (m--) { cin >> x; b.push_back(x); }
    Node* headA = createLinkedList(a);
    Node* headB = createLinkedList(b);
    cin >> mode;
    if (mode == 0) cout << compareLists(headA, headB);
    else if (mode == 2) {
        cout << compareLists(headA, headB);
        cout << compareLists(headB, headA);
    } else {
        cout << compareLists(headA, headB);
        cout << compareLists(headB, headA);
        cout << compareLists(headA, headA);
        cout << compareLists(headB, headB);
    }
    return 0;
}
"""
    return _rewrite(tests, stdin_fn), body, suffix, (
        "Sau hai danh sách là chế độ so sánh 0, 1 hoặc 2."
    )


def adapt_convert(tests):
    def stdin_fn(row):
        code = row["testcode"]
        if "vectorToLinkedList" in code:
            mode = "1"
        elif "v.size()" in code:
            mode = "2"
        else:
            mode = "0"
        return row["stdin"].rstrip() + "\n" + mode
    body = """vector<int> linkedListToVector(Node* head) {
    return {};
}

Node* vectorToLinkedList(vector<int> values) {
    return nullptr;
}
"""
    suffix = """
int main() {
    int n, x, mode;
    cin >> n;
    vector<int> values;
    while (n--) { cin >> x; values.push_back(x); }
    Node* head = createLinkedList(values);
    cin >> mode;
    if (mode == 1) {
        Node* ll = vectorToLinkedList(values);
        print(ll);
    } else {
        vector<int> v = linkedListToVector(head);
        if (mode == 2) cout << v.size() << endl;
        print(v);
    }
    return 0;
}
"""
    return _rewrite(tests, stdin_fn), body, suffix, "Dòng cuối là chế độ 0, 1 hoặc 2."


def adapt_filter(tests):
    def stdin_fn(row):
        code = row["testcode"].strip()
        nums = _nums(code)
        if code.count("extractNodes") == 2:
            return row["stdin"].rstrip() + "\n2 " + nums[0] + " " + nums[1]
        return row["stdin"].rstrip() + "\n1 " + nums[0]
    body = "Node* extractNodes(Node* head, int threshold) {\n    return head;\n}\n"
    suffix = """
int main() {
    int n, x, mode;
    cin >> n;
    vector<int> values;
    while (n--) { cin >> x; values.push_back(x); }
    Node* head = createLinkedList(values);
    cin >> mode;
    if (mode == 1) {
        int t; cin >> t;
        print(extractNodes(head, t));
    } else {
        int a, b; cin >> a >> b;
        Node* headA = extractNodes(head, a);
        Node* headB = extractNodes(headA, b);
        print(head); cout << endl;
        print(headA); cout << endl;
        print(headB); cout << endl;
    }
    return 0;
}
"""
    return _rewrite(tests, stdin_fn), body, suffix, "Dòng cuối là chế độ lọc và ngưỡng."


def adapt_concat(tests):
    def stdin_fn(row):
        groups = re.findall(r"int \w+\[\] = \{([^}]*)\};", row["testcode"])
        lines = [str(len(groups))]
        for group in groups:
            vals = [v.strip() for v in group.split(",") if v.strip()]
            lines.append(str(len(vals)))
            lines.append(" ".join(vals))
        if "print(headC)" in row["testcode"]:
            lines.append("1")
        else:
            lines.append("0")
        return "\n".join(lines)
    body = "Node* concat(vector<Node*> heads) {\n    return nullptr;\n}\n"
    suffix = """
int main() {
    int lists, extra;
    cin >> lists;
    vector<Node*> heads;
    Node* last = nullptr;
    for (int i = 0; i < lists; i++) {
        int n, x;
        cin >> n;
        vector<int> values;
        while (n--) { cin >> x; values.push_back(x); }
        last = createLinkedList(values);
        heads.push_back(last);
    }
    cin >> extra;
    Node* combined = concat(heads);
    print(combined);
    if (extra) {
        cout << endl;
        print(last);
    }
    return 0;
}
"""
    return _rewrite(tests, stdin_fn), body, suffix, (
        "Dòng đầu là số danh sách. Mỗi danh sách gồm số phần tử và các giá trị. "
        "Dòng cuối 1 nếu cần in thêm danh sách cuối."
    )


def adapt_sorted_list(tests):
    def stdin_fn(row):
        code = row["testcode"].strip()
        if code.startswith("head = deleteDuplicates"):
            op = "0"
        elif code.startswith("head = insert"):
            op = "1 " + _nums(code)[0]
        else:
            raise ValueError("sorted list")
        return row["stdin"].rstrip() + "\n" + op
    body = """Node* deleteDuplicates(Node* head) {
    return head;
}

Node* insert(Node* head, int value) {
    return head;
}
"""
    suffix = """
int main() {
    int n, x, op;
    cin >> n;
    vector<int> values;
    while (n--) { cin >> x; values.push_back(x); }
    Node* head = createLinkedList(values);
    cin >> op;
    if (op == 0) head = deleteDuplicates(head);
    else { int v; cin >> v; head = insert(head, v); }
    print(head);
    return 0;
}
"""
    return _rewrite(tests, stdin_fn), body, suffix, (
        "Dòng cuối 0 để xóa trùng, hoặc 1 x để chèn x."
    )


VECTOR_BODY = """class Vector {
    double x_, y_;
public:
    Vector(double x = 0, double y = 0);
    void print(int precision = 2, bool newLine = true);
    void truncate(double length);
    bool isOrtho(const Vector& v) const;
    static float dot(const Vector& v1, const Vector& v2);
    static float cross(const Vector& v1, const Vector& v2);
    friend ostream& operator<<(ostream& os, const Vector& v);
};

Vector::Vector(double x, double y) {
    
}
void Vector::print(int precision, bool newLine) {
    
}
void Vector::truncate(double length) {
    
}
bool Vector::isOrtho(const Vector& v) const {
    return false;
}
float Vector::dot(const Vector& v1, const Vector& v2) {
    return 0;
}
float Vector::cross(const Vector& v1, const Vector& v2) {
    return 0;
}
ostream& operator<<(ostream& os, const Vector& v) {
    return os;
}
"""

VECTOR_OPS_BODY = """class Vector {
    double x_, y_;
public:
    Vector(double x = 0, double y = 0);
    void print(int precision = 2, bool newLine = true);
    Vector& operator=(const Vector& v);
    Vector operator+(const Vector& v) const;
    Vector operator-(const Vector& v) const;
    Vector& operator+=(const Vector& v);
    Vector& operator-=(const Vector& v);
};

Vector::Vector(double x, double y) {
    
}
void Vector::print(int precision, bool newLine) {
    
}
Vector& Vector::operator=(const Vector& v) {
    return *this;
}
Vector Vector::operator+(const Vector& v) const {
    return *this;
}
Vector Vector::operator-(const Vector& v) const {
    return *this;
}
Vector& Vector::operator+=(const Vector& v) {
    return *this;
}
Vector& Vector::operator-=(const Vector& v) {
    return *this;
}
"""

VECTOR_SCALE_BODY = """class Vector {
    double x_, y_;
public:
    Vector(double x = 0, double y = 0);
    void print(int precision = 2, bool newLine = true);
    Vector operator+(double k) const;
    Vector operator-(double k) const;
    Vector operator*(double k) const;
    Vector operator/(double k) const;
    Vector& operator+=(double k);
    Vector& operator-=(double k);
    Vector& operator*=(double k);
    Vector& operator/=(double k);
};

Vector::Vector(double x, double y) {
    
}
void Vector::print(int precision, bool newLine) {
    
}
Vector Vector::operator+(double k) const { return *this; }
Vector Vector::operator-(double k) const { return *this; }
Vector Vector::operator*(double k) const { return *this; }
Vector Vector::operator/(double k) const { return *this; }
Vector& Vector::operator+=(double k) { return *this; }
Vector& Vector::operator-=(double k) { return *this; }
Vector& Vector::operator*=(double k) { return *this; }
Vector& Vector::operator/=(double k) { return *this; }
"""


def adapt_vector(tests):
    # Modes follow the six original drivers, values read from stdin.
    rewritten = []
    for index, row in enumerate(tests, start=1):
        item = dict(row)
        item["stdin"] = str(index) + "\n" + " ".join(_nums(row["testcode"]))
        rewritten.append(item)
    suffix = """
int main() {
    int mode;
    cin >> mode;
    cout << fixed << setprecision(2) << boolalpha;
    if (mode == 1) {
        double x, y, len; cin >> x >> y >> len;
        Vector v(x, y); v.truncate(len); v.print();
    } else if (mode == 2 || mode == 3) {
        double a, b, c, d; cin >> a >> b >> c >> d;
        Vector x(a, b), y(c, d);
        cout << x.isOrtho(y);
    } else if (mode == 4) {
        double a, b, c, d; cin >> a >> b >> c >> d;
        cout << Vector::dot(Vector(a, b), Vector(c, d));
    } else if (mode == 5) {
        double a, b, c, d; cin >> a >> b >> c >> d;
        cout << Vector::cross(Vector(a, b), Vector(c, d));
    } else {
        double a, b; cin >> a >> b;
        cout << Vector(a, b);
    }
    return 0;
}
"""
    if len(tests) != 6:
        raise ValueError("vector tests")
    return rewritten, VECTOR_BODY, suffix, "Số đầu là chế độ từ 1 đến 6, các số sau là tọa độ."


def adapt_vector_ops(tests):
    rewritten = []
    for index, row in enumerate(tests, start=1):
        item = dict(row)
        item["stdin"] = str(index) + "\n" + " ".join(_nums(row["testcode"]))
        rewritten.append(item)
    suffix = """
int main() {
    int mode;
    cin >> mode;
    if (mode == 1) {
        double a, b; cin >> a >> b;
        Vector x, y(a, b); x = y; x.print();
    } else if (mode == 2) {
        double a, b, c, d; cin >> a >> b >> c >> d;
        Vector x(a, b), y(c, d), z; z = x + y; z.print();
    } else if (mode == 3) {
        double a, b, c, d; cin >> a >> b >> c >> d;
        Vector x(a, b), y(c, d), z; z = x - y; z.print();
    } else if (mode == 4) {
        double a, b, c, d; cin >> a >> b >> c >> d;
        Vector x(a, b), y(c, d); x += y; x.print();
    } else if (mode == 5) {
        double a, b, c, d; cin >> a >> b >> c >> d;
        Vector x(a, b), y(c, d); x -= y; x.print();
    } else if (mode == 6) {
        double a, b, c, d; cin >> a >> b >> c >> d;
        Vector x, y(a, b), z(c, d), w; x = z; x += y; w = x + z; w.print();
    } else if (mode == 7) {
        double a, b, c, d, e, f; cin >> a >> b >> c >> d >> e >> f;
        Vector x(a, b), y(c, d), z(e, f), w; w = x + y + z; w.print();
    } else if (mode == 8) {
        double a, b, c, d, e, f; cin >> a >> b >> c >> d >> e >> f;
        Vector x(a, b), y(c, d), z(e, f), w; w = x - y - z; w.print();
    } else if (mode == 9) {
        double a, b, c, d, e, f; cin >> a >> b >> c >> d >> e >> f;
        Vector x(a, b), y(c, d), z(e, f); z += x - y; z.print();
    } else {
        double a, b, c, d, e, f; cin >> a >> b >> c >> d >> e >> f;
        Vector x(a, b), y(c, d), z(e, f); z -= x + y; z.print();
    }
    return 0;
}
"""
    if len(tests) != 10:
        raise ValueError("vector ops tests")
    return rewritten, VECTOR_OPS_BODY, suffix, "Số đầu là chế độ từ 1 đến 10, các số sau là tọa độ."


def adapt_vector_scale(tests):
    rewritten = []
    for index, row in enumerate(tests, start=1):
        item = dict(row)
        item["stdin"] = str(index) + "\n" + " ".join(_nums(row["testcode"]))
        rewritten.append(item)
    suffix = """
int main() {
    int mode;
    cin >> mode;
    double a, b, k;
    cin >> a >> b >> k;
    Vector y(a, b), x;
    if (mode == 1) x = y + k;
    else if (mode == 2) x = y - k;
    else if (mode == 3) x = y * k;
    else if (mode == 4) x = y / k;
    else if (mode == 5) { x = y; x += k; }
    else if (mode == 6) { x = y; x -= k; }
    else if (mode == 7) { x = y; x *= k; }
    else { x = y; x /= k; }
    x.print();
    return 0;
}
"""
    if len(tests) != 8:
        raise ValueError("vector scale tests")
    return rewritten, VECTOR_SCALE_BODY, suffix, "Số đầu là chế độ từ 1 đến 8, rồi hai tọa độ và hệ số."


FRACTION_BODY = """class Fraction {
    int a, b;
public:
    Fraction(int a = 1, int b = 1);
    friend ostream& operator<<(ostream& os, const Fraction& f);
    Fraction operator+(const Fraction& f) const;
    Fraction operator-(const Fraction& f) const;
    Fraction operator*(const Fraction& f) const;
    Fraction operator/(const Fraction& f) const;
    void simplify();
    bool operator>(const Fraction& f) const;
    bool operator<(const Fraction& f) const;
};

Fraction::Fraction(int a, int b) {
    
}
ostream& operator<<(ostream& os, const Fraction& f) {
    return os;
}
Fraction Fraction::operator+(const Fraction& f) const { return *this; }
Fraction Fraction::operator-(const Fraction& f) const { return *this; }
Fraction Fraction::operator*(const Fraction& f) const { return *this; }
Fraction Fraction::operator/(const Fraction& f) const { return *this; }
void Fraction::simplify() {
    
}
bool Fraction::operator>(const Fraction& f) const { return false; }
bool Fraction::operator<(const Fraction& f) const { return false; }
"""


def adapt_fraction(tests):
    rewritten = []
    for index, row in enumerate(tests, start=1):
        item = dict(row)
        item["stdin"] = str(index) + "\n" + " ".join(_nums(row["testcode"]))
        rewritten.append(item)
    suffix = """
int main() {
    int mode;
    cin >> mode;
    if (mode == 1) {
        int a, b, c, d; cin >> a >> b >> c >> d;
        Fraction x(a, b), y(c, d); x = x + y; cout << x;
    } else if (mode == 2) {
        int a, b; cin >> a >> b;
        Fraction x, y(a, b); x = x - y; cout << x;
    } else if (mode == 3) {
        int a, b, c, d; cin >> a >> b >> c >> d;
        Fraction x(a, b), y(c, d); x = x * y; cout << x;
    } else if (mode == 4) {
        int a, b, c, d, e, f; cin >> a >> b >> c >> d >> e >> f;
        Fraction x(a, b), y(c, d), z(e, f); x = x * (y - z); cout << x;
    } else if (mode == 5) {
        int a, b, c, d; cin >> a >> b >> c >> d;
        Fraction x(a, b), y(c, d), z; Fraction result = x * y / z; cout << result;
    } else if (mode == 6) {
        int a, b; cin >> a >> b;
        Fraction x(a, b); cout << x;
    } else if (mode == 7) {
        int a, b, c, d, e, f; cin >> a >> b >> c >> d >> e >> f;
        Fraction x(a, b), y(c, d), z(e, f);
        Fraction result1 = x + y, result2 = y - z;
        if (result1 > result2) cout << "result1 > result2";
        else cout << "result1 <= result2";
    } else {
        int a, b, c, d, e, f; cin >> a >> b >> c >> d >> e >> f;
        Fraction x(a, b), y(c, d), z(e, f);
        Fraction result1 = x + y, result2 = y - z;
        if (result1 < result2) cout << "result1 < result2";
        else cout << "result1 >= result2";
    }
    return 0;
}
"""
    if len(tests) != 8:
        raise ValueError("fraction tests")
    return rewritten, FRACTION_BODY, suffix, "Số đầu là chế độ từ 1 đến 8, các số sau là tử và mẫu."


def adapt_triangle(tests):
    rewritten = []
    for index, row in enumerate(tests, start=1):
        item = dict(row)
        item["stdin"] = str(index) + (("\n" + " ".join(_nums(row["testcode"]))) if _nums(row["testcode"]) else "")
        rewritten.append(item)
    body = """Point::Point() {
    
}
Point::Point(double x, double y) {
    
}
Point::Point(const Point& other) {
    
}
Triangle::Triangle(Point a, Point b, Point c) {
    
}
double Triangle::getPerimeter() const {
    return 0;
}
double Triangle::getArea() const {
    return 0;
}
"""
    suffix = """
int main() {
    int mode;
    cin >> mode;
    if (mode == 1) {
        Point p; cout << p.x << " " << p.y;
    } else if (mode == 2) {
        double x, y; cin >> x >> y;
        Point p(x, y); cout << p.x << " " << p.y;
    } else if (mode == 3) {
        double x, y; cin >> x >> y;
        Point p2(x, y); Point p(p2); cout << p.x << " " << p.y;
    } else {
        double x1, y1, x2, y2, x3, y3;
        cin >> x1 >> y1 >> x2 >> y2 >> x3 >> y3;
        Triangle tri(Point(x1, y1), Point(x2, y2), Point(x3, y3));
        cout << tri.getPerimeter() << endl;
        cout << tri.getArea() << endl;
    }
    return 0;
}
"""
    if len(tests) != 4:
        raise ValueError("triangle tests")
    return rewritten, body, suffix, "Số đầu là chế độ từ 1 đến 4, các số sau là tọa độ."


TIME_BODY = """class Time {
public:
    Time(int hour = 0, int minute = 0, int second = 0);
    int hour() const;
    int minute() const;
    int second() const;
};

Time::Time(int hour, int minute, int second) {
    
}
int Time::hour() const { return 0; }
int Time::minute() const { return 0; }
int Time::second() const { return 0; }
ostream& operator<<(ostream& os, const Time& t) { return os; }
bool operator<(const Time& a, const Time& b) { return false; }
bool operator<=(const Time& a, const Time& b) { return false; }
bool operator>(const Time& a, const Time& b) { return false; }
bool operator>=(const Time& a, const Time& b) { return false; }
bool operator==(const Time& a, const Time& b) { return false; }
bool operator!=(const Time& a, const Time& b) { return false; }
"""


def adapt_time(tests):
    rewritten = []
    for index, row in enumerate(tests, start=1):
        item = dict(row)
        item["stdin"] = str(index) + "\n" + " ".join(_nums(row["testcode"]))
        rewritten.append(item)
    suffix = """
int main() {
    int mode;
    cin >> mode;
    if (mode == 1) { int h; cin >> h; cout << Time(h); }
    else if (mode == 2) { int h, m; cin >> h >> m; cout << Time(h, m); }
    else if (mode == 3) { int h, m, s; cin >> h >> m >> s; cout << Time(h, m, s); }
    else if (mode >= 4 && mode <= 9) {
        int a, b, c, d, e, f; cin >> a >> b >> c >> d >> e >> f;
        Time x(a, b, c), y(d, e, f);
        if (mode == 4) cout << (x < y);
        else if (mode == 5) cout << (x <= y);
        else if (mode == 6) cout << (x > y);
        else if (mode == 7) cout << (x >= y);
        else if (mode == 8) cout << (x == y);
        else cout << (x != y);
    } else if (mode == 10) {
        int h, m, s; cin >> h >> m >> s;
        Time t(h, m, s);
        cout << t.hour() << " " << t.minute() << " " << t.second();
    } else {
        int h, m, s; cin >> h >> m >> s;
        cout << Time(h, m, s);
    }
    return 0;
}
"""
    if len(tests) != 12:
        raise ValueError("time tests")
    return rewritten, TIME_BODY, suffix, "Số đầu là chế độ từ 1 đến 12, các số sau là giờ, phút, giây."


def adapt_bigint(tests, preload):
    rewritten = []
    for index, row in enumerate(tests, start=1):
        item = dict(row)
        # Keep the original driver text out of the public scaffold. Stdin carries the mode
        # and the literal values used by that driver.
        literals = re.findall(r'"([^"]*)"|(-?\d+)', row["testcode"])
        flat = []
        for quoted, number in literals:
            flat.append(quoted if quoted else number)
        item["stdin"] = str(index) + "\n" + "\n".join(flat)
        rewritten.append(item)
    body = preload.strip() + "\n" if preload.strip() else "// Cài đặt các phương thức của BigInt.\n"
    suffix = """
int main() {
    int mode;
    cin >> mode;
    if (mode == 1) { BigInt num; cout << num; }
    else if (mode == 2) { string s; cin >> s; BigInt num(s.c_str()); cout << num; }
    else if (mode == 3) { int v; cin >> v; cout << BigInt(v); }
    else if (mode == 4) { int v; cin >> v; BigInt num = v; cout << num; }
    else if (mode == 5) { string s; cin >> s; BigInt num = s.c_str(); cout << num; }
    else if (mode == 6) { int v; cin >> v; BigInt tmp(v); BigInt num(tmp); cout << num; }
    else if (mode == 7) {
        string s; int b, c, d; cin >> s >> b >> c >> d;
        BigInt a(s.c_str()); BigInt bb(b);
        cout << a + bb << endl; cout << c + a << endl; cout << bb + d << endl;
    } else if (mode == 8) {
        string s; int a, b; cin >> s >> a >> b;
        BigInt num(s.c_str()); num += a; num += BigInt(b); cout << num;
    } else if (mode == 9) { int v; cin >> v; cout << BigInt(v); }
    else if (mode == 10) { string s; cin >> s; cout << BigInt(s.c_str()); }
    else if (mode == 11) { int v; cin >> v; BigInt num = v; cout << num; }
    else if (mode == 12) { string s; cin >> s; BigInt num = s.c_str(); cout << num; }
    else if (mode == 13) { string s; cin >> s; BigInt num1(s.c_str()); BigInt num2 = num1; cout << num2; }
    else if (mode == 14) {
        string a, b; int c; cin >> a >> b >> c;
        BigInt x = a.c_str(), y = b.c_str(), z = c;
        cout << (x + y) << endl; cout << (y + x) << endl; cout << (y + z) << endl;
        cout << (x - y) << endl; cout << (y - x) << endl; cout << (y - z) << endl;
    } else if (mode == 15) { int a, b; cin >> a >> b; BigInt x = a; x -= b; cout << x; }
    else if (mode == 16) { int a; string b; cin >> a >> b; BigInt x = a; x -= BigInt(b.c_str()); cout << x; }
    else if (mode == 17) { string s; cin >> s; BigInt a; a = s.c_str(); cout << a; }
    else { int v; cin >> v; BigInt a; a = v; cout << a; }
    return 0;
}
"""
    if len(tests) != 18:
        raise ValueError("bigint tests")
    return rewritten, body, suffix, "Số đầu là chế độ từ 1 đến 18. Các dòng sau là giá trị của chế độ đó."


MYSTRING_BODY = """MyString::MyString() {
    
}
MyString::MyString(const char* s) {
    
}
MyString::MyString(const MyString& other) {
    
}
MyString::~MyString() {
    
}
MyString MyString::operator=(const MyString& other) {
    return *this;
}
MyString MyString::operator=(const char* s) {
    return *this;
}
MyString MyString::operator+=(const MyString& other) {
    return *this;
}
char& MyString::operator[](unsigned int index) {
    return str[index];
}
const char& MyString::operator[](unsigned int index) const {
    return str[index];
}
int MyString::size() {
    return 0;
}
"""


def adapt_mystring(tests):
    rewritten = []
    for index, row in enumerate(tests, start=1):
        item = dict(row)
        quoted = re.findall(r'"([^"]*)"', row["testcode"])
        item["stdin"] = str(index) + (("\n" + "\n".join(quoted)) if quoted else "")
        rewritten.append(item)
    suffix = """
int main() {
    int mode;
    cin >> mode;
    string a, b;
    if (mode == 1) cout << MyString();
    else if (mode == 2) { cin >> a; cout << MyString(a.c_str()); }
    else if (mode == 3) { cin >> a; MyString s(a.c_str()); cout << MyString(s); }
    else if (mode == 4) { cin >> a; MyString s = a.c_str(); cout << s; }
    else if (mode == 5) { cin >> a; MyString s(a.c_str()); MyString s2 = s; cout << s2; }
    else if (mode == 6) { cin >> a >> b; MyString s(a.c_str()); s += b.c_str(); cout << s; }
    else if (mode == 7) { cin >> a; MyString s(a.c_str()); cout << s[0] << s[3]; }
    else if (mode == 8) { cin >> a; const MyString s(a.c_str()); cout << s[0] << s[3]; }
    else if (mode == 9) { cin >> a; cout << MyString(a.c_str()).size(); }
    else if (mode == 10) { cin >> a; cout << MyString(a.c_str()).upper(); }
    else if (mode == 11) { cin >> a; cout << MyString(a.c_str()).lower(); }
    else if (mode == 12) { cin >> a >> b; MyString s = MyString(a.c_str()) + MyString(b.c_str()); cout << s; }
    else {
        cin >> a >> b;
        MyString x(a.c_str()), y(b.c_str());
        if (mode == 13) cout << (x < y);
        else if (mode == 14) cout << (x <= y);
        else if (mode == 15) cout << (x > y);
        else if (mode == 16) cout << (x >= y);
        else if (mode == 17) cout << (x == y);
        else cout << (x != y);
    }
    return 0;
}
"""
    if len(tests) != 18:
        raise ValueError("mystring tests")
    return rewritten, MYSTRING_BODY, suffix, "Số đầu là chế độ từ 1 đến 18. Các dòng sau là xâu của chế độ đó."


INTSET_BODY = """class MyIntSet {
public:
    MyIntSet(): num(0) {}
    MyIntSet(int a[], int n) {
        if (n > MAX_SIZE) num = MAX_SIZE;
        else num = n;
        for (int i = 0; i < num; i++) elements[i] = a[i];
    }
    bool insertVal(int v);
    bool eraseVal(int v);
    void clearAll();
    bool findVal(int v) const;
    bool isEmpty() const;
    int getSize() const;
    const int* getBeginPtr() const;
    const int* getEndPtr() const;
private:
    static const int MAX_SIZE = 1000;
    int elements[MAX_SIZE];
    int num;
};

bool MyIntSet::insertVal(int v) { return false; }
bool MyIntSet::eraseVal(int v) { return false; }
void MyIntSet::clearAll() {
    
}
bool MyIntSet::findVal(int v) const { return false; }
bool MyIntSet::isEmpty() const { return true; }
int MyIntSet::getSize() const { return 0; }
const int* MyIntSet::getBeginPtr() const { return elements; }
const int* MyIntSet::getEndPtr() const { return elements; }
"""


def adapt_intset(tests):
    rewritten = []
    for index, row in enumerate(tests, start=1):
        item = dict(row)
        item["stdin"] = str(index)
        rewritten.append(item)
    suffix = """
int main() {
    int mode;
    cin >> mode;
    if (mode == 1) {
        MyIntSet is1;
        is1.eraseVal(6);
        is1.insertVal(3);
        is1.insertVal(3);
        is1.insertVal(5);
        vector<int> res;
        for (auto p = is1.getBeginPtr(); p <= is1.getEndPtr(); p++) res.push_back(*p);
        sort(res.begin(), res.end());
        for (int i = (int)res.size() - 1; i >= 0; i--) cout << res[i] << " ";
    } else if (mode == 2) {
        int b[] = {9, 6, 2};
        MyIntSet is1(b, 3);
        is1.eraseVal(6);
        is1.insertVal(3);
        is1.insertVal(3);
        is1.insertVal(5);
        vector<int> res;
        for (auto p = is1.getBeginPtr(); p <= is1.getEndPtr(); p++) res.push_back(*p);
        sort(res.begin(), res.end());
        for (int i = (int)res.size() - 1; i >= 0; i--) cout << res[i] << " ";
    } else {
        int b[] = {9, 6, 2};
        MyIntSet is1(b, 3);
        is1.eraseVal(6);
        is1.insertVal(3);
        is1.insertVal(3);
        is1.insertVal(13);
        is1.insertVal(23);
        cout << boolalpha << is1.isEmpty() << endl;
        is1.clearAll();
        cout << boolalpha << is1.isEmpty() << endl;
        is1.insertVal(5);
        is1.eraseVal(3);
        vector<int> res;
        for (auto p = is1.getBeginPtr(); p <= is1.getEndPtr(); p++) res.push_back(*p);
        sort(res.begin(), res.end());
        for (int i = (int)res.size() - 1; i >= 0; i--) cout << res[i] << " ";
    }
    return 0;
}
"""
    if len(tests) != 3:
        raise ValueError("intset tests")
    return rewritten, INTSET_BODY, suffix, (
        "Một số chế độ từ 1 đến 3. Khung chương trình chạy đúng thao tác của chế độ đó."
    )


def adapt(name, tests, prefix, preload):
    table = {
        "Đổi cơ số trong hệ đếm": lambda: adapt_base(tests),
        "Mô phỏng phép cộng": lambda: adapt_add(tests),
        "01. Ngoại lệ Bad fraction string": lambda: adapt_exception(tests),
        "01. Danh sách liên kết đơn": lambda: adapt_list_ops(tests),
        "02. So sánh danh sách liên kết": lambda: adapt_compare_lists(tests),
        "03. Chuyển đổi vector và danh sách liên kết": lambda: adapt_convert(tests),
        "03. Chuyển đổi vector và danh sách liên kết (copy)": lambda: adapt_convert(tests),
        "04. Lọc phần tử": lambda: adapt_filter(tests),
        "05. Nối danh sách liên kết": lambda: adapt_concat(tests),
        "07. Danh sách liên kết đã sắp xếp": lambda: adapt_sorted_list(tests),
        "05. Vector 2 chiều": lambda: adapt_vector(tests),
        "06. Toán hạng giữa 2 vector 2 chiều": lambda: adapt_vector_ops(tests),
        "07. Toán hạng vector 2 chiều (tiếp)": lambda: adapt_vector_scale(tests),
        "08. Phân số": lambda: adapt_fraction(tests),
        "09. Tam giác (2)": lambda: adapt_triangle(tests),
        "10. Thời gian": lambda: adapt_time(tests),
        "11. Số lớn": lambda: adapt_bigint(tests, preload),
        "12. Xâu": lambda: adapt_mystring(tests),
        "03. Tập hợp số nguyên (mảng tĩnh)": lambda: adapt_intset(tests),
        "04. Tập hợp số nguyên (mảng động)": lambda: adapt_intset(tests),
    }
    if name not in table:
        return None
    new_tests, body, suffix, text = table[name]()
    return new_tests, prefix, body, suffix, text
