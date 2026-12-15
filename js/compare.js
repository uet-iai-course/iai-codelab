function unifyText(text) {
  return String(text == null ? "" : text).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

function matchOutput(expected, actual, mode) {
  const kind = mode || "tokens";
  if (kind === "exact") return normExact(expected) === normExact(actual);
  if (kind === "float") {
    const left = unifyText(expected).split(/\s+/).filter(Boolean);
    const right = unifyText(actual).split(/\s+/).filter(Boolean);
    if (!left.length || left.length !== right.length) return false;
    for (let i = 0; i < left.length; i += 1) {
      const x = Number(left[i]);
      const y = Number(right[i]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
      const scale = Math.max(1, Math.abs(x), Math.abs(y));
      if (Math.abs(x - y) > 1e-4 * scale) return false;
    }
    return true;
  }
  return unifyText(expected).split(/\s+/).filter(Boolean).join(" ") === unifyText(actual).split(/\s+/).filter(Boolean).join(" ");
}

function normExact(text) {
  const lines = unifyText(text).split("\n");
  while (lines.length && lines[lines.length - 1] === "") lines.pop();
  return lines.map((line) => line.replace(/[ \t]+$/g, "")).join("\n");
}
