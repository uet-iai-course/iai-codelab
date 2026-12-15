const cfg = window.VNU_CONFIG || {};
const DIFF_LABEL = { easy: "Dễ", medium: "Trung bình", hard: "Khó", expert: "Rất khó" };
const DIFF_RANK = { easy: 1, medium: 2, hard: 3, expert: 4 };
const MODES = { python: "python", cpp: "text/x-c++src", c: "text/x-csrc", java: "text/x-java" };
const TEMPLATES = {
  python: "import sys\n\ndata = sys.stdin.read().split()\n# data[0] là token đầu tiên\n",
  cpp: "#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    return 0;\n}\n",
  c: "#include <stdio.h>\n\nint main(void) {\n\n    return 0;\n}\n",
  java: "import java.io.*;\nimport java.util.*;\n\npublic class Main {\n    public static void main(String[] args) throws Exception {\n        Scanner sc = new Scanner(System.in);\n\n    }\n}\n"
};

const state = {
  catalog: [],
  solved: new Map(),
  profile: null,
  token: sessionStorage.getItem("vnu_token") || "",
  route: { name: "problems" },
  query: "",
  difficulty: "all",
  tag: "all",
  status: "all",
  sort: "id",
  page: 1,
  pageSize: 25,
  problem: null,
  language: localStorage.getItem("vnu_lang") || "python",
  editor: null,
  busy: false
};

function el(tag, attrs, children) {
  const node = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([key, value]) => {
    if (value == null || value === false) return;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key === "html") node.innerHTML = value;
    else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2).toLowerCase(), value);
    else node.setAttribute(key, value);
  });
  (children || []).forEach((child) => node.append(child instanceof Node ? child : document.createTextNode(String(child))));
  return node;
}

function fold(value) {
  return String(value || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function toast(message) {
  const holder = document.getElementById("toasts");
  const node = el("div", { class: "toast", text: message });
  holder.append(node);
  setTimeout(() => node.remove(), 4200);
}

function parseJwt(token) {
  const part = token.split(".")[1];
  const json = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
  return JSON.parse(json);
}

function tokenAlive(token) {
  try {
    const payload = parseJwt(token);
    return payload.exp * 1000 > Date.now() + 15000;
  } catch (error) {
    return false;
  }
}

async function api(body) {
  if (!cfg.GAS_URL) throw new Error("Chưa cấu hình GAS_URL trong config.js.");
  const response = await fetch(cfg.GAS_URL, {
    method: "POST",
    redirect: "follow",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(body)
  });
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); }
  catch (error) { throw new Error("Máy chủ không trả JSON."); }
  if (!data.ok) {
    if (data.error === "auth" || data.error === "domain") logout(false);
    throw new Error(data.message || "Lỗi máy chủ");
  }
  return data;
}

function setRoute(name, id) {
  location.hash = id ? `#/${name}/${id}` : `#/${name}`;
}

function readRoute() {
  const parts = (location.hash || "#/problems").replace(/^#\/?/, "").split("/").filter(Boolean);
  if (parts[0] === "problem" && parts[1]) return { name: "problem", id: parts[1] };
  if (parts[0] === "rank" || parts[0] === "history" || parts[0] === "guide") return { name: parts[0] };
  return { name: "problems" };
}

function markNav() {
  const current = state.route.name === "problem" ? "problems" : state.route.name;
  document.querySelectorAll("[data-route]").forEach((link) => {
    link.classList.toggle("active", link.dataset.route === current);
  });
  document.body.classList.toggle("is-problem", state.route.name === "problem");
}

function renderAccount() {
  const box = document.getElementById("accountBox");
  box.replaceChildren();
  if (state.profile) {
    const initial = (state.profile.name || "?").trim().charAt(0).toUpperCase();
    const face = state.profile.picture
      ? el("img", { class: "avatar", src: state.profile.picture, alt: "" })
      : el("span", { class: "avatar-fallback", text: initial });
    box.append(
      el("div", { class: "who" }, [face, el("span", { text: state.profile.name || state.profile.email })]),
      el("button", { class: "btn btn-danger", type: "button", text: "Thoát", onclick: () => logout(true) })
    );
    return;
  }
  const slot = el("div", { id: "googleSlot" });
  box.append(slot);
  if (!cfg.GOOGLE_CLIENT_ID) {
    box.append(el("span", { class: "id", text: "Chưa có Client ID" }));
    return;
  }
  if (window.google && google.accounts && google.accounts.id) {
    google.accounts.id.renderButton(slot, {
      theme: "outline",
      size: "medium",
      shape: "pill",
      text: "signin_with",
      locale: "vi",
      width: 220
    });
  }
}

function logout(manual) {
  state.token = "";
  state.profile = null;
  state.solved = new Map();
  sessionStorage.removeItem("vnu_token");
  renderAccount();
  if (manual) toast("Đã thoát.");
  render();
}

function acceptCredential(response) {
  const domain = String(cfg.ALLOWED_DOMAIN || "vnu.edu.vn").toLowerCase();
  let payload;
  try { payload = parseJwt(response.credential); }
  catch (error) { toast("Không đọc được đăng nhập Google."); return; }
  const email = String(payload.email || "").toLowerCase();
  if (!email.endsWith("@" + domain) || payload.email_verified === false) {
    toast("Chỉ tài khoản @" + domain + " mới được vào hệ thống.");
    return;
  }
  state.token = response.credential;
  sessionStorage.setItem("vnu_token", state.token);
  state.profile = { email, name: payload.name || email, picture: payload.picture || "" };
  renderAccount();
  refreshMe();
}

function setupAuth() {
  if (!cfg.GOOGLE_CLIENT_ID || !window.google) return;
  google.accounts.id.initialize({
    client_id: cfg.GOOGLE_CLIENT_ID,
    callback: acceptCredential,
    auto_select: false,
    hd: cfg.ALLOWED_DOMAIN || "vnu.edu.vn",
    cancel_on_tap_outside: true
  });
  renderAccount();
}

window.startVnuAuth = setupAuth;

async function refreshMe() {
  if (!state.token || !cfg.GAS_URL) return;
  try {
    const data = await api({ action: "me", idToken: state.token });
    state.profile = { email: data.email, name: data.name, picture: data.picture || "" };
    state.solved = new Map((data.solved || []).map((item) => [item.problemId, item]));
    renderAccount();
    render();
  } catch (error) {
    toast(error.message);
  }
}

function showBanner() {
  const host = document.getElementById("banner");
  host.replaceChildren();
  if (!cfg.GAS_URL || !cfg.GOOGLE_CLIENT_ID) {
    host.append(el("div", {
      class: "banner",
      text: "Chưa cấu hình GAS_URL hoặc GOOGLE_CLIENT_ID trong config.js. Bạn vẫn xem được đề và ví dụ. Nút Precheck và Check sẽ hoạt động sau khi gắn Apps Script và GitHub Actions."
    }));
  }
}

function solvedOf(id) {
  const row = state.solved.get(id);
  return !!(row && row.solvedAt);
}

function filteredProblems() {
  const query = fold(state.query.trim());
  let rows = state.catalog.filter((problem) => {
    if (state.difficulty !== "all" && problem.difficulty !== state.difficulty) return false;
    if (state.tag !== "all" && !(problem.tags || []).includes(state.tag)) return false;
    if (state.status === "ac" && !solvedOf(problem.id)) return false;
    if (state.status === "todo" && solvedOf(problem.id)) return false;
    if (!query) return true;
    const hay = fold([problem.id, problem.title, ...(problem.tags || [])].join(" "));
    return hay.includes(query);
  });
  rows.sort((a, b) => {
    if (state.sort === "title") return a.title.localeCompare(b.title, "vi");
    if (state.sort === "points") return b.points - a.points || a.id.localeCompare(b.id);
    if (state.sort === "difficulty") return (DIFF_RANK[a.difficulty] || 9) - (DIFF_RANK[b.difficulty] || 9) || a.id.localeCompare(b.id);
    return a.id.localeCompare(b.id);
  });
  return rows;
}

function crumbs(items) {
  const parts = [];
  items.forEach((item, index) => {
    if (index) parts.push(el("span", { class: "crumb-sep", "aria-hidden": "true", text: "/" }));
    parts.push(item.href ? el("a", { href: item.href, text: item.text }) : el("span", { text: item.text }));
  });
  return el("nav", { class: "crumbs", "aria-label": "Đường dẫn" }, parts);
}

function renderProblems() {
  const rows = filteredProblems();
  const pages = Math.max(1, Math.ceil(rows.length / state.pageSize));
  if (state.page > pages) state.page = pages;
  const start = (state.page - 1) * state.pageSize;
  const pageRows = rows.slice(start, start + state.pageSize);
  const tags = [...new Set(state.catalog.flatMap((problem) => problem.tags || []))].sort((a, b) => a.localeCompare(b, "vi"));
  const solvedCount = state.catalog.filter((problem) => solvedOf(problem.id)).length;
  const view = document.getElementById("view");
  const list = el("div", { class: "ic-panel" }, [
    el("div", { class: "ig-header" }, [
      el("h2", { text: "Tất cả bài" }),
      el("span", { class: "ig-count", text: `${state.catalog.length} bài · ${state.profile ? solvedCount + " đã AC" : "chưa đăng nhập"}` })
    ]),
    ...(pageRows.length ? pageRows.map((problem) => el("a", { class: "ig-row", href: `#/problem/${problem.id}` }, [
      el("span", { class: solvedOf(problem.id) ? "ig-mark ac" : "ig-mark", title: solvedOf(problem.id) ? "Đã AC" : "Chưa AC" }),
      el("span", { class: "ig-main" }, [
        el("span", { class: "ig-title", text: problem.title }),
        el("span", { class: "ig-meta", text: `${problem.id} · ${problem.difficultyLabel || DIFF_LABEL[problem.difficulty] || ""}` })
      ]),
      el("span", { class: "ig-points", text: `${problem.points} điểm` })
    ])) : [el("div", { class: "empty", text: "Không có bài khớp bộ lọc." })])
  ]);
  view.replaceChildren(el("div", { class: "page" }, [
    crumbs([{ text: "IAI CodeLab", href: "#/problems" }, { text: "Bài tập" }]),
    el("h1", { class: "page-title", text: "Bài tập" }),
    el("p", { class: "lede", text: "Mỗi bài mở ra một câu hỏi CodeRunner. Precheck chạy ví dụ. Check chạy test được hiện và test ẩn. Test ẩn sai thì chỉ có một dòng chung, không có dữ liệu vào hay đáp án." }),
    el("div", { class: "ic-panel toolbar" }, [
      el("div", { class: "filters" }, [
        labeled("Tìm", el("input", { type: "search", value: state.query, placeholder: "Tên bài, mã, thẻ", oninput: (event) => { state.query = event.target.value; state.page = 1; renderProblems(); } })),
        labeled("Độ khó", selectValue(state.difficulty, [["all", "Tất cả"], ["easy", "Dễ"], ["medium", "Trung bình"], ["hard", "Khó"], ["expert", "Rất khó"]], (value) => { state.difficulty = value; state.page = 1; renderProblems(); })),
        labeled("Thẻ", selectValue(state.tag, [["all", "Tất cả"], ...tags.map((tag) => [tag, tag])], (value) => { state.tag = value; state.page = 1; renderProblems(); })),
        labeled("Sắp xếp", selectValue(state.sort, [["id", "Mã bài"], ["difficulty", "Độ khó"], ["points", "Điểm"], ["title", "Tên"]], (value) => { state.sort = value; renderProblems(); })),
        labeled("Trạng thái", selectValue(state.status, [["all", "Tất cả"], ["todo", "Chưa AC"], ["ac", "Đã AC"]], (value) => {
          if (value !== "all" && !state.profile) {
            toast("Đăng nhập để lọc theo trạng thái.");
            state.status = "all";
            renderProblems();
            return;
          }
          state.status = value; state.page = 1; renderProblems();
        }))
      ])
    ]),
    list,
    el("div", { class: "pager" }, [
      el("span", { text: `Trang ${state.page} / ${pages} · ${rows.length} bài` }),
      el("div", { class: "pager-actions" }, [
        el("button", { class: "btn", type: "button", text: "Trước", disabled: state.page === 1, onclick: () => { state.page -= 1; renderProblems(); } }),
        el("button", { class: "btn", type: "button", text: "Sau", disabled: state.page === pages, onclick: () => { state.page += 1; renderProblems(); } })
      ])
    ])
  ]));
}

function labeled(caption, control) {
  return el("label", { class: "field" }, [caption, control]);
}

function selectValue(current, options, onChange) {
  const node = el("select", { onchange: (event) => onChange(event.target.value) }, options.map(([value, label]) => {
    const option = el("option", { value, text: label });
    if (value === current) option.selected = true;
    return option;
  }));
  return node;
}

async function renderProblem() {
  saveDraft();
  const view = document.getElementById("view");
  view.replaceChildren(el("div", { class: "page" }, [el("p", { text: "Đang mở đề…" })]));
  let problem = state.problem && state.problem.id === state.route.id ? state.problem : null;
  if (!problem) {
    try {
      const response = await fetch(`problems/${state.route.id}/problem.json`);
      if (!response.ok) throw new Error("Không tìm thấy bài.");
      problem = await response.json();
      state.problem = problem;
    } catch (error) {
      view.replaceChildren(el("div", { class: "page" }, [el("h1", { text: "Không thấy bài" }), el("p", { text: error.message })]));
      return;
    }
  }
  if (state.route.name !== "problem" || state.route.id !== problem.id) return;
  if (!MODES[state.language]) state.language = "python";
  const index = state.catalog.findIndex((item) => item.id === problem.id);
  const previous = index > 0 ? state.catalog[index - 1] : null;
  const next = index >= 0 && index < state.catalog.length - 1 ? state.catalog[index + 1] : null;
  const examples = problem.examples || [];
  view.replaceChildren(el("div", { class: "qpage page" }, [
    crumbs([{ text: "IAI CodeLab", href: "#/problems" }, { text: "Bài tập", href: "#/problems" }, { text: problem.title }]),
    el("h1", { class: "page-title", text: problem.title }),
    el("div", { class: "qmeta" }, [
      el("span", { class: "pill", text: problem.id }),
      el("span", { class: "pill", text: "C · C++ · Python · Java" }),
      el("span", { class: "pill", text: `${problem.points} điểm` })
    ]),
    el("section", { class: "qpanel" }, [
      statementBlock(problem.statementHtml || ""),
      examples.length ? el("p", { class: "example-label" }, [el("strong", { text: "For example:" })]) : el("span"),
      examples.length ? exampleTable(examples) : el("span"),
      el("div", { class: "answer-row" }, [
        el("div", { class: "answer-label", text: "Answer:" }),
        el("select", { id: "langPick", "aria-label": "Ngôn ngữ", onchange: onLanguage }, [
          option("c", "C"),
          option("cpp", "C++"),
          option("python", "Python"),
          option("java", "Java")
        ]),
        el("button", { class: "linkish", type: "button", text: "Đặt lại khung", onclick: resetTemplate })
      ]),
      el("div", { id: "editorHost", class: "editor-box" }),
      el("div", { class: "qactions" }, [
        el("button", { class: "cr-btn", type: "button", id: "precheckBtn", text: "Precheck", onclick: () => submitCode("precheck") }),
        el("button", { class: "cr-btn", type: "button", id: "checkBtn", text: "Check", onclick: () => submitCode("submit") })
      ])
    ]),
    el("div", { id: "resultPanel", class: "result-slot" }),
    problem.attribution ? el("p", { class: "credit", text: problem.attribution }) : el("span"),
    el("div", { class: "qnav" }, [
      previous ? el("a", { href: `#/problem/${previous.id}`, text: `← ${previous.title}` }) : el("span", { text: "" }),
      next ? el("a", { href: `#/problem/${next.id}`, text: `${next.title} →` }) : el("span", { text: "" })
    ])
  ]));
  mountEditor(problem.id);
  const pick = document.getElementById("langPick");
  if (pick) pick.value = state.language;
}

function statementBlock(html) {
  const node = document.createElement("div");
  node.className = "qtext";
  node.innerHTML = html || "";
  node.querySelectorAll("script,style,iframe,object,link").forEach((item) => item.remove());
  node.querySelectorAll("*").forEach((item) => {
    [...item.attributes].forEach((attr) => {
      if (attr.name.toLowerCase().startsWith("on")) item.removeAttribute(attr.name);
    });
  });
  return node;
}

function exampleTable(examples) {
  return el("table", { class: "ex" }, [
    el("thead", {}, [el("tr", {}, [el("th", { text: "Test" }), el("th", { text: "Result" })])]),
    el("tbody", {}, examples.map((sample) => el("tr", {}, [
      el("td", {}, [el("pre", { text: sample.test || "" })]),
      el("td", {}, [el("pre", { text: sample.result || "" })])
    ])))
  ]);
}

function option(value, label) {
  const node = el("option", { value, text: label });
  return node;
}

function section(title, body) {
  return el("section", { class: "block" }, [el("h2", { text: title }), body]);
}

function renderSample(sample, index) {
  return el("article", { class: "sample" }, [
    el("header", {}, [el("span", { text: `Ví dụ ${index + 1}` })]),
    el("div", { class: "io" }, [
      ioBlock("Đầu vào", sample.input),
      ioBlock("Đầu ra", sample.output)
    ]),
    sample.explanation ? el("div", { class: "explain", text: sample.explanation }) : el("span")
  ]);
}

function ioBlock(title, value) {
  return el("div", {}, [
    el("header", {}, [
      el("span", { text: title }),
      el("button", { class: "btn", type: "button", text: "Chép", onclick: () => copyText(value || "") })
    ]),
    el("pre", { text: value || "" })
  ]);
}

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    toast("Đã chép.");
  } catch (error) {
    toast("Trình duyệt không cho chép tự động.");
  }
}

function mountEditor(problemId) {
  const host = document.getElementById("editorHost");
  if (!host || !window.CodeMirror) return;
  const draft = sessionStorage.getItem(draftKey(problemId, state.language));
  const starter = TEMPLATES[state.language] || "";
  state.editor = CodeMirror(host, {
    value: draft != null ? draft : starter,
    mode: MODES[state.language] || "python",
    lineNumbers: true,
    indentUnit: 4,
    tabSize: 4,
    indentWithTabs: false,
    matchBrackets: true,
    autoCloseBrackets: true,
    lineWrapping: true
  });
  state.editor.setSize("100%", "100%");
  state.editor.on("keydown", (_, event) => {
    if (event.ctrlKey && event.key === "Enter" && event.shiftKey) {
      event.preventDefault();
      submitCode("precheck");
    } else if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      submitCode("submit");
    }
  });
}

function draftKey(id, language) {
  return `draft:${id}:${language}`;
}

function saveDraft() {
  if (!state.editor || !state.problem) return;
  sessionStorage.setItem(draftKey(state.problem.id, state.language), state.editor.getValue());
}

function onLanguage(event) {
  saveDraft();
  state.language = event.target.value;
  localStorage.setItem("vnu_lang", state.language);
  if (!state.editor) return;
  const draft = sessionStorage.getItem(draftKey(state.problem.id, state.language));
  state.editor.setOption("mode", MODES[state.language]);
  state.editor.setValue(draft != null ? draft : (TEMPLATES[state.language] || ""));
}

function resetTemplate() {
  if (!state.editor || !state.problem) return;
  state.editor.setValue(TEMPLATES[state.language] || "");
  saveDraft();
}

function requireLogin() {
  if (!cfg.GAS_URL || !cfg.GOOGLE_CLIENT_ID) {
    toast("Hãy điền GAS_URL và GOOGLE_CLIENT_ID trước.");
    return false;
  }
  if (!state.token || !tokenAlive(state.token)) {
    toast("Hãy đăng nhập bằng tài khoản @" + (cfg.ALLOWED_DOMAIN || "vnu.edu.vn") + ".");
    state.token = "";
    sessionStorage.removeItem("vnu_token");
    state.profile = null;
    renderAccount();
    return false;
  }
  return true;
}

async function submitCode(mode) {
  if (state.busy || !requireLogin()) return;
  const source = state.editor ? state.editor.getValue() : "";
  if (!source.trim()) { toast("Hãy viết mã trước."); return; }
  state.busy = true;
  setBusy(true);
  const panel = document.getElementById("resultPanel");
  panel.replaceChildren(el("div", { class: "cr-result busy" }, [
    el("h3", { text: mode === "submit" ? "Check" : "Precheck" }),
    el("p", { text: "Đã gửi GitHub Actions. Lần chạy đầu có thể mất vài phút vì runner cần nạp môi trường C++, Java và Python." })
  ]));
  try {
    const queued = await api({
      action: "submit",
      idToken: state.token,
      problemId: state.problem.id,
      language: state.language,
      mode,
      source
    });
    const result = await poll(queued.submissionId);
    renderResult(result, mode);
    if (mode === "submit") refreshMe();
  } catch (error) {
    panel.replaceChildren(el("div", { class: "cr-result fail" }, [
      el("h3", { text: "Không chấm được" }),
      el("p", { text: error.message })
    ]));
  } finally {
    state.busy = false;
    setBusy(false);
  }
}

function setBusy(busy) {
  ["precheckBtn", "checkBtn"].forEach((id) => {
    const button = document.getElementById(id);
    if (button) button.disabled = busy;
  });
}

async function poll(submissionId) {
  const started = Date.now();
  while (Date.now() - started < 8 * 60 * 1000) {
    await wait(2500);
    const data = await api({ action: "status", idToken: state.token, submissionId });
    if (data.verdict && data.verdict !== "QUEUED") return data;
  }
  throw new Error("Hết thời gian chờ trên trang này. Mở Lịch sử sau ít phút để xem kết quả.");
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function renderResult(result, mode) {
  const panel = document.getElementById("resultPanel");
  const rows = result.publicReport || [];
  const passed = result.verdict === "AC";
  const precheck = mode !== "submit";
  const kind = precheck ? "precheck" : (passed ? "pass" : "fail");
  const marks = state.problem && state.problem.marks ? Number(state.problem.marks) : 1;
  const children = [];
  if (precheck) children.push(el("h3", { text: "Pre-check only" }));
  if (result.compileLog) children.push(el("pre", { class: "compile-log", text: result.compileLog }));
  if (rows.length) {
    children.push(el("table", { class: "result-table" }, [
      el("thead", {}, [el("tr", {}, [
        el("th", { text: "" }),
        el("th", { text: "Test" }),
        el("th", { text: "Expected" }),
        el("th", { text: "Got" }),
        el("th", { text: "" })
      ])]),
      el("tbody", {}, rows.map((row) => el("tr", {}, [
        el("td", { class: row.ok ? "tick yes" : "tick no", text: row.ok ? "✓" : "✗" }),
        el("td", {}, [el("pre", { text: row.hidden ? "Hidden test" : (row.test || "") })]),
        el("td", {}, [el("pre", { text: row.hidden ? "" : (row.expected || "") })]),
        el("td", {}, [el("pre", { text: row.hidden ? "" : (row.got || "") })]),
        el("td", { class: row.ok ? "tick yes" : "tick no", text: row.ok ? "✓" : "✗" })
      ])))
    ]));
  }
  if (passed && !precheck) children.push(el("p", { class: "mark-line", text: "Passed all tests! ✓" }));
  if (!passed && result.message) children.push(el("p", { class: "mark-line", text: result.message }));
  if (!precheck) {
    children.push(el("div", {}, [el("span", { class: passed ? "badge correct" : "badge incorrect", text: passed ? "Correct" : "Incorrect" })]));
    children.push(el("p", { class: "mark-line", text: `Marks for this submission: ${passed ? marks.toFixed(2) : "0.00"}/${marks.toFixed(2)}.` }));
  }
  panel.replaceChildren(el("div", { class: `cr-result ${kind}` }, children));
}

async function renderRank() {
  const view = document.getElementById("view");
  if (!requireLogin()) {
    view.replaceChildren(el("div", { class: "page" }, [crumbs([{ text: "IAI CodeLab", href: "#/problems" }, { text: "Bảng xếp hạng" }]), el("h1", { text: "Bảng xếp hạng" }), el("p", { text: "Đăng nhập bằng tài khoản được cấp để xem bảng." })]));
    return;
  }
  view.replaceChildren(el("div", { class: "page" }, [el("h1", { text: "Đang tải bảng xếp hạng…" })]));
  try {
    const data = await api({ action: "leaderboard", idToken: state.token });
    const rows = data.rows || [];
    const podium = rows.slice(0, 3);
    view.replaceChildren(el("div", { class: "page" }, [
      crumbs([{ text: "IAI CodeLab", href: "#/problems" }, { text: "Bảng xếp hạng" }]),
      el("div", { class: "hero" }, [
        el("div", {}, [
          el("h1", { text: "Bảng xếp hạng" }),
          el("p", { class: "lede", text: "Xếp theo tổng điểm các bài đã AC, rồi đến số bài, số lần nộp ít hơn, và thời điểm AC sớm hơn. Chỉ tài khoản đúng miền mới có mặt ở đây." })
        ])
      ]),
      el("div", { class: "podium" }, podium.map((row, index) => el("article", {}, [
        el("p", { class: "place", text: String(index + 1) }),
        el("h3", { text: row.name }),
        el("p", { text: `${row.points} điểm · ${row.solved} bài · ${row.attempts} lần nộp` })
      ]))),
      rows.length ? el("div", { class: "rank-table" }, [el("table", {}, [
        el("thead", {}, [el("tr", {}, ["Hạng", "Sinh viên", "Điểm", "Bài AC", "Lần nộp", "AC gần nhất"].map((label) => el("th", { text: label })))]),
        el("tbody", {}, rows.map((row, index) => el("tr", {}, [
          el("td", { text: String(index + 1) }),
          el("td", { text: row.name }),
          el("td", { text: String(row.points) }),
          el("td", { text: String(row.solved) }),
          el("td", { text: String(row.attempts) }),
          el("td", { text: row.lastAt ? new Date(row.lastAt).toLocaleString("vi-VN") : "" })
        ])))
      ])]) : el("div", { class: "card empty", text: "Chưa có bài AC nào." })
    ]));
  } catch (error) {
    view.replaceChildren(el("div", { class: "page" }, [el("h1", { text: "Bảng xếp hạng" }), el("p", { text: error.message })]));
  }
}

async function renderHistory() {
  const view = document.getElementById("view");
  if (!requireLogin()) {
    view.replaceChildren(el("div", { class: "page" }, [crumbs([{ text: "IAI CodeLab", href: "#/problems" }, { text: "Lịch sử" }]), el("h1", { text: "Lịch sử" }), el("p", { text: "Đăng nhập để xem các lượt nộp của bạn." })]));
    return;
  }
  view.replaceChildren(el("div", { class: "page" }, [el("p", { text: "Đang tải lịch sử…" })]));
  try {
    const data = await api({ action: "history", idToken: state.token });
    const items = data.items || [];
    view.replaceChildren(el("div", { class: "page" }, [
      crumbs([{ text: "IAI CodeLab", href: "#/problems" }, { text: "Lịch sử" }]),
      el("h1", { text: "Lịch sử nộp" }),
      items.length ? el("div", { class: "table-wrap" }, [el("table", {}, [
        el("thead", {}, [el("tr", {}, ["Thời điểm", "Bài", "Ngôn ngữ", "Loại", "Kết quả", ""].map((label) => el("th", { text: label })))]),
        el("tbody", {}, items.map((item) => el("tr", {}, [
          el("td", { text: item.createdAt ? new Date(item.createdAt).toLocaleString("vi-VN") : "" }),
          el("td", {}, [el("a", { href: `#/problem/${item.problemId}`, text: item.problemId })]),
          el("td", { text: item.language }),
          el("td", { text: item.mode === "submit" ? "Check" : "Precheck" }),
          el("td", { class: item.verdict === "AC" ? "ok" : "bad", text: item.verdict || "" }),
          el("td", {}, [el("button", { class: "btn", type: "button", text: "Mở lại mã", onclick: () => reopen(item) })])
        ])))
      ])]) : el("div", { class: "card empty", text: "Chưa có lượt nào." })
    ]));
  } catch (error) {
    view.replaceChildren(el("div", { class: "page" }, [el("h1", { text: "Lịch sử" }), el("p", { text: error.message })]));
  }
}

function reopen(item) {
  state.language = item.language || state.language;
  localStorage.setItem("vnu_lang", state.language);
  sessionStorage.setItem(draftKey(item.problemId, state.language), item.source || "");
  setRoute("problem", item.problemId);
}

function renderGuide() {
  const view = document.getElementById("view");
  view.replaceChildren(el("div", { class: "page guide" }, [
    crumbs([{ text: "IAI CodeLab", href: "#/problems" }, { text: "Cách chấm" }]),
    el("h1", { class: "page-title", text: "Cách chấm" }),
    el("section", { class: "card" }, [
      el("h2", { text: "Precheck và Check" }),
      el("p", { text: "Precheck chỉ chạy các ví dụ trên đề. Bảng kết quả có sọc và dòng chữ Pre-check only. Lượt này không tính điểm." }),
      el("p", { text: "Check chạy mọi test được phép hiện, rồi mới chạy test ẩn. Đúng hết thì hiện Passed all tests và Correct. Sai test được hiện thì bảng có Expected và Got. Sai test ẩn thì chỉ thêm một dòng Hidden test, không có dữ liệu vào, đáp án hay số thứ tự." }),
      el("h2", { text: "Ngôn ngữ" }),
      el("ul", {}, [
        el("li", { text: "Mỗi bài nhận C, C++, Python hoặc Java. Chọn ngôn ngữ cạnh Answer. Máy chấm chạy đúng ngôn ngữ đó, đưa stdin vào và so stdout." }),
        el("li", { text: "Python 3, C11 và C++17. C++ dùng g++ -O2 -std=c++17. Bài hàm C++ được thêm bits/stdc++.h." }),
        el("li", { text: "Java 21. Bài chương trình dùng public class Main. Bài lớp học viên viết đúng tên lớp public trên đề." })
      ]),
      el("h2", { text: "Điểm và bảng xếp hạng" }),
      el("p", { text: "Mỗi bài AC một lần được cộng điểm theo độ khó. Nộp lại bài đã AC không cộng thêm điểm nhưng vẫn tính một lần nộp. Chạy thử không tính điểm và không tính lần nộp." })
    ]),
    el("section", { class: "card" }, [
      el("h2", { text: "Tài khoản" }),
      el("p", { text: "Đăng nhập Google. Apps Script kiểm tra lại token và chỉ nhận email đúng miền đã cấu hình, mặc định @vnu.edu.vn." }),
      el("h2", { text: "Giới hạn" }),
      el("ul", {}, [
        el("li", { text: "Tối đa 30000 ký tự mã nguồn mỗi lượt." }),
        el("li", { text: "Một lượt đang chấm tại một thời điểm." }),
        el("li", { text: "Precheck chỉ chạy ví dụ đã hiện input và output, tối đa 10 lần mỗi giờ." }),
        el("li", { text: "Check tối đa 5 lần mỗi giờ." }),
        el("li", { text: "Ctrl+Enter là Check. Ctrl+Shift+Enter là Precheck." })
      ]),
      el("h2", { text: "Vì sao test ẩn khó hơn ví dụ" }),
      el("p", { text: "Ví dụ giúp hiểu định dạng. Bộ ẩn thêm biên, giá trị trùng, số âm, chia hết, tràn số, và những trường hợp mà một cách làm chỉ khớp ví dụ sẽ cho kết quả khác. Đề viết rõ quy tắc. Cần đọc ràng buộc, không chỉ chỉnh mã cho đến khi ví dụ qua." })
    ])
  ]));
}

async function render() {
  saveDraft();
  state.editor = null;
  state.route = readRoute();
  markNav();
  if (state.route.name === "problem") return renderProblem();
  if (state.route.name === "rank") return renderRank();
  if (state.route.name === "history") return renderHistory();
  if (state.route.name === "guide") return renderGuide();
  renderProblems();
}

async function boot() {
  showBanner();
  renderAccount();
  if (state.token && !tokenAlive(state.token)) {
    state.token = "";
    sessionStorage.removeItem("vnu_token");
  } else if (state.token) {
    try {
      const payload = parseJwt(state.token);
      state.profile = { email: payload.email, name: payload.name || payload.email, picture: payload.picture || "" };
      renderAccount();
    } catch (error) {
      state.token = "";
    }
  }
  try {
    const response = await fetch("catalog.json");
    if (!response.ok) throw new Error("Thiếu catalog.json");
    const data = await response.json();
    state.catalog = data.problems || [];
  } catch (error) {
    state.catalog = [];
    toast("Chưa tải được catalog.json.");
  }
  window.addEventListener("hashchange", render);
  if (!location.hash) location.hash = "#/problems";
  render();
  if (state.token && cfg.GAS_URL) refreshMe();
}

boot();
