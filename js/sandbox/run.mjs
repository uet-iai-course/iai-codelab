const caps = detectBrowser();
let javaRuntime = null;
let javaScript = null;
let javaWatch = null;
let javaOnRun = null;
let javaChain = Promise.resolve();

function withJava(task) {
  const job = javaChain.then(task, task);
  javaChain = job.then(() => {}, () => {});
  return job;
}

const BUILD = "warm6";

function versioned(url) {
  const next = new URL(url.href || url);
  next.searchParams.set("v", BUILD);
  return next;
}

export function detectBrowser() {
  let wasm = false;
  try {
    wasm = typeof WebAssembly === "object" && WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]));
  } catch (error) {
    wasm = false;
  }
  let gc = false;
  try {
    gc = typeof WebAssembly.instantiate === "function" && WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 95, 1, 120, 0]));
  } catch (error) {
    gc = false;
  }
  return { wasm, gc, worker: typeof Worker === "function" };
}

function siteFile(path) {
  return new URL("../../" + path, import.meta.url);
}

async function fileOk(path) {
  try {
    const response = await fetch(siteFile(path), { method: "HEAD" });
    if (response.ok || response.status === 405) return true;
  } catch (error) {
    return false;
  }
  return false;
}

export async function probeEngines() {
  const browser = detectBrowser();
  const [pyodide, skulpt, clang, jscpp, java] = await Promise.all([
    fileOk("vendor/pyodide/pyodide.mjs"),
    fileOk("vendor/skulpt/skulpt.min.js"),
    fileOk("vendor/clang/yowasp/gen/bundle.js"),
    fileOk("vendor/jscpp/JSCPP.es5.min.js"),
    fileOk("vendor/java/java-wasm.iife.js")
  ]);
  const languages = [];
  if (browser.worker && ((browser.wasm && pyodide) || skulpt)) languages.push("python");
  if (browser.worker && ((browser.wasm && clang) || jscpp)) {
    languages.push("c");
    languages.push("cpp");
  }
  if (browser.worker && browser.wasm && browser.gc && java) languages.push("java");
  return { ok: languages.length > 0, languages, browser };
}

let runSerial = 0;

function stamp(message) {
  runSerial += 1;
  return Object.assign({}, message, { token: runSerial });
}

function callWorker(worker, message, runLimit, loadLimit) {
  const token = message && message.token;
  return new Promise((resolve) => {
    let runTimer = 0;
    let loadTimer = 0;
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(runTimer);
      clearTimeout(loadTimer);
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      resolve(value);
    };
    const armRun = () => {
      clearTimeout(loadTimer);
      clearTimeout(runTimer);
      runTimer = setTimeout(() => {
        worker.terminate();
        finish({ timedOut: true });
      }, runLimit);
    };
    const onMessage = (event) => {
      const data = event.data || {};
      if (token && data.token && data.token !== token) return;
      if (data.type === "status" && data.status === "ready") armRun();
      if (data.type === "result" || data.type === "done") finish(data);
    };
    const onError = () => finish({ failure: "engine", stderr: "Không khởi động được máy chạy trong trình duyệt." });
    loadTimer = setTimeout(() => {
      worker.terminate();
      finish({ timedOut: true, loading: true });
    }, loadLimit);
    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    worker.postMessage(message);
  });
}

function take(slot, url) {
  if (!slot.current) slot.current = new Worker(url, { type: "module" });
  return slot.current;
}

const slots = { python: { current: null }, fallback: { current: null }, clang: { current: null } };

function drop(slot) {
  if (slot.current) slot.current.terminate();
  slot.current = null;
}

function waitWarm(worker, timeout) {
  return new Promise((resolve) => {
    let timer = 0;
    const finish = (value) => {
      clearTimeout(timer);
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      resolve(value);
    };
    const onMessage = (event) => {
      const data = event.data || {};
      if (data.type === "status" && data.status === "warm") finish({ ok: true, initMs: data.initMs || 0, pch: !!data.pch });
      if (data.type === "status" && data.status === "warm-failed") finish({ ok: false });
    };
    const onError = () => finish({ ok: false });
    timer = setTimeout(() => finish({ ok: false }), timeout);
    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
  });
}

async function warmPython() {
  if (caps.wasm) {
    const worker = take(slots.python, versioned(new URL("./python.mjs", import.meta.url)));
    worker.postMessage({ type: "warmup" });
    const result = await waitWarm(worker, 120000);
    if (result.ok) return;
    drop(slots.python);
  }
  const worker = take(slots.fallback, versioned(new URL("./fallback.mjs", import.meta.url)));
  worker.postMessage({ type: "warmup", language: "python" });
  const result = await waitWarm(worker, 30000);
  if (!result.ok) throw new Error("python");
}

async function warmClang() {
  if (caps.wasm) {
    const worker = take(slots.clang, versioned(siteFile("vendor/clang/clang-worker.mjs")));
    worker.postMessage({ type: "warmup" });
    const result = await waitWarm(worker, 180000);
    if (result.ok) return result;
    drop(slots.clang);
  }
  const worker = take(slots.fallback, versioned(new URL("./fallback.mjs", import.meta.url)));
  worker.postMessage({ type: "warmup", language: "cpp" });
  const result = await waitWarm(worker, 30000);
  if (!result.ok) throw new Error("clang");
}

const WARM_JAVA = "public class Main { public static void main(String[] args) {} }\n";

async function warmJava() {
  if (!caps.wasm || !caps.gc) throw new Error("java");
  await loadJavaScript();
  await withJava(async () => {
    if (!javaRuntime) {
      javaRuntime = await globalThis.JavaWasm.createRuntime();
      javaWatch = javaRuntime.on("progress", (event) => {
        if (event.stage === "run" && javaOnRun) javaOnRun();
      });
    }
    try {
      await javaRuntime.run(WARM_JAVA, { input: "" });
    } catch (error) {
      if (!javaRuntime) throw error;
    }
  });
}

let warmPromise = null;

export function warmupEngines(onProgress) {
  if (warmPromise) return warmPromise;
  const progress = { python: "wait", clang: "wait", java: "wait" };
  const report = () => { if (onProgress) onProgress({ ...progress }); };
  warmPromise = (async () => {
    report();
    await Promise.all([
      warmPython().then(() => { progress.python = "ok"; }, () => { progress.python = "fail"; }).finally(report),
      warmClang().then((result) => { progress.clang = "ok"; progress.pch = !!(result && result.pch); }, () => { progress.clang = "fail"; }).finally(report),
      warmJava().then(() => { progress.java = "ok"; }, () => { progress.java = "fail"; }).finally(report)
    ]);
      return progress;
  })();
  return warmPromise;
}

export async function runProgram(options) {
  const language = options.language;
  const runLimit = Math.max(Number(options.timeLimitMs) || 2000, 1000);
  const loadLimit = 120000;
  if (language === "python") return runPython(options, runLimit, loadLimit);
  if (language === "c" || language === "cpp") return runNative(options, runLimit, loadLimit);
  if (language === "java") return runJava(options, runLimit);
  return { ok: false, failure: "engine", stderr: "Ngôn ngữ không được hỗ trợ.", engine: "" };
}

async function runPython(options, runLimit, loadLimit) {
  if (caps.wasm) {
    const worker = take(slots.python, versioned(new URL("./python.mjs", import.meta.url)));
    const result = await callWorker(worker, stamp({ type: "run", source: options.source, stdin: options.stdin }), runLimit, loadLimit);
    if (result.timedOut) {
      drop(slots.python);
      return { timedOut: true, engine: "Pyodide", stdout: "", stderr: "" };
    }
    if (result.failure !== "engine") return result;
    drop(slots.python);
  }
  return runFallback({ ...options, language: "python" }, runLimit, loadLimit);
}

async function runNative(options, runLimit, loadLimit) {
  if (caps.wasm) {
    const worker = take(slots.clang, versioned(siteFile("vendor/clang/clang-worker.mjs")));
    const stdout = [];
    const stderr = [];
    const result = await new Promise((resolve) => {
      let runTimer = 0;
      let loadTimer = 0;
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(runTimer);
        clearTimeout(loadTimer);
        worker.removeEventListener("message", onMessage);
        worker.removeEventListener("error", onError);
        resolve(value);
      };
      const token = ++runSerial;
      const onMessage = (event) => {
        const data = event.data || {};
        if (data.token && data.token !== token) return;
        if (data.type === "output") {
          if (data.stream === "stdout") stdout.push(data.text || "");
          else if (data.stream === "stderr") stderr.push(data.text || "");
        }
        if (data.type === "status" && data.status === "ready") {
          clearTimeout(loadTimer);
          clearTimeout(runTimer);
          runTimer = setTimeout(() => {
            drop(slots.clang);
            finish({ timedOut: true });
          }, runLimit);
        }
        if (data.type === "done") finish(data);
      };
      const onError = () => finish({ failure: "engine" });
      loadTimer = setTimeout(() => {
        drop(slots.clang);
        finish({ failure: "engine", stderr: "Clang không tải xong." });
      }, loadLimit);
      worker.addEventListener("message", onMessage);
      worker.addEventListener("error", onError);
      worker.postMessage({
        type: "run",
        token,
        language: options.language,
        standard: options.language === "c" ? "c11" : "",
        code: options.source,
        stdin: options.stdin || ""
      });
    });
    if (result.failure === "engine") {
      drop(slots.clang);
    } else {
      const compiled = !result.timedOut && result.exitCode === 1 && !stdout.join("") && stderr.join("").includes("Compil");
      return {
        timedOut: !!result.timedOut,
        ok: result.exitCode === 0,
        stdout: stdout.join(""),
        stderr: stderr.join(""),
        engine: "Clang",
        failure: result.timedOut ? "" : (compiled || result.exitCode === 1 && stderr.join("").toLowerCase().includes("error:") ? "program" : ""),
        compileError: !result.timedOut && result.exitCode === 1 && /error:|Compilation failed/i.test(stderr.join("")),
        compileMs: result.compileMs || 0,
        runMs: result.runMs || 0,
        memoryBytes: result.memoryBytes || 0
      };
    }
  }
  return runFallback(options, runLimit, loadLimit);
}

async function runFallback(options, runLimit, loadLimit) {
  const worker = take(slots.fallback, versioned(new URL("./fallback.mjs", import.meta.url)));
  const result = await callWorker(worker, stamp({
    type: "run",
    language: options.language,
    source: options.source,
    stdin: options.stdin,
    timeLimitMs: runLimit
  }), runLimit, loadLimit);
  if (result.timedOut) {
    drop(slots.fallback);
    return { timedOut: true, engine: options.language === "python" ? "Skulpt" : "JSCPP", stdout: "", stderr: "" };
  }
  return result;
}

function loadJavaScript() {
  if (javaScript) return javaScript;
  javaScript = new Promise((resolve, reject) => {
    if (globalThis.JavaWasm) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = versioned(siteFile("vendor/java/java-wasm.iife.js")).href;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Không tải được máy Java."));
    document.head.append(script);
  });
  return javaScript;
}

async function runJava(options, runLimit) {
  try {
    return await withJava(async () => {
      await loadJavaScript();
      if (!javaRuntime) {
        javaRuntime = await globalThis.JavaWasm.createRuntime();
        javaWatch = javaRuntime.on("progress", (event) => {
          if (event.stage === "run" && javaOnRun) javaOnRun();
        });
      }
      let timer = 0;
      const result = await new Promise((resolve, reject) => {
        const arm = (ms) => {
          clearTimeout(timer);
          timer = setTimeout(() => resolve({ timedOut: true }), ms);
        };
        javaOnRun = () => arm(runLimit);
        arm(runLimit + 45000);
        javaRuntime.run(options.source, { input: options.stdin || "" }).then(resolve, reject);
      });
      javaOnRun = null;
      clearTimeout(timer);
      if (result.timedOut) {
        if (javaWatch) javaWatch();
        javaWatch = null;
        javaRuntime.destroy();
        javaRuntime = null;
        return { timedOut: true, engine: "Java WASM", stdout: "", stderr: "" };
      }
      const stderr = result.stderr || result.error || "";
      return {
        ok: !!result.ok && result.exitCode === 0,
        stdout: result.stdout || "",
        stderr,
        engine: "Java WASM",
        failure: result.ok ? "" : "program",
        compileError: !result.ok && /error:|javac|không biên dịch/i.test(stderr),
        compileMs: (result.compileMs || 0) + (result.generateMs || 0),
        runMs: result.runMs || 0,
        memoryBytes: result.memoryBytes || 0
      };
    });
  } catch (error) {
    if (javaWatch) javaWatch();
    javaWatch = null;
    if (javaRuntime) javaRuntime.destroy();
    javaRuntime = null;
    return {
      ok: false,
      stdout: "",
      stderr: error && error.message ? error.message : String(error),
      engine: "Java WASM",
      failure: "engine"
    };
  }
}
