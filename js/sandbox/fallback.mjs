const root = new URL("../../vendor/", import.meta.url);
let skulptReady = null;
let jscppReady = null;

async function loadText(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Không tải được " + url);
  return response.text();
}

function loadSkulpt() {
  if (!skulptReady) {
    skulptReady = (async () => {
      const dir = new URL("skulpt/", root);
      (0, eval)(await loadText(new URL("skulpt.min.js", dir)));
      (0, eval)(await loadText(new URL("skulpt-stdlib.js", dir)));
    })();
  }
  return skulptReady;
}

function loadJscpp() {
  if (!jscppReady) {
    jscppReady = (async () => {
      (0, eval)(await loadText(new URL("jscpp/JSCPP.es5.min.js", root)));
    })();
  }
  return jscppReady;
}

function readSkulpt(name) {
  const files = self.Sk && self.Sk.builtinFiles && self.Sk.builtinFiles.files;
  if (!files || files[name] === undefined) throw new Error("File not found: " + name);
  return files[name];
}

function prepareJscpp(language, source) {
  if (language === "cpp") {
    return source
      .replace(/#include\s*<bits\/stdc\+\+\.h>/g, "#include <iostream>\n#include <string>\n#include <vector>\n#include <algorithm>\n#include <cmath>\n#include <cstdio>\n#include <cstdlib>\n#include <cstring>\n")
      .replace(/ios::sync_with_stdio\s*\([^)]*\)\s*;/g, "")
      .replace(/cin\.tie\s*\([^)]*\)\s*;/g, "");
  }
  return source
    .replace(/#include\s*<stdio\.h>/g, "#include <cstdio>\nusing namespace std;")
    .replace(/#include\s*<stdlib\.h>/g, "#include <cstdlib>")
    .replace(/#include\s*<string\.h>/g, "#include <cstring>")
    .replace(/#include\s*<math\.h>/g, "#include <cmath>")
    .replace(/int\s+main\s*\(\s*void\s*\)/g, "int main()");
}

async function handle(data) {
  if (data.type === "warmup") {
    try {
      if (data.language === "python") await loadSkulpt();
      else await loadJscpp();
      self.postMessage({ type: "status", status: "warm" });
    } catch (error) {
      self.postMessage({ type: "status", status: "warm-failed" });
    }
    return;
  }
  if (data.type !== "run") return;
  const language = data.language;
  const started = performance.now();
  try {
    self.postMessage({ type: "status", status: "ready" });
    if (language === "python") {
      await loadSkulpt();
      let output = "";
      const lines = String(data.stdin || "").split("\n");
      let cursor = 0;
      self.Sk.configure({
        output: (text) => { output += text; },
        read: readSkulpt,
        __future__: self.Sk.python3,
        inputfun: () => (cursor < lines.length ? lines[cursor++] : ""),
        inputfunTakesPrompt: true,
        execLimit: Math.max(Number(data.timeLimitMs) || 2000, 1000)
      });
      const moduleName = "<student-" + Date.now() + "-" + Math.random().toString(16).slice(2) + ">";
      await self.Sk.misceval.asyncToPromise(() => self.Sk.importMainWithBody(moduleName, false, String(data.source || ""), true));
      self.postMessage({ type: "result", token: data.token, ok: true, stdout: output, stderr: "", engine: "Skulpt", failure: "", compileMs: 0, runMs: performance.now() - started, memoryBytes: 0 });
      return;
    }
    await loadJscpp();
    let output = "";
    const exitCode = self.JSCPP.run(prepareJscpp(language, String(data.source || "")), String(data.stdin || ""), {
      stdio: { write: (text) => { output += text; } }
    });
    self.postMessage({
      type: "result",
      token: data.token,
      ok: exitCode === 0,
      stdout: output,
      stderr: exitCode ? "Chương trình kết thúc với mã " + exitCode : "",
      engine: "JSCPP",
      failure: "",
      compileMs: 0,
      runMs: performance.now() - started,
      memoryBytes: 0
    });
  } catch (error) {
    const message = error && error.message ? error.message : String(error);
    self.postMessage({
      type: "result",
      token: data.token,
      ok: false,
      stdout: "",
      stderr: message,
      engine: language === "python" ? "Skulpt" : "JSCPP",
      failure: /Không tải được|JSCPP|Skulpt|Unexpected token/.test(message) ? "engine" : "program",
      compileMs: 0,
      runMs: performance.now() - started,
      memoryBytes: 0
    });
  }
}

let tail = Promise.resolve();

self.onmessage = (event) => {
  const message = event.data || {};
  const job = {
    type: message.type,
    language: message.language,
    source: message.source,
    stdin: message.stdin,
    timeLimitMs: message.timeLimitMs,
    token: message.token
  };
  tail = tail.then(() => handle(job));
};
