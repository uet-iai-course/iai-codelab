const base = new URL("../../vendor/pyodide/", import.meta.url);
let pyodide = null;

async function bootPyodide() {
  if (pyodide) return;
  self.postMessage({ type: "status", status: "loading" });
  const { loadPyodide } = await import(new URL("pyodide.mjs", base));
  pyodide = await loadPyodide({ indexURL: base.href });
}

function readGlobal(name) {
  if (!pyodide) return "";
  const value = pyodide.globals.get(name);
  const text = value == null ? "" : String(value);
  if (value && typeof value.destroy === "function") value.destroy();
  return text;
}

function programScript(source, stdin) {
  return [
    "import sys, io, traceback, tracemalloc",
    "if tracemalloc.is_tracing():",
    "    tracemalloc.stop()",
    "sys.stdin = io.StringIO(" + JSON.stringify(String(stdin || "")) + ")",
    "_buf = io.StringIO()",
    "_err = io.StringIO()",
    "sys.stdout = _buf",
    "sys.stderr = _err",
    "tracemalloc.start()",
    "_ERR = ''",
    "try:",
    "    exec(compile(" + JSON.stringify(String(source || "")) + ", '<student>', 'exec'), {'__name__': '__main__'})",
    "except SystemExit:",
    "    pass",
    "except BaseException:",
    "    _ERR = traceback.format_exc()",
    "finally:",
    "    _PEAK = tracemalloc.get_traced_memory()[1]",
    "    tracemalloc.stop()",
    "    sys.stdout = sys.__stdout__",
    "    sys.stderr = sys.__stderr__",
    "_OUT = _buf.getvalue()"
  ].join("\n");
}

async function execute(data) {
  const started = performance.now();
  const source = String(data.source || "");
  const stdin = String(data.stdin || "");
  try {
    await bootPyodide();
    self.postMessage({ type: "status", status: "ready", token: data.token });
    pyodide.globals.set("_OUT", "");
    pyodide.globals.set("_ERR", "");
    pyodide.globals.set("_PEAK", 0);
    const runStarted = performance.now();
    pyodide.runPython(programScript(source, stdin));
    const stderr = readGlobal("_ERR");
    self.postMessage({
      type: "result",
      token: data.token,
      ok: !stderr,
      stdout: readGlobal("_OUT"),
      stderr,
      engine: "Pyodide",
      failure: "",
      compileMs: 0,
      runMs: performance.now() - runStarted,
      memoryBytes: Number(readGlobal("_PEAK")) || 0
    });
  } catch (error) {
    const message = error && error.message ? error.message : String(error);
    self.postMessage({
      type: "result",
      token: data.token,
      ok: false,
      stdout: "",
      stderr: message,
      engine: "Pyodide",
      failure: pyodide ? "program" : "engine",
      compileMs: 0,
      runMs: performance.now() - started,
      memoryBytes: 0
    });
  }
}

let tail = Promise.resolve();

self.onmessage = (event) => {
  const message = event.data || {};
  const type = message.type;
  const source = message.source;
  const stdin = message.stdin;
  const token = message.token;
  tail = tail.then(async () => {
    if (type === "warmup") {
      try {
        await bootPyodide();
        self.postMessage({ type: "status", status: "warm" });
      } catch (error) {
        self.postMessage({ type: "status", status: "warm-failed" });
      }
      return;
    }
    if (type === "run") await execute({ source, stdin, token });
  });
};
