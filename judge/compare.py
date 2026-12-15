"""So khớp đầu ra. Dùng chung cho máy chấm và bước kiểm tra ngân hàng bài."""


def _unify(text):
    if text is None:
        return ""
    if isinstance(text, bytes):
        text = text.decode("utf-8", errors="replace")
    return str(text).replace("\r\n", "\n").replace("\r", "\n")


def norm_exact(text):
    lines = _unify(text).split("\n")
    while lines and lines[-1] == "":
        lines.pop()
    return "\n".join(line.rstrip(" \t") for line in lines)


def tokens(text):
    return _unify(text).split()


def match_output(expected, actual, mode="tokens", eps=1e-4):
    mode = mode or "tokens"
    if mode == "exact":
        return norm_exact(expected) == norm_exact(actual)
    if mode == "float":
        a = tokens(expected)
        b = tokens(actual)
        if len(a) != len(b) or not a:
            return False
        for x, y in zip(a, b):
            try:
                fx = float(x)
                fy = float(y)
            except ValueError:
                return False
            scale = max(1.0, abs(fx), abs(fy))
            if abs(fx - fy) > eps * scale:
                return False
        return True
    return tokens(expected) == tokens(actual)
