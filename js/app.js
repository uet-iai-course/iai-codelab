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
  token: localStorage.getItem("vnu_token") || sessionStorage.getItem("vnu_token") || "",
  route: { name: "problems" },
  query: "",
  difficulty: "all",
  tag: "all",
  status: "all",
  sort: "id",
  page: 1,
  pageSize: 25,
  solvesPage: 1,
  solvesRows: [],
  problem: null,
  language: localStorage.getItem("vnu_lang") || "python",
  editor: null,
  busy: false,
  grading: false,
  gradingTitle: "",
  livePanel: null,
  compilersReady: false,
  standing: null,
  viewGen: 0,
  letterKeys: 0,
  unfocus: 0,
  problemAway: false,
  statsProblem: ""
};

const SOURCE_LIMIT = 30000;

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

function decodeBase64Url(value) {
  const base64 = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

function readableName(value) {
  const text = String(value || "");
  if (!text || Array.from(text).some((char) => char.charCodeAt(0) > 255)) return text;
  try {
    const bytes = Uint8Array.from(text, (char) => char.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch (error) {
    return text;
  }
}

function parseJwt(token) {
  const part = String(token || "").split(".")[1] || "";
  return JSON.parse(decodeBase64Url(part));
}

function tokenAlive(token) {
  try {
    const payload = parseJwt(token);
    return payload.exp * 1000 > Date.now() + 15000;
  } catch (error) {
    return false;
  }
}

let refreshTimer = 0;
let refreshPromise = null;
let pendingRenew = null;

function tokenExp(token) {
  try { return parseJwt(token).exp * 1000; }
  catch (error) { return 0; }
}

function rememberedLogin() {
  return localStorage.getItem("vnu_seen") === "1" && localStorage.getItem("vnu_manual_out") !== "1";
}

function storeToken(token) {
  state.token = token || "";
  if (state.token) {
    localStorage.setItem("vnu_token", state.token);
    localStorage.setItem("vnu_seen", "1");
    localStorage.removeItem("vnu_manual_out");
    sessionStorage.removeItem("vnu_token");
    scheduleTokenRefresh();
    return;
  }
  localStorage.removeItem("vnu_token");
  sessionStorage.removeItem("vnu_token");
  clearTimeout(refreshTimer);
}

function scheduleTokenRefresh() {
  clearTimeout(refreshTimer);
  const exp = tokenExp(state.token);
  if (!exp) return;
  const delay = Math.max(10000, exp - Date.now() - 5 * 60 * 1000);
  refreshTimer = setTimeout(() => { renewToken(); }, delay);
}

function renewToken() {
  if (!rememberedLogin()) return Promise.resolve(false);
  if (!window.google || !google.accounts || !google.accounts.id) return Promise.resolve(false);
  if (refreshPromise) return refreshPromise;
  refreshPromise = new Promise((resolve) => {
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      pendingRenew = null;
      refreshPromise = null;
      resolve(Boolean(ok && state.token && tokenAlive(state.token)));
    };
    const timer = setTimeout(() => finish(false), 12000);
    pendingRenew = () => finish(true);
    try {
      google.accounts.id.prompt((notification) => {
        try {
          const reason = (notification.getDismissedReason && notification.getDismissedReason())
            || (notification.getSkippedReason && notification.getSkippedReason())
            || "";
          if (reason === "credential_returned" || reason === "auto_cancel") return;
          const ended = (notification.isNotDisplayed && notification.isNotDisplayed())
            || (notification.isSkippedMoment && notification.isSkippedMoment())
            || (notification.isDismissedMoment && notification.isDismissedMoment());
          if (ended) setTimeout(() => finish(false), 500);
        } catch (error) {
          finish(false);
        }
      });
    } catch (error) {
      finish(false);
    }
  });
  return refreshPromise;
}

async function ensureToken() {
  if (state.token && tokenAlive(state.token)) return true;
  await renewToken();
  return Boolean(state.token && tokenAlive(state.token));
}

function workerUrl() {
  return String(cfg.WORKER_URL || "").trim().replace(/\/+$/, "");
}

function workerReady() {
  return Boolean(workerUrl());
}

async function api(body, retried) {
  const url = workerUrl();
  if (!url) throw new Error("Chưa cấu hình WORKER_URL trong config.js.");
  if (!(await ensureToken())) {
    logout(false);
    throw new Error("Hãy đăng nhập bằng tài khoản @" + (cfg.ALLOWED_DOMAIN || "vnu.edu.vn") + ".");
  }
  const payload = Object.assign({}, body || {}, { idToken: state.token });
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload)
  });
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); }
  catch (error) { throw new Error("Máy chủ không trả JSON."); }
  if (!data.ok) {
    if (data.error === "auth" && !retried) {
      const renewed = await renewToken();
      if (renewed && tokenAlive(state.token)) return api(body, true);
    }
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
  if (parts[0] === "history") return { name: "rank" };
  if (parts[0] === "rank" || parts[0] === "guide") return { name: parts[0] };
  return { name: "problems" };
}

function markNav() {
  const current = state.route.name === "problem" ? "problems" : state.route.name;
  document.querySelectorAll("[data-route]").forEach((link) => {
    link.classList.toggle("active", link.dataset.route === current);
  });
  document.body.classList.toggle("is-problem", state.route.name === "problem");
}

function signedIn() {
  return !!(state.token && tokenAlive(state.token));
}

function paintLoginGate() {
  const app = document.querySelector(".ic-app");
  const open = !signedIn();
  document.body.classList.toggle("is-gated", open);
  if (app) {
    app.inert = open;
    if (open) app.setAttribute("aria-hidden", "true");
    else app.removeAttribute("aria-hidden");
  }
  let gate = document.getElementById("loginGate");
  if (!open) {
    if (gate) gate.remove();
    return;
  }
  if (!gate) {
    const domain = cfg.ALLOWED_DOMAIN || "vnu.edu.vn";
    gate = el("div", { id: "loginGate", class: "login-gate" }, [
      el("div", { class: "login-card", role: "dialog", "aria-modal": "true", "aria-labelledby": "loginTitle" }, [
        el("h2", { id: "loginTitle", text: "Đăng nhập" }),
        el("p", { text: "Hãy đăng nhập bằng tài khoản @" + domain + " để dùng IAI CodeLab." }),
        el("div", { class: "login-slot" })
      ])
    ]);
    document.body.append(gate);
  }
  const slot = gate.querySelector(".login-slot");
  if (!slot || slot.dataset.ready === "1") return;
  slot.replaceChildren();
  if (!cfg.GOOGLE_CLIENT_ID) {
    slot.append(el("p", { class: "login-note", text: "Chưa có Client ID trong config.js." }));
    return;
  }
  if (!(window.google && google.accounts && google.accounts.id)) {
    slot.append(el("p", { class: "login-note", text: "Đang tải nút đăng nhập Google…" }));
    return;
  }
  google.accounts.id.renderButton(slot, {
    theme: "outline",
    size: "large",
    shape: "pill",
    text: "signin_with",
    locale: "vi",
    width: 280
  });
  slot.dataset.ready = "1";
}

function renderAccount() {
  const box = document.getElementById("accountBox");
  box.replaceChildren();
  if (state.profile && signedIn()) {
    const shownName = readableName(state.profile.name || state.profile.email || "?");
    const initial = shownName.trim().charAt(0).toUpperCase();
    const face = state.profile.picture
      ? el("img", { class: "avatar", src: state.profile.picture, alt: "" })
      : el("span", { class: "avatar-fallback", text: initial });
    box.append(
      el("div", { class: "who" }, [
        face,
        el("span", { class: "who-text" }, [
          el("span", { text: shownName }),
          el("span", { class: "standing-mini", text: standingText(state.standing) })
        ])
      ]),
      el("button", { id: "logoutBtn", class: "btn btn-danger", type: "button", text: "Thoát", onclick: () => logout(true) })
    );
  } else {
    box.append(el("span", { class: "id", text: "Chưa đăng nhập" }));
  }
  paintLoginGate();
}

function logout(manual) {
  if (manual) {
    localStorage.setItem("vnu_manual_out", "1");
    if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect();
  }
  storeToken("");
  state.profile = null;
  state.standing = null;
  state.solved = new Map();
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
  const renewing = Boolean(pendingRenew);
  storeToken(response.credential);
  state.profile = { email, name: readableName(payload.name || email), picture: payload.picture || "" };
  if (pendingRenew) pendingRenew();
  renderAccount();
  if (renewing && (state.busy || state.editor)) return;
  refreshMe();
}

function setupAuth() {
  if (!cfg.GOOGLE_CLIENT_ID || !window.google) return;
  google.accounts.id.initialize({
    client_id: cfg.GOOGLE_CLIENT_ID,
    callback: acceptCredential,
    auto_select: true,
    hd: cfg.ALLOWED_DOMAIN || "vnu.edu.vn",
    cancel_on_tap_outside: true,
    itp_support: true
  });
  renderAccount();
  if (!state.token || !tokenAlive(state.token) || tokenExp(state.token) - Date.now() < 5 * 60 * 1000) renewToken();
  else scheduleTokenRefresh();
}

window.startVnuAuth = setupAuth;

async function refreshMe() {
  if (!state.token || !tokenAlive(state.token) || !workerReady()) return;
  try {
    const data = await api({ action: "me", idToken: state.token });
    state.profile = { email: data.email, name: readableName(data.name), picture: data.picture || "" };
    state.solved = new Map((data.solved || []).map((item) => [item.problemId, item]));
    if (data.standing) state.standing = data.standing;
    renderAccount();
    if (state.busy || (state.route && state.route.name === "problem")) {
      if (state.problem) paintProgress(state.problem.id);
      return;
    }
    render();
  } catch (error) {
    toast(error.message);
  }
}

function showBanner() {
  const host = document.getElementById("banner");
  host.replaceChildren();
  if (!workerReady() || !cfg.GOOGLE_CLIENT_ID) {
    host.append(el("div", {
      class: "banner",
      text: "Chưa cấu hình WORKER_URL hoặc GOOGLE_CLIENT_ID trong config.js. Precheck vẫn chạy test công khai trên trình duyệt. Check và Submit cần Cloudflare Worker."
    }));
  }
}

function solvedOf(id) {
  const row = state.solved.get(id);
  return !!(row && row.solvedAt);
}

const TRIED_KEY = "publicTried:v1";

function readTried() {
  try {
    const data = JSON.parse(localStorage.getItem(TRIED_KEY) || "{}");
    if (!data || typeof data !== "object" || Array.isArray(data)) return {};
    return data;
  } catch (error) {
    return {};
  }
}

function markTried(problemId) {
  if (!problemId) return;
  const data = readTried();
  if (!data[problemId]) {
    data[problemId] = Date.now();
    try { localStorage.setItem(TRIED_KEY, JSON.stringify(data)); } catch (error) { /* bản nháp đã báo khi bộ nhớ đầy */ }
  }
  paintProgress(problemId);
}

function progressOf(id) {
  const row = state.solved.get(id);
  const submitted = !!(row && (Number(row.attempts) > 0 || row.solvedAt));
  if (submitted && row.solvedAt) {
    return { level: "full", label: "Submit đúng 100%", title: "Đã Submit đúng toàn bộ test." };
  }
  if (submitted) {
    const score = Number(row.score);
    const value = Number.isFinite(score) ? Math.max(0, Math.min(100, Math.round(score))) : 0;
    if (value >= 100) {
      return { level: "mid", label: "Submit · trung bình", title: "Đã Submit. Đúng hết test công khai, chưa đúng 100%." };
    }
    if (value >= 50) {
      return { level: "mid", label: "Submit · trung bình", title: `Đã Submit. ${value}% test công khai đúng.` };
    }
    return { level: "low", label: "Submit · thấp", title: `Đã Submit. ${value}% test công khai đúng.` };
  }
  if (readTried()[id]) {
    return { level: "tried", label: "Đã chạy thử", title: "Đã chạy thử test công khai trên máy này." };
  }
  return { level: "", label: "", title: "Chưa chạy thử" };
}

function paintProgress(problemId) {
  const progress = progressOf(problemId);
  document.querySelectorAll("[data-progress]").forEach((node) => {
    if (node.getAttribute("data-progress") !== problemId) return;
    node.className = progress.level ? `pill progress ${progress.level}` : "pill progress none";
    node.textContent = progress.label;
    node.title = progress.title;
  });
}

function progressPill(id) {
  const progress = progressOf(id);
  return el("span", {
    class: progress.level ? `pill progress ${progress.level}` : "pill progress none",
    "data-progress": id,
    title: progress.title,
    text: progress.label
  });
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
  const counts = { full: 0, mid: 0, low: 0, tried: 0 };
  state.catalog.forEach((problem) => {
    const level = progressOf(problem.id).level;
    if (counts[level] != null) counts[level] += 1;
  });
  const countBits = [`${state.catalog.length} bài`];
  if (state.profile) countBits.push(`${counts.full} đúng 100%`, `${counts.mid} trung bình`, `${counts.low} thấp`);
  else countBits.push("chưa đăng nhập");
  if (counts.tried) countBits.push(`${counts.tried} đã chạy thử`);
  const view = document.getElementById("view");
  const list = el("div", { id: "problemList", class: "ic-panel" }, [
    el("div", { class: "ig-header" }, [
      el("h2", { text: "Tất cả bài" }),
      el("span", { class: "ig-count", text: countBits.join(" · ") })
    ]),
    el("div", { class: "ig-legend" }, [
      ["tried", "Xám: đã chạy thử test công khai"],
      ["low", "Đỏ: Submit dưới 50%"],
      ["mid", "Vàng: Submit từ 50% đến dưới 100%"],
      ["full", "Xanh: Submit đúng 100%"]
    ].map(([level, text]) => el("span", { class: "ig-legend-item" }, [
      el("span", { class: `ig-mark ${level}`, "aria-hidden": "true" }),
      el("span", { text })
    ]))),
    ...(pageRows.length ? pageRows.map((problem) => {
      const progress = progressOf(problem.id);
      return el("a", { class: progress.level ? `ig-row ${progress.level}` : "ig-row", href: `#/problem/${problem.id}` }, [
        el("span", { class: progress.level ? `ig-mark ${progress.level}` : "ig-mark", title: progress.title }),
        el("span", { class: "ig-main" }, [
          el("span", { class: "ig-title", text: problem.title }),
          el("span", { class: "ig-meta", text: `${problem.id} · ${problem.difficultyLabel || DIFF_LABEL[problem.difficulty] || ""}` })
        ]),
        el("span", { class: "ig-points", text: `${problem.points} điểm` })
      ]);
    }) : [el("div", { class: "empty", text: "Không có bài khớp bộ lọc." })])
  ]);
  const pager = problemPager(state.page, pages, rows.length);
  const search = document.getElementById("problemSearch");
  if (search && document.activeElement === search) {
    const currentList = document.getElementById("problemList");
    const currentPager = document.getElementById("problemPager");
    if (currentList && currentPager) {
      currentList.replaceWith(list);
      currentPager.replaceWith(pager);
      return;
    }
  }
  view.replaceChildren(el("div", { class: "page" }, [
    crumbs([{ text: "IAI CodeLab", href: "#/problems" }, { text: "Bài tập" }]),
    el("h1", { class: "page-title", text: "Bài tập" }),
    el("p", { class: "lede", text: "Precheck chạy test công khai trên trình duyệt, không giới hạn. Check gửi test công khai lên máy chấm. Submit chạy thêm test ẩn. Số lần mỗi giờ đặt trên Worker, mặc định 10 lần Check và 5 lần Submit." }),
    el("div", { class: "ic-panel toolbar" }, [
      el("div", { class: "filters" }, [
        labeled("Tìm", el("input", { id: "problemSearch", type: "search", value: state.query, placeholder: "Tên bài, mã, thẻ", oninput: (event) => { state.query = event.target.value; state.page = 1; renderProblems(); } })),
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
    pager
  ]));
}

function problemPager(page, pages, count) {
  return el("div", { id: "problemPager", class: "pager" }, [
    el("span", { text: `Trang ${page} / ${pages} · ${count} bài` }),
    el("div", { class: "pager-actions" }, [
      el("button", { class: "btn", type: "button", text: "Trước", disabled: page === 1, onclick: () => { state.page -= 1; renderProblems(); } }),
      el("button", { class: "btn", type: "button", text: "Sau", disabled: page === pages, onclick: () => { state.page += 1; renderProblems(); } })
    ])
  ]);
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
  let problem = state.problem && state.problem.id === state.route.id ? state.problem : null;
  if (!problem) {
    problem = state.catalog.find((item) => item.id === state.route.id) || null;
    if (!problem) {
      view.replaceChildren(el("div", { class: "page" }, [el("h1", { text: "Không thấy bài" }), el("p", { text: "Bài không có trong problems.json." })]));
      return;
    }
    state.problem = problem;
  }
  if (state.route.name !== "problem" || state.route.id !== problem.id) return;
  if (state.statsProblem !== problem.id) {
    state.letterKeys = 0;
    state.unfocus = 0;
    state.problemAway = false;
    state.statsProblem = problem.id;
  } else {
    state.letterKeys = 0;
  }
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
      el("span", { class: "pill", text: `${problem.points} điểm` }),
      progressPill(problem.id)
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
      el("p", { class: "lock-note", text: "Phần nền xám đã khóa. Viết hàm trong vùng trắng. Enter xuống dòng thoải mái, tối đa 30000 ký tự." }),
      el("div", { id: "editorHost", class: "editor-box" }),
      el("div", { class: "qactions" }, [
        el("button", { class: "cr-btn", type: "button", id: "precheckBtn", text: "Precheck", onclick: () => submitCode("local") }),
        el("button", { class: "cr-btn", type: "button", id: "checkBtn", text: "Check", onclick: () => submitCode("precheck") }),
        el("button", { class: "cr-btn", type: "button", id: "submitBtn", text: "Submit", onclick: () => submitCode("submit") })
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
  syncRunButtons();
  showSavedResult();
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

function scaffoldOf(problemId, language) {
  const problem = state.catalog.find((item) => item.id === problemId);
  const pack = problem && problem.scaffold && problem.scaffold[language];
  if (pack && typeof pack.prefix === "string" && typeof pack.body === "string" && typeof pack.suffix === "string") return pack;
  return { prefix: TEMPLATES[language] || "", body: "\n", suffix: "" };
}

function draftKey(id, language) {
  return `draft2:${id}:${language}`;
}

function readDraft(id, language) {
  try {
    const raw = localStorage.getItem(draftKey(id, language));
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data.body !== "string") return null;
    return data;
  } catch (error) {
    return null;
  }
}

function writeDraft(id, language, body, free) {
  try {
    localStorage.setItem(draftKey(id, language), JSON.stringify({ body, free: !!free }));
  } catch (error) {
    toast("Trình duyệt không lưu được bản nháp.");
  }
}

function editorParts(problemId, language) {
  const scaffold = scaffoldOf(problemId, language);
  const draft = readDraft(problemId, language);
  if (draft && draft.free) return { prefix: "", body: draft.body, suffix: "" };
  return {
    prefix: scaffold.prefix,
    body: draft ? draft.body : scaffold.body,
    suffix: scaffold.suffix
  };
}

function applyLocks(cm) {
  cm.getAllMarks().forEach((mark) => mark.clear());
  const last = cm.lastLine();
  for (let line = 0; line <= last; line++) cm.removeLineClass(line, "background", "cm-locked-line");
  const prefix = cm.__prefix || "";
  const suffix = cm.__suffix || "";
  if (prefix) {
    const end = cm.posFromIndex(prefix.length);
    cm.markText({ line: 0, ch: 0 }, end, {
      readOnly: true,
      inclusiveLeft: true,
      inclusiveRight: false,
      className: "cm-locked"
    });
    const endLine = prefix.endsWith("\n") ? end.line - 1 : end.line;
    for (let line = 0; line <= endLine; line++) cm.addLineClass(line, "background", "cm-locked-line");
  }
  if (suffix) {
    const start = cm.posFromIndex(cm.getValue().length - suffix.length);
    const endLine = cm.lastLine();
    cm.markText(start, { line: endLine, ch: cm.getLine(endLine).length }, {
      readOnly: true,
      inclusiveLeft: false,
      inclusiveRight: true,
      className: "cm-locked"
    });
    for (let line = start.line; line <= endLine; line++) cm.addLineClass(line, "background", "cm-locked-line");
  }
}

function bodyOf(cm) {
  const full = cm.getValue();
  const prefix = cm.__prefix || "";
  const suffix = cm.__suffix || "";
  if (full.startsWith(prefix) && full.endsWith(suffix)) return full.slice(prefix.length, full.length - suffix.length);
  return full;
}

function bodyLimit(cm) {
  return Math.max(0, SOURCE_LIMIT - (cm.__prefix || "").length - (cm.__suffix || "").length);
}

function loadEditor(cm, parts) {
  cm.__prefix = parts.prefix;
  cm.__suffix = parts.suffix;
  cm.setValue(parts.prefix + parts.body + parts.suffix);
  applyLocks(cm);
  const editableAt = cm.posFromIndex((parts.prefix || "").length);
  cm.setCursor(editableAt);
}

function mountEditor(problemId) {
  const host = document.getElementById("editorHost");
  if (!host || !window.CodeMirror) return;
  host.replaceChildren();
  const parts = editorParts(problemId, state.language);
  state.editor = CodeMirror(host, {
    value: "",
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
  state.editor.__problemId = problemId;
  state.editor.__language = state.language;
  loadEditor(state.editor, parts);
  state.editor.on("change", (_, change) => {
    if (!state.editor || change.origin === "setValue" || change.origin === "undo") return;
    if (bodyOf(state.editor).length > bodyLimit(state.editor)) {
      state.editor.undo();
      toast("Vùng viết tối đa 30000 ký tự.");
      return;
    }
    saveDraft();
  });
  state.editor.on("keydown", (_, event) => {
    if (event.ctrlKey && event.key === "Enter" && event.shiftKey) {
      event.preventDefault();
      submitCode("local");
    } else if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      submitCode("submit");
    }
  });
}

function saveDraft() {
  const editor = state.editor;
  if (!editor || !editor.__problemId || !editor.getWrapperElement) return;
  const wrapper = editor.getWrapperElement();
  if (!wrapper || !wrapper.isConnected) return;
  const free = !(editor.__prefix || editor.__suffix);
  writeDraft(editor.__problemId, editor.__language || state.language, bodyOf(editor), free);
}

function onLanguage(event) {
  saveDraft();
  state.language = event.target.value;
  localStorage.setItem("vnu_lang", state.language);
  if (!state.editor || !state.problem) return;
  state.editor.setOption("mode", MODES[state.language]);
  state.editor.__language = state.language;
  state.editor.__problemId = state.problem.id;
  loadEditor(state.editor, editorParts(state.problem.id, state.language));
  showSavedResult();
}

function resetTemplate() {
  if (!state.editor || !state.problem) return;
  const scaffold = scaffoldOf(state.problem.id, state.language);
  loadEditor(state.editor, scaffold);
  saveDraft();
}

function requireLogin() {
  if (!workerReady() || !cfg.GOOGLE_CLIENT_ID) {
    toast("Hãy điền WORKER_URL và GOOGLE_CLIENT_ID trước.");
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

function snapshotRun() {
  const editor = state.editor;
  const problem = state.problem;
  if (!editor || !problem || !editor.getWrapperElement) return null;
  const wrapper = editor.getWrapperElement();
  if (!wrapper || !wrapper.isConnected) return null;
  if (editor.__problemId !== problem.id || editor.__language !== state.language) return null;
  return {
    source: editor.getValue(),
    problemId: problem.id,
    language: state.language,
    generation: state.viewGen,
    compare: problem.compare || "tokens",
    timeLimitMs: problem.timeLimitMs || 2000
  };
}

function snapshotFresh(ticket) {
  return !!(ticket
    && state.problem
    && state.problem.id === ticket.problemId
    && state.language === ticket.language);
}

function dropWait(ticket) {
  const live = state.livePanel;
  if (!live || live.kind !== "wait") return;
  if (live.problemId === ticket.problemId && live.language === ticket.language) state.livePanel = null;
}

async function submitCode(mode) {
  if (state.busy) return;
  if (mode === "local") {
    if (!state.compilersReady) {
      toast("Máy biên dịch vẫn đang khởi động trên trình duyệt.");
      return;
    }
    return precheckLocal();
  }
  if (!requireLogin()) return;
  const ticket = snapshotRun();
  if (!ticket) { toast("Khung soạn thảo chưa khớp bài này. Hãy mở lại bài."); return; }
  const source = ticket.source;
  if (!source.trim()) { toast("Hãy viết mã trước."); return; }
  if (source.length > SOURCE_LIMIT) { toast("Mã nguồn vượt quá 30000 ký tự."); return; }
  clearLastResult(ticket.problemId, ticket.language);
  saveDraft();
  const title = mode === "submit" ? "Submit" : "Check";
  state.gradingTitle = title;
  state.grading = true;
  state.livePanel = { kind: "wait", problemId: ticket.problemId, language: ticket.language, title };
  setBusy(true);
  showWaiting(title);
  try {
    const queued = await api({
      action: "submit",
      idToken: state.token,
      problemId: ticket.problemId,
      language: ticket.language,
      mode,
      source,
      keystrokes: mode === "submit" ? packKeystrokes(source.length, state.letterKeys) : undefined,
      unfocus: state.unfocus
    });
    if (mode === "precheck") markTried(ticket.problemId);
    const result = await poll(queued.submissionId);
    if (!snapshotFresh(ticket)) { dropWait(ticket); return; }
    result.mode = mode;
    if (!result.statsText) result.statsText = statsFromResult(result);
    saveLastResult(ticket.problemId, ticket.language, result);
    state.livePanel = null;
    showSavedResult();
    if (mode === "submit") refreshMe();
  } catch (error) {
    if (!snapshotFresh(ticket)) { dropWait(ticket); return; }
    state.livePanel = {
      kind: "error",
      problemId: ticket.problemId,
      language: ticket.language,
      title: "Không chấm được",
      message: error.message
    };
    showSavedResult();
  } finally {
    state.gradingTitle = "";
    state.grading = false;
    setBusy(false);
  }
}

const LANG_NAME = { python: "Python", c: "C", cpp: "C++", java: "Java" };

let sandboxPromise = null;

function sandboxModule() {
  if (!sandboxPromise) {
    const src = document.querySelector("script[src*='app.js']").src;
    sandboxPromise = import(new URL("sandbox/run.mjs?v=warm6", src));
  }
  return sandboxPromise;
}

function paintBadge(progress) {
  const badge = document.getElementById("engineBadge");
  if (!badge) return;
  const labels = { python: "Python", clang: "C/C++", java: "Java" };
  const waiting = Object.keys(labels).filter((key) => progress[key] === "wait").map((key) => labels[key]);
  const ready = Object.keys(labels).filter((key) => progress[key] === "ok").map((key) => labels[key]);
  const failed = Object.keys(labels).filter((key) => progress[key] === "fail").map((key) => labels[key]);
  if (!ready.length && waiting.length) {
    badge.className = "engine-badge warn";
    badge.textContent = "Đang khởi động " + waiting.join(", ") + "…";
    return;
  }
  if (waiting.length) {
    badge.className = "engine-badge warn";
    badge.textContent = "Đã sẵn sàng: " + ready.join(", ") + ". Đang khởi động " + waiting.join(", ") + "…";
    return;
  }
  if (!ready.length) {
    badge.className = "engine-badge bad";
    badge.textContent = "Trình duyệt này không chạy được Precheck. Hãy mở bằng Chrome, Edge hoặc Firefox bản mới.";
    return;
  }
  badge.className = failed.length ? "engine-badge warn" : "engine-badge";
  badge.textContent = "Precheck trên trình duyệt: " + ready.join(", ") + (failed.length ? ". Không khởi động được " + failed.join(", ") + "." : "");
}

function applyEngines(progress) {
  const languages = [];
  if (progress.python === "ok") languages.push("python");
  if (progress.clang === "ok") languages.push("c", "cpp");
  if (progress.java === "ok") languages.push("java");
  state.engines = languages;
  state.compilersReady = true;
  paintBadge(progress);
  syncRunButtons();
}

async function startCompilers() {
  const badge = document.getElementById("engineBadge");
  if (badge) {
    badge.className = "engine-badge warn";
    badge.textContent = "Đang khởi động Python, C/C++ và Java…";
  }
  state.compilersReady = false;
  syncRunButtons();
  try {
    const sandbox = await sandboxModule();
    const progress = await sandbox.warmupEngines(paintBadge);
    applyEngines(progress);
  } catch (error) {
    state.engines = [];
    state.compilersReady = true;
    if (badge) {
      badge.className = "engine-badge bad";
      badge.textContent = "Trình duyệt này không chạy được Precheck. Hãy mở bằng Chrome, Edge hoặc Firefox bản mới.";
    }
    syncRunButtons();
  }
}

async function showEngineBadge() {
  const badge = document.getElementById("engineBadge");
  if (!badge) return;
  try {
    const sandbox = await sandboxModule();
    const report = await sandbox.probeEngines();
    state.engines = report.languages;
    if (!report.ok) {
      badge.className = "engine-badge bad";
      badge.textContent = "Trình duyệt này không chạy được Precheck. Hãy mở bằng Chrome, Edge hoặc Firefox bản mới.";
      return;
    }
    const names = report.languages.map((lang) => LANG_NAME[lang] || lang).join(", ");
    badge.className = report.languages.length === 4 ? "engine-badge" : "engine-badge warn";
    badge.textContent = "Precheck trên trình duyệt: " + names;
  } catch (error) {
    badge.className = "engine-badge bad";
    badge.textContent = "Trình duyệt này không chạy được Precheck. Hãy mở bằng Chrome, Edge hoặc Firefox bản mới.";
  }
}

async function precheckLocal() {
  const ticket = snapshotRun();
  if (!ticket) { toast("Khung soạn thảo chưa khớp bài này. Hãy mở lại bài."); return; }
  const source = ticket.source;
  if (!source.trim()) { toast("Hãy viết mã trước."); return; }
  if (!state.engines) await showEngineBadge();
  if (!snapshotFresh(ticket)) return;
  if (!state.engines || !state.engines.includes(ticket.language)) {
    toast("Trình duyệt này không biên dịch được " + (LANG_NAME[ticket.language] || ticket.language) + ". Hãy mở bằng Chrome, Edge hoặc Firefox bản mới.");
    return;
  }
  setBusy(true);
  state.livePanel = null;
  const panel = document.getElementById("resultPanel");
  if (panel) panel.replaceChildren(el("div", { class: "cr-result busy" }, [
    el("h3", { text: "Precheck" }),
    el("p", { text: "Đang chạy test công khai. Máy biên dịch đã được khởi động từ lúc mở trang." })
  ]));
  try {
    const response = await fetch("public-tests/" + ticket.problemId + ".json");
    if (!response.ok) throw new Error("Không tải được test công khai.");
    const tests = await response.json();
    markTried(ticket.problemId);
    if (!snapshotFresh(ticket)) return;
    const sandbox = await sandboxModule();
    const report = [];
    let engine = "";
    let compileLog = "";
    let verdict = "AC";
    let message = "Passed all tests!";
    let compileMs = 0;
    let memoryBytes = 0;
    const runTimes = [];
    for (const test of tests) {
      if (!snapshotFresh(ticket)) return;
      const run = await sandbox.runProgram({
        language: ticket.language,
        source,
        stdin: test.stdin || test.test || "",
        timeLimitMs: ticket.timeLimitMs
      });
      engine = run.engine || engine;
      compileMs += Number(run.compileMs) || 0;
      memoryBytes = Math.max(memoryBytes, Number(run.memoryBytes) || 0);
      if (Number.isFinite(Number(run.runMs))) runTimes.push(Number(run.runMs));
      if (run.failure === "engine") {
        throw new Error(run.stderr || "Trình duyệt không chạy được ngôn ngữ này. Hãy thử Chrome, Edge hoặc Firefox bản mới.");
      }
      if (run.compileError) {
        compileLog = run.stderr || "";
        verdict = "CE";
        message = "Không biên dịch được trên trình duyệt.";
        break;
      }
      if (run.timedOut) {
        verdict = "TLE";
        message = "Vượt quá thời gian trên trình duyệt.";
        const runMs = Number.isFinite(Number(run.runMs)) ? Number(run.runMs) : ticket.timeLimitMs;
        if (!Number.isFinite(Number(run.runMs))) runTimes.push(runMs);
        report.push(caseRow(test, { ok: false, got: "(quá thời gian)", runMs, status: "TLE" }));
        break;
      }
      const got = run.stdout || "";
      if (run.stderr && !got) {
        compileLog = run.stderr;
        verdict = "RE";
        message = "Chương trình báo lỗi trên trình duyệt.";
        break;
      }
      const ok = matchOutput(test.output || "", got, ticket.compare);
      report.push(caseRow(test, { ok, got, runMs: Number(run.runMs) || 0, status: ok ? "AC" : "WA" }));
      if (!ok) verdict = "WA";
    }
    if (!snapshotFresh(ticket)) return;
    if (verdict === "WA") message = "Your code must pass all tests to earn any marks. Try again.";
    const runMs = runTimes.reduce((sum, value) => sum + value, 0);
    const result = {
      mode: "local",
      verdict,
      publicReport: report,
      message,
      compileLog,
      engine,
      passedCases: report.filter(rowOk).length,
      totalCases: tests.length,
      statsText: formatStats(compileMs, runMs, runTimes, memoryBytes)
    };
    saveLastResult(ticket.problemId, ticket.language, result);
    state.livePanel = null;
    showSavedResult();
  } catch (error) {
    if (!snapshotFresh(ticket)) return;
    state.livePanel = {
      kind: "error",
      problemId: ticket.problemId,
      language: ticket.language,
      title: "Không chạy được",
      message: error.message
    };
    showSavedResult();
  } finally {
    setBusy(false);
  }
}

function formatMs(ms) {
  if (!Number.isFinite(ms) || ms < 0) return "";
  if (ms < 10) return (Math.round(ms * 10) / 10).toString().replace(".", ",") + " ms";
  if (ms < 1000) return Math.round(ms) + " ms";
  return (ms / 1000).toFixed(2).replace(".", ",") + " s";
}

function formatBytes(bytes) {
  if (!bytes) return "";
  if (bytes < 1024) return Math.round(bytes) + " B";
  if (bytes < 1048576) return (bytes / 1024).toFixed(bytes < 10240 ? 1 : 0).replace(".", ",") + " KB";
  return (bytes / 1048576).toFixed(2).replace(".", ",") + " MB";
}

function formatStats(compileMs, runMs, runTimes, memoryBytes) {
  const parts = [];
  if (compileMs > 0) parts.push("Biên dịch " + formatMs(compileMs));
  if (runTimes.length > 1) parts.push("Chạy " + runTimes.map(formatMs).join(" + "));
  else if (runTimes.length || runMs > 0) parts.push("Chạy " + formatMs(runTimes.length ? runTimes[0] : runMs));
  if (memoryBytes > 0) parts.push("Bộ nhớ " + formatBytes(memoryBytes));
  return parts.join(" · ");
}

function rowOk(row) {
  if (!row || row.hidden) return false;
  return row.ok === true || row.ok === "true" || row.status === "AC";
}

function caseRow(test, fields) {
  return {
    ok: !!fields.ok,
    hidden: false,
    input: String(test.stdin || test.input || ""),
    expected: String(test.output || ""),
    got: fields.got || "",
    test: String(test.test || test.stdin || ""),
    status: fields.status || "",
    runMs: Number(fields.runMs) || 0
  };
}

function statsFromResult(result) {
  const runMs = Number(result.runMs) || 0;
  const compileMs = Number(result.compileMs) || 0;
  const memoryBytes = Number(result.memoryBytes) || 0;
  if (result.mode === "submit") {
    return formatStats(compileMs, runMs, runMs ? [runMs] : [], memoryBytes);
  }
  const rows = (result.publicReport || []).filter((row) => !row.hidden);
  const times = rows.map((row) => Number(row.runMs) || 0);
  const known = times.filter((value) => value > 0);
  if (known.length && known.length === rows.length) {
    return formatStats(compileMs, known.reduce((sum, value) => sum + value, 0), known, memoryBytes);
  }
  return formatStats(compileMs, runMs, runMs ? [runMs] : [], memoryBytes);
}

function caseSummary(result) {
  const rows = result.publicReport || [];
  const visible = rows.filter((row) => !row.hidden);
  const visiblePassed = visible.filter(rowOk).length;
  const passed = result.passedCases == null ? visiblePassed : Number(result.passedCases);
  const total = result.totalCases == null || !Number(result.totalCases)
    ? visible.length + rows.filter((row) => row.hidden).length
    : Number(result.totalCases);
  if (!total) return "";
  const kind = result.caseScope === "private" ? "test ẩn" : (result.caseScope === "public" ? "test công khai" : "case");
  const ratio = `Đúng ${passed}/${total} ${kind}`;
  if (result.mode === "submit") {
    const score = result.score == null
      ? (total ? Math.round(passed * 100 / total) : 0)
      : Number(result.score);
    return `${ratio}. Điểm ${score}%.`;
  }
  const percent = total ? Math.round(passed * 100 / total) : 0;
  return `${ratio} (${percent}%).`;
}

function waitingResult(title) {
  return el("div", { class: "cr-result busy" }, [
    el("h3", { text: title }),
    el("p", { class: "wait-line" }, [
      el("span", { class: "spinner", "aria-hidden": "true" }),
      el("span", { text: "Đang chấm" }),
      el("span", { class: "ellipsis", "aria-hidden": "true" })
    ]),
    el("p", { text: "Hãy chờ máy chấm. Trang nhận kết quả ngay khi chấm xong." })
  ]);
}

const RESULT_KEY = "lastResult:v1";

function clipStore(value, limit) {
  const text = String(value || "");
  return text.length > limit ? text.slice(0, limit) : text;
}

function clearLastResult(problemId, language) {
  if (!problemId || !language) return;
  const key = problemId + ":" + language;
  let all = {};
  try { all = JSON.parse(localStorage.getItem(RESULT_KEY) || "{}"); } catch (error) { all = {}; }
  if (!all || typeof all !== "object" || !all[key]) return;
  delete all[key];
  try { localStorage.setItem(RESULT_KEY, JSON.stringify(all)); } catch (error) { /* bộ nhớ trình duyệt đầy */ }
}

function saveLastResult(problemId, language, result) {
  if (!problemId || !language || !result || !result.verdict) return;
  const key = problemId + ":" + language;
  let all = {};
  try { all = JSON.parse(localStorage.getItem(RESULT_KEY) || "{}"); } catch (error) { all = {}; }
  if (!all || typeof all !== "object") all = {};
  all[key] = {
    mode: result.mode || "",
    verdict: result.verdict,
    message: clipStore(result.message, 500),
    publicReport: (result.publicReport || []).slice(0, 40).map((row) => ({
      ok: row.ok === true || row.ok === "true" || row.status === "AC",
      hidden: !!row.hidden,
      input: clipStore(row.input || "", 1500),
      expected: clipStore(row.expected, 1500),
      got: clipStore(row.got, 1500),
      test: clipStore(row.test, 500),
      status: row.status || "",
      runMs: Number(row.runMs) || 0
    })),
    compileLog: clipStore(result.compileLog, 2000),
    statsText: clipStore(result.statsText, 500),
    score: result.score == null ? null : Number(result.score),
    passedCases: result.passedCases == null ? null : Number(result.passedCases),
    totalCases: result.totalCases == null ? null : Number(result.totalCases),
    caseScope: result.caseScope || "",
    runMs: Number(result.runMs) || 0,
    compileMs: Number(result.compileMs) || 0,
    memoryBytes: Number(result.memoryBytes) || 0
  };
  try {
    localStorage.setItem(RESULT_KEY, JSON.stringify(all));
  } catch (error) {
    try { localStorage.setItem(RESULT_KEY, JSON.stringify({ [key]: all[key] })); } catch (again) { /* bộ nhớ trình duyệt đầy */ }
  }
}

function readLastResult(problemId, language) {
  try {
    const all = JSON.parse(localStorage.getItem(RESULT_KEY) || "{}");
    const item = all && all[problemId + ":" + language];
    if (!item || !item.verdict) return null;
    return item;
  } catch (error) {
    return null;
  }
}

function showWaiting(title) {
  const panel = document.getElementById("resultPanel");
  if (panel) panel.replaceChildren(waitingResult(title));
}

function showSavedResult() {
  const panel = document.getElementById("resultPanel");
  if (!panel || !state.problem) return;
  const live = state.livePanel;
  if (live && live.problemId === state.problem.id && live.language === state.language) {
    if (live.kind === "wait") {
      panel.replaceChildren(waitingResult(live.title || state.gradingTitle || "Submit"));
      return;
    }
    if (live.kind === "error") {
      panel.replaceChildren(el("div", { class: "cr-result fail" }, [
        el("h3", { text: live.title || "Không chấm được" }),
        el("p", { text: live.message || "" })
      ]));
      return;
    }
  }
  const saved = readLastResult(state.problem.id, state.language);
  if (!saved) {
    if (state.busy && state.gradingTitle) {
      panel.replaceChildren(waitingResult(state.gradingTitle));
      return;
    }
    if (state.busy) return;
    panel.replaceChildren();
    return;
  }
  renderResult(saved);
}

function syncRunButtons() {
  const precheck = document.getElementById("precheckBtn");
  if (precheck) {
    precheck.disabled = state.busy || !state.compilersReady;
    precheck.title = state.compilersReady ? "Test công khai trên trình duyệt" : "Đang khởi động máy biên dịch trên trình duyệt";
  }
  ["checkBtn", "submitBtn"].forEach((id) => {
    const button = document.getElementById(id);
    if (!button) return;
    button.disabled = !!state.busy;
    button.title = id === "submitBtn" ? "Test ẩn. Số lần mỗi giờ đặt trên Worker." : "Test công khai trên máy chấm. Số lần mỗi giờ đặt trên Worker.";
  });
}

function setBusy(busy) {
  state.busy = busy;
  syncRunButtons();
}

let gradingAsk = null;

function askWhileGrading() {
  if (!state.grading) return Promise.resolve(true);
  if (gradingAsk) return gradingAsk;
  gradingAsk = new Promise((resolve) => {
    const stay = el("button", { class: "btn", type: "button", text: "Ở lại" });
    const go = el("button", { class: "btn btn-danger", type: "button", text: "Tiếp tục" });
    const card = el("div", { class: "leave-card", role: "dialog", "aria-modal": "true", "aria-labelledby": "leaveTitle" }, [
      el("h2", { id: "leaveTitle", text: "Đang chấm" }),
      el("p", { text: "Bài đang được chấm. Bạn có muốn tiếp tục thực hiện hành động này?" }),
      el("div", { class: "leave-actions" }, [stay, go])
    ]);
    const host = el("div", { id: "leaveAsk", class: "leave-ask" }, [card]);
    const close = (answer) => {
      document.removeEventListener("keydown", onKey, true);
      host.remove();
      gradingAsk = null;
      resolve(answer);
    };
    const onKey = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close(false);
    };
    stay.addEventListener("click", () => close(false));
    go.addEventListener("click", () => close(true));
    document.addEventListener("keydown", onKey, true);
    document.body.append(host);
    stay.focus();
  });
  return gradingAsk;
}

function releaseGrading() {
  state.grading = false;
  state.gradingTitle = "";
  state.busy = false;
  if (state.livePanel && state.livePanel.kind === "wait") state.livePanel = null;
  syncRunButtons();
}

function waitBySocket(submissionId) {
  return new Promise((resolve, reject) => {
    const base = workerUrl().replace(/^https:/, "wss:").replace(/^http:/, "ws:");
    const ws = new WebSocket(base + "/wait?submission=" + encodeURIComponent(submissionId));
    let settled = false;
    const timer = setTimeout(() => finish(new Error("Hết thời gian chờ trên trang này. Mở Bảng xếp hạng để xem kết quả.")), 2 * 60 * 1000 + 15000);
    function finish(error, data) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { ws.close(); } catch (ignore) {}
      if (error) reject(error);
      else resolve(data);
    }
    ws.addEventListener("open", () => {
      ws.send(JSON.stringify({ idToken: state.token, submissionId }));
    });
    ws.addEventListener("message", (event) => {
      let data;
      try { data = JSON.parse(event.data); }
      catch (error) { finish(new Error("Máy chủ không trả JSON.")); return; }
      if (!data.ok) {
        finish(new Error(data.message || "Lỗi máy chủ"));
        return;
      }
      if (data.verdict && data.verdict !== "QUEUED") finish(null, data);
    });
    ws.addEventListener("error", () => finish(new Error("socket")));
    ws.addEventListener("close", () => finish(new Error("socket")));
  });
}

async function poll(submissionId) {
  try {
    return await waitBySocket(submissionId);
  } catch (error) {
    if (error.message !== "socket") throw error;
  }
  const started = Date.now();
  while (Date.now() - started < 2 * 60 * 1000 + 15000) {
    const data = await api({ action: "status", idToken: state.token, submissionId });
    if (data.verdict && data.verdict !== "QUEUED") return data;
    await wait(1000);
  }
  throw new Error("Hết thời gian chờ trên trang này. Mở Bảng xếp hạng sau ít phút để xem kết quả.");
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function questionMark() {
  const marks = state.problem && state.problem.marks ? Number(state.problem.marks) : 1;
  return Number.isFinite(marks) && marks > 0 ? marks : 1;
}

function formatShare(value) {
  const rounded = Math.round(value * 100) / 100;
  if (Math.abs(rounded - Math.round(rounded)) < 0.001) return String(Math.round(rounded));
  return rounded.toFixed(2);
}

function resultCells(row, local) {
  const ok = rowOk(row);
  const mark = ok ? "yes" : "no";
  const tick = ok ? "✓" : "✗";
  if (row.hidden) {
    return [
      el("td", { class: "tick no", text: "✗" }),
      el("td", {}, [el("pre", { text: "Hidden test" })]),
      el("td", {}, [el("pre", { text: "" })]),
      el("td", {}, [el("pre", { text: "" })]),
      el("td", { class: "tick no", text: "✗" })
    ];
  }
  return [
    el("td", { class: `tick ${mark}`, text: tick }),
    el("td", {}, [el("pre", { text: local ? (row.input || row.test || "") : (row.test || row.input || "") })]),
    el("td", {}, [el("pre", { text: row.expected || "" })]),
    el("td", {}, [el("pre", { text: row.got || "" })]),
    el("td", { class: `tick ${mark}`, text: tick })
  ];
}

function resultCounts(result) {
  const rows = result.publicReport || [];
  const visible = rows.filter((row) => !row.hidden);
  const visiblePassed = visible.filter(rowOk).length;
  const passed = result.passedCases == null ? visiblePassed : Number(result.passedCases);
  const total = result.totalCases == null || !Number(result.totalCases)
    ? visible.length + rows.filter((row) => row.hidden).length
    : Number(result.totalCases);
  return {
    passed: Number.isFinite(passed) ? passed : 0,
    total: Number.isFinite(total) ? total : 0
  };
}

function resultTone(result) {
  const counts = resultCounts(result);
  if (result.verdict === "AC" || (counts.total > 0 && counts.passed >= counts.total)) return "pass";
  if (counts.passed > 0 && counts.total > 0 && counts.passed < counts.total) return "partial";
  return "fail";
}

function renderResult(result) {
  const panel = document.getElementById("resultPanel");
  if (!panel) return;
  const rows = result.publicReport || [];
  const tone = resultTone(result);
  const passed = tone === "pass";
  const local = result.mode === "local";
  const full = questionMark();
  const summary = caseSummary(result);
  const children = [];
  if (result.statsText) children.push(el("p", { class: "run-meta", text: result.statsText }));
  if (result.compileLog) children.push(el("pre", { class: "compile-log", text: result.compileLog }));
  if (summary) children.push(el("p", { class: "case-summary", text: summary }));
  if (result.mode !== "submit" && rows.length) {
    const middle = local ? ["Input", "Expected", "Got"] : ["Test", "Expected", "Got"];
    children.push(el("table", { class: "result-table" }, [
      el("thead", {}, [el("tr", {}, [
        el("th", { text: "" }),
        ...middle.map((label) => el("th", { text: label })),
        el("th", { text: "" })
      ])]),
      el("tbody", {}, rows.map((row) => el("tr", {}, resultCells(row, local))))
    ]));
  }
  const headline = passed
    ? "Passed all tests! ✓"
    : (tone === "partial" ? "Partially correct" : (result.message || "Your code must pass all tests to earn any marks. Try again."));
  const badgeClass = passed ? "correct" : (tone === "partial" ? "partial" : "incorrect");
  const badgeText = passed ? "Correct" : (tone === "partial" ? "Partially correct" : "Incorrect");
  children.push(el("p", { class: "mark-line", text: headline }));
  children.push(el("div", {}, [el("span", { class: `badge ${badgeClass}`, text: badgeText })]));
  children.push(el("p", { class: "mark-line", text: passed
    ? `Marks for this submission: ${full.toFixed(2)}/${full.toFixed(2)}.`
    : `Marks for this submission: 0.00/${full.toFixed(2)}.` }));
  panel.replaceChildren(el("div", { class: `cr-result ${tone}` }, children));
}

function formatWhen(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text;
  return date.toLocaleString("vi-VN");
}

function problemLink(id) {
  const code = String(id || "").trim();
  if (!/^[A-Z][A-Z0-9-]{1,30}$/.test(code)) return el("span", { text: code });
  return el("a", { class: "title-link", href: "#/problem/" + code, text: code });
}

async function loadBoard() {
  const data = await api({ action: "board" });
  return {
    standing: data.standing || null,
    rank: data.rank || [],
    recent: data.recent || [],
    items: data.items || []
  };
}

function standingText(row) {
  if (!row || !row.place) return "Chưa có hạng";
  const when = row.lastAt ? formatWhen(row.lastAt) : "chưa AC";
  return `Hạng ${row.place}/${row.total} · ${row.points} điểm · ${row.solved} AC · ${row.attempts} lần nộp · AC gần nhất ${when}`;
}

function decorateStanding(card) {
  if (window.mountStandingEvent) window.mountStandingEvent(card);
  return card;
}

function standingCard(row) {
  if (!row) return el("div", { class: "card empty", text: "Chưa tải được hạng của bạn." });
  if (!row.place) {
    return decorateStanding(el("div", { class: "card standing-card" }, [
      el("h2", { text: "Hạng của bạn" }),
      el("p", { text: "Chưa có bài Submit nào." })
    ]));
  }
  const cells = [
    ["Hạng", `${row.place} / ${row.total}`],
    ["Điểm", String(row.points)],
    ["Bài AC", String(row.solved)],
    ["Lần nộp", String(row.attempts)],
    ["AC gần nhất", row.lastAt ? formatWhen(row.lastAt) : ""]
  ];
  return decorateStanding(el("div", { class: "card standing-card" }, [
    el("h2", { text: "Hạng của bạn" }),
    el("dl", { class: "standing-grid" }, cells.map(([label, value]) => el("div", {}, [
      el("dt", { text: label }),
      el("dd", { text: value })
    ])))
  ]));
}

function historyTable(items) {
  if (!items.length) return el("div", { class: "card empty", text: "Chưa có lượt nào." });
  return el("div", { class: "table-wrap" }, [el("table", {}, [
    el("thead", {}, [el("tr", {}, ["Thời điểm", "Bài", "Ngôn ngữ", "Loại", "Kết quả", "Độ chính xác", "Chạy", "Bộ nhớ", ""].map((label) => el("th", { text: label })))]),
    el("tbody", {}, items.map((item) => el("tr", {}, [
      el("td", { text: item.createdAt ? new Date(item.createdAt).toLocaleString("vi-VN") : "" }),
      el("td", {}, [el("a", { href: `#/problem/${item.problemId}`, text: item.problemId })]),
      el("td", { text: item.language }),
      el("td", { text: item.mode === "submit" ? "Submit" : "Check" }),
      el("td", { class: item.verdict === "AC" ? "ok" : "bad", text: item.verdict || "" }),
      el("td", { text: item.score == null || item.verdict === "QUEUED" ? "" : item.score + "%" }),
      el("td", { text: item.runMs ? formatMs(item.runMs) : "" }),
      el("td", { text: item.memoryBytes ? formatBytes(item.memoryBytes) : "" }),
      el("td", {}, [el("button", { class: "btn", type: "button", text: "Mở lại mã", onclick: () => reopen(item) })])
    ])))
  ])]);
}

function solvesTable(rows) {
  if (!rows.length) return el("div", { class: "card empty", text: "Chưa có bài Submit nào." });
  return el("div", { class: "table-wrap" }, [el("table", {}, [
    el("thead", {}, [el("tr", {}, ["Bài", "Điểm", "Lần nộp", "Lần sai", "AC"].map((label) => el("th", { text: label })))]),
    el("tbody", {}, rows.map((row) => el("tr", {}, [
      el("td", {}, [el("a", { href: `#/problem/${row.problemId}`, text: row.problemId })]),
      el("td", { text: String(row.points || 0) }),
      el("td", { text: String(row.attempts || 0) }),
      el("td", { text: String(row.fails || 0) }),
      el("td", { text: row.solvedAt ? "AC" : "" })
    ])))
  ])]);
}

function solvesPager(page, pages, count) {
  return el("div", { id: "solvesPager", class: "pager" }, [
    el("span", { text: `Trang ${page} / ${pages} · ${count} bài` }),
    el("div", { class: "pager-actions" }, [
      el("button", { class: "btn", type: "button", text: "Trước", disabled: page === 1, onclick: () => { state.solvesPage -= 1; paintSolves(); } }),
      el("button", { class: "btn", type: "button", text: "Sau", disabled: page === pages, onclick: () => { state.solvesPage += 1; paintSolves(); } })
    ])
  ]);
}

function paintSolves() {
  const host = document.getElementById("solvesBlock");
  if (!host) return;
  const rows = state.solvesRows || [];
  if (!rows.length) {
    host.replaceChildren(el("div", { class: "card empty", text: "Chưa có bài Submit nào." }));
    return;
  }
  const pages = Math.max(1, Math.ceil(rows.length / 10));
  if (state.solvesPage > pages) state.solvesPage = pages;
  if (state.solvesPage < 1) state.solvesPage = 1;
  const start = (state.solvesPage - 1) * 10;
  host.replaceChildren(solvesTable(rows.slice(start, start + 10)), solvesPager(state.solvesPage, pages, rows.length));
}

async function renderRank() {
  const view = document.getElementById("view");
  if (!requireLogin()) {
    view.replaceChildren(el("div", { class: "page" }, [crumbs([{ text: "IAI CodeLab", href: "#/problems" }, { text: "Bảng xếp hạng" }]), el("h1", { text: "Bảng xếp hạng" }), el("p", { text: "Đăng nhập bằng tài khoản được cấp để xem bảng." })]));
    return;
  }
  const gen = state.viewGen;
  view.replaceChildren(el("div", { class: "page" }, [el("h1", { text: "Đang tải bảng xếp hạng…" })]));
  try {
    const data = await loadBoard();
    if (state.viewGen !== gen) return;
    state.standing = data.standing;
    renderAccount();
    const rows = data.rank;
    const recent = data.recent;
    const items = data.items;
    const solves = data.solves || Array.from(state.solved.values());
    state.solvesRows = solves;
    const podium = rows.slice(0, 3);
    view.replaceChildren(el("div", { class: "page" }, [
      crumbs([{ text: "IAI CodeLab", href: "#/problems" }, { text: "Bảng xếp hạng" }]),
      el("div", { class: "hero" }, [
        el("div", {}, [
          el("h1", { text: "Bảng xếp hạng" }),
          el("p", { class: "lede", text: "Điểm là tổng điểm đã ghi của mỗi bài. Trước AC, điểm theo lần Submit cuối. Sau AC đầu tiên, điểm giữ nguyên điểm lần AC đó. Cột bài AC đếm số bài đã từng đúng hoàn toàn. Xếp theo điểm, rồi số bài AC, số lần nộp ít hơn, và thời điểm AC sớm hơn." })
        ])
      ]),
      standingCard(data.standing),
      ...(rows.length ? [
        el("div", { class: "podium" }, podium.map((row) => el("article", {}, [
          el("p", { class: "place", text: String(row.place) }),
          el("h3", { text: readableName(row.name) }),
          el("p", { text: `${row.points} điểm · ${row.solved} bài · ${row.attempts} lần nộp` })
        ]))),
        el("div", { class: "rank-table" }, [el("table", {}, [
          el("thead", {}, [el("tr", {}, ["Hạng", "Sinh viên", "Điểm", "Bài AC", "Lần nộp", "AC gần nhất"].map((label) => el("th", { text: label })))]),
          el("tbody", {}, rows.map((row) => el("tr", {}, [
            el("td", { text: String(row.place) }),
            el("td", { text: readableName(row.name) }),
            el("td", { text: String(row.points) }),
            el("td", { text: String(row.solved) }),
            el("td", { text: String(row.attempts) }),
            el("td", { text: formatWhen(row.lastAt) })
          ])))
        ])])
      ] : [el("div", { class: "card empty", text: "Chưa có bài Submit nào." })]),
      el("h2", { class: "section-title", text: "10 lần Submit gần nhất" }),
      recent.length ? el("div", { class: "rank-table" }, [el("table", {}, [
        el("thead", {}, [el("tr", {}, ["Người nộp", "Bài", "Độ chính xác", "Thời điểm nộp"].map((label) => el("th", { text: label })))]),
        el("tbody", {}, recent.map((row) => el("tr", {}, [
          el("td", { text: readableName(row.name) }),
          el("td", {}, [problemLink(row.problemId)]),
          el("td", { text: row.score == null ? "" : String(row.score) }),
          el("td", { text: formatWhen(row.at) })
        ])))
      ])]) : el("div", { class: "card empty", text: "Chưa có lần Submit nào." }),
      el("h2", { class: "section-title", text: "Bài đã Submit của bạn" }),
      el("p", { class: "lede", text: "Mỗi bài một dòng. Lần sai chỉ đếm đến khi AC lần đầu. Mỗi trang hiện 10 bài." }),
      el("div", { id: "solvesBlock" }),
      el("h2", { class: "section-title", text: "Lịch sử nộp của bạn" }),
      el("p", { class: "lede", text: "Mỗi tài khoản giữ 15 lượt gần nhất. Lượt thứ 16 xóa lượt cũ nhất." }),
      historyTable(items)
    ]));
    paintSolves();
  } catch (error) {
    if (state.viewGen !== gen) return;
    view.replaceChildren(el("div", { class: "page" }, [el("h1", { text: "Bảng xếp hạng" }), el("p", { text: error.message })]));
  }
}

function reopen(item) {
  state.language = item.language || state.language;
  localStorage.setItem("vnu_lang", state.language);
  const source = item.source || "";
  const scaffold = scaffoldOf(item.problemId, state.language);
  let body = source;
  let free = true;
  if (source.startsWith(scaffold.prefix) && source.endsWith(scaffold.suffix)) {
    body = source.slice(scaffold.prefix.length, source.length - scaffold.suffix.length);
    free = false;
  }
  writeDraft(item.problemId, state.language, body, free);
  setRoute("problem", item.problemId);
}

function renderGuide() {
  const view = document.getElementById("view");
  view.replaceChildren(el("div", { class: "page guide" }, [
    crumbs([{ text: "IAI CodeLab", href: "#/problems" }, { text: "Cách chấm" }]),
    el("h1", { class: "page-title", text: "Cách chấm" }),
    el("section", { class: "card" }, [
      el("h2", { text: "Precheck, Check và Submit" }),
      el("p", { text: "Precheck chạy mọi test công khai ngay trên trình duyệt, không giới hạn số lần và không lưu mã lên máy chủ. Check gửi mã lên máy chấm để chạy đúng bộ test công khai đó. Submit chạy test công khai rồi test ẩn. Số lần mỗi giờ do Worker cấu hình, mặc định 10 lần Check và 5 lần Submit. Cả Check và Submit đều lưu mã vào lịch sử ngay khi gửi. Trang mở một kết nối chờ và nhận kết quả khi máy chấm gọi Worker ghi xong. Mỗi tài khoản giữ 15 lượt gần nhất. Đang chấm mà chuyển trang hoặc bấm việc khác thì trang hỏi trước khi làm việc đó." }),
      el("p", { text: "Phần import và đoạn đọc input trong khung soạn thảo có nền xám và không sửa được. Vùng trắng ở giữa là chỗ viết hàm. Có thể thêm nhiều hàm, xuống dòng thoải mái, tối đa 30000 ký tự. Mã đang viết và kết quả lần chạy cuối của từng bài, từng ngôn ngữ nằm trong trình duyệt. Mở lại bài thì hiện kết quả đó, không hỏi Worker." }),
      el("p", { text: "Python, C/C++ và Java được khởi động một lần khi mở trang. Precheck khóa đến khi khởi động xong. Check và Submit không cần máy biên dịch trên trình duyệt. Chuyển mục trong khóa không tải lại trang. Kết quả precheck ghi thời gian biên dịch, thời gian chạy và bộ nhớ chương trình." }),
      el("p", { text: "Đúng hết thì khung kết quả màu xanh. Đúng một phần thì màu vàng. Sai hoặc lỗi thì màu đỏ. Trước khi AC lần đầu, lần Submit sau ghi đè điểm của bài bằng kết quả lần cuối, đã trừ phạt nếu sai quá 5 lần. Sau khi đã AC, điểm giữ nguyên điểm lần AC đầu. Sai test ẩn thì chỉ thêm một dòng Hidden test, không có dữ liệu vào, đáp án hay số thứ tự." }),
      el("h2", { text: "Ngôn ngữ" }),
      el("ul", {}, [
        el("li", { text: "Mỗi bài nhận C, C++, Python hoặc Java. Chọn ngôn ngữ cạnh Answer. Máy chấm chạy đúng ngôn ngữ đó, đưa stdin vào và so stdout." }),
        el("li", { text: "Python 3, C11 và C++17. Khung C++ đã có bits/stdc++.h. Máy chấm dùng g++ -O2 -std=c++17." }),
        el("li", { text: "Java 21, public class Main. Hàm viết trong lớp này. Bài lớp học viên viết thêm lớp trong vùng trắng." })
      ]),
      el("h2", { text: "Điểm và bảng xếp hạng" }),
      el("p", { text: "Bài dễ tối đa 100 điểm, trung bình 200, khó 300. Submit đúng một phần lấy điểm theo tỷ lệ đúng của lần đó, rồi trừ phạt nếu đã sai quá 5 lần. Mỗi bài có một dòng trong Solves cho mỗi tài khoản. Trước AC lần đầu, điểm theo lần Submit cuối. Lần sai là lần Submit không đạt AC, không tính lỗi SYSTEM, và lần sai hiện tại cũng được tính. 5 lần sai đầu không phạt. Từ lần sai thứ 6 đến thứ 11, điểm bị trừ là (số lần sai - 5) × 5% × điểm tối đa. Từ lần sai thứ 12, điểm bị trừ luôn là 30% × điểm tối đa. Nếu điểm đạt được trừ điểm phạt ra số âm, người làm nhận đủ điểm phần đúng của lần đó. Ví dụ bài 100 điểm: sai 8 lần rồi được 90% thì còn 75 điểm; sai 8 lần rồi AC được 85 điểm; sai 12 lần rồi AC được 70 điểm; đã sai 13 lần, lần thứ 14 đúng 25% thì 25 - 30 = -5 nên vẫn được 25 điểm. Điểm đã ghi trước khi bắt đầu thống kê này giữ nguyên. Sau AC lần đầu, lần sai sau không cộng vào cột lần sai, và lần AC sau vẫn nhận đúng điểm lần AC đầu. Bảng xếp hạng cộng điểm đã ghi trên mọi bài đã nộp, và đếm số bài đã từng AC." }),
      el("p", { text: "Trong danh sách bài, xám là đã chạy thử test công khai trên máy này. Đỏ là lần Submit cuối dưới 50% và chưa từng AC. Vàng là từ 50% đến dưới 100% và chưa từng AC. Xanh là đã AC bài đó. Màu lấy từ tài khoản đang đăng nhập." })
    ]),
    el("section", { class: "card" }, [
      el("h2", { text: "Tài khoản" }),
      el("p", { text: "Đăng nhập Google. Worker kiểm tra lại token và chỉ nhận email đúng miền đã cấu hình, mặc định @vnu.edu.vn. Phiên được giữ trên trình duyệt này và được làm mới trước khi hết hạn. Nút Thoát mới xóa phiên." }),
      el("h2", { text: "Giới hạn" }),
      el("ul", {}, [
        el("li", { text: "Tối đa 30000 ký tự mã nguồn mỗi lượt." }),
        el("li", { text: "Một lượt đang chấm tại một thời điểm." }),
        el("li", { text: "Precheck chạy test công khai trên trình duyệt, không giới hạn số lần." }),
        el("li", { text: "Check chỉ chạy test công khai trên máy chấm. Số lần mỗi giờ đặt bằng MAX_CHECK_PER_HOUR, mặc định 10." }),
        el("li", { text: "Submit chạy thêm test ẩn. Số lần mỗi giờ đặt bằng MAX_SUBMIT_PER_HOUR, mặc định 5." }),
        el("li", { text: "Ctrl+Enter là Submit. Ctrl+Shift+Enter là Precheck." })
      ]),
      el("h2", { text: "Vì sao test ẩn khó hơn ví dụ" }),
      el("p", { text: "Ví dụ giúp hiểu định dạng. Bộ ẩn thêm biên, giá trị trùng, số âm, chia hết, tràn số, và những trường hợp mà một cách làm chỉ khớp ví dụ sẽ cho kết quả khác. Đề viết rõ quy tắc. Cần đọc ràng buộc, không chỉ chỉnh mã cho đến khi ví dụ qua." })
    ])
  ]));
}

async function render() {
  if ((location.hash || "").replace(/^#\/?/, "").split("/")[0] === "history") {
    history.replaceState(null, "", "#/rank");
  }
  const next = readRoute();
  const samePlace = state.route
    && next.name === state.route.name
    && (next.id || "") === (state.route.id || "");
  if (state.busy && samePlace) {
    if (state.problem) paintProgress(state.problem.id);
    return;
  }
  if (state.route && state.route.name === "problem" && (next.name !== "problem" || (next.id || "") !== (state.route.id || ""))) {
    noteProblemLeave();
    state.statsProblem = "";
  }
  state.viewGen += 1;
  saveDraft();
  state.editor = null;
  state.route = readRoute();
  markNav();
  if (state.route.name === "problem") return renderProblem();
  if (state.route.name === "rank") return renderRank();
  if (state.route.name === "guide") return renderGuide();
  renderProblems();
}

function packKeystrokes(charCount, keyCount) {
  const keys = Math.max(0, Math.floor(Number(keyCount) || 0));
  const chars = Math.max(0, Math.floor(Number(charCount) || 0));
  for (let check = 0; check <= 9; check++) {
    const digits = String(chars) + String(keys) + String(check);
    const n = digits.length;
    let sum = 0;
    for (let i = 0; i < n; i++) sum += Number(digits[i]) * (n - i);
    if (sum % 10 === 0) return keys * 10 + check;
  }
  return keys * 10;
}

function inEditor(target) {
  return !!(target && target.closest && target.closest(".CodeMirror"));
}

function lockPageCopy() {
  const block = (event) => {
    if (inEditor(event.target) && event.type !== "copy" && event.type !== "cut" && event.type !== "paste") return;
    event.preventDefault();
  };
  document.addEventListener("contextmenu", (event) => event.preventDefault());
  document.addEventListener("copy", (event) => event.preventDefault());
  document.addEventListener("cut", (event) => event.preventDefault());
  document.addEventListener("paste", (event) => event.preventDefault());
  document.addEventListener("selectstart", (event) => {
    if (!inEditor(event.target)) event.preventDefault();
  });
  document.addEventListener("dragstart", (event) => event.preventDefault());
  document.addEventListener("keydown", (event) => {
    const key = String(event.key || "").toLowerCase();
    if ((event.ctrlKey || event.metaKey) && (key === "c" || key === "v" || key === "x" || key === "a")) {
      event.preventDefault();
      return;
    }
    if (event.key === "PrintScreen") event.preventDefault();
    if (isSnipShortcut(event)) {
      event.preventDefault();
      event.stopPropagation();
      setStatementBlur(true);
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (state.route && state.route.name === "problem" && event.key && event.key.length === 1 && /\p{L}/u.test(event.key)) {
      state.letterKeys += 1;
    }
  }, true);
  document.addEventListener("keyup", (event) => {
    if (!isSnipShortcut(event) && event.key !== "PrintScreen") return;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  window.addEventListener("blur", () => {
    setStatementBlur(true);
    noteProblemLeave();
  });
  window.addEventListener("focus", () => {
    setStatementBlur(false);
    noteProblemReturn();
  });
  document.addEventListener("visibilitychange", () => {
    const away = document.visibilityState !== "visible" || !document.hasFocus();
    setStatementBlur(away);
    if (away) noteProblemLeave();
    else noteProblemReturn();
  });
  setStatementBlur(!document.hasFocus() || document.visibilityState !== "visible");
  if (navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) {
    navigator.mediaDevices.getDisplayMedia = () => Promise.reject(new DOMException("Screen capture is disabled.", "NotAllowedError"));
  }
}

function isSnipShortcut(event) {
  const key = String(event.key || "").toLowerCase();
  const win = event.metaKey || (event.getModifierState && (event.getModifierState("OS") || event.getModifierState("Meta")));
  return !!(win && event.shiftKey && key === "s");
}

function setStatementBlur(on) {
  document.body.classList.toggle("statement-blurred", !!on);
}

function noteProblemLeave() {
  if (!state.route || state.route.name !== "problem" || state.problemAway) return;
  state.problemAway = true;
  state.unfocus += 1;
}

function noteProblemReturn() {
  if (document.visibilityState !== "visible" || !document.hasFocus()) return;
  state.problemAway = false;
}

async function boot() {
  lockPageCopy();
  showBanner();
  renderAccount();
  if (!localStorage.getItem("vnu_token") && sessionStorage.getItem("vnu_token")) {
    localStorage.setItem("vnu_token", sessionStorage.getItem("vnu_token"));
    state.token = localStorage.getItem("vnu_token");
  }
  if (state.token) localStorage.setItem("vnu_seen", "1");
  if (state.token && !tokenAlive(state.token)) {
    storeToken("");
  } else if (state.token) {
    try {
      const payload = parseJwt(state.token);
      state.profile = { email: payload.email, name: readableName(payload.name || payload.email), picture: payload.picture || "" };
      renderAccount();
    } catch (error) {
      storeToken("");
    }
  }
  try {
    const problemRes = await fetch("problems.json?v=uet1");
    if (!problemRes.ok) throw new Error("Thiếu problems.json");
    const data = await problemRes.json();
    state.catalog = data.problems || [];
  } catch (error) {
    state.catalog = [];
    toast("Chưa tải được problems.json.");
  }
  let lastHash = location.hash || "#/problems";
  let hashLock = false;
  window.addEventListener("hashchange", () => {
    if (hashLock) {
      hashLock = false;
      lastHash = location.hash;
      render();
      return;
    }
    if (!state.grading) {
      lastHash = location.hash;
      render();
      return;
    }
    const next = location.hash;
    hashLock = true;
    location.hash = lastHash;
    if (gradingAsk) return;
    askWhileGrading().then((ok) => {
      if (!ok) return;
      releaseGrading();
      hashLock = true;
      location.hash = next;
    });
  });
  document.addEventListener("click", (event) => {
    if (!state.grading || event.target.closest("#leaveAsk") || event.target.closest("#loginGate")) return;
    const link = event.target.closest("a[href]");
    const leaving = event.target.closest("#logoutBtn, .ic-course-nav a, [data-route]");
    if (!link && !leaving) return;
    event.preventDefault();
    event.stopPropagation();
    if (gradingAsk) return;
    const control = event.target.closest("#logoutBtn");
    askWhileGrading().then((ok) => {
      if (!ok) return;
      releaseGrading();
      if (link) {
        const href = link.getAttribute("href") || "";
        if (href.startsWith("#")) location.hash = href;
        else location.assign(link.href);
        return;
      }
      if (control) control.click();
    });
  }, true);
  window.addEventListener("keydown", (event) => {
    if (!state.grading) return;
    const reload = event.key === "F5" || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "r");
    if (!reload) return;
    event.preventDefault();
    event.stopPropagation();
    if (gradingAsk) return;
    askWhileGrading().then((ok) => {
      if (!ok) return;
      releaseGrading();
      location.reload();
    });
  }, true);
  window.addEventListener("beforeunload", (event) => {
    if (!state.grading) return;
    event.preventDefault();
    event.returnValue = "";
  });
  if (!location.hash) location.hash = "#/problems";
  else render();
  startCompilers();
  window.addEventListener("storage", (event) => {
    if (event.key !== "vnu_token") return;
    if (event.newValue && tokenAlive(event.newValue)) {
      state.token = event.newValue;
      scheduleTokenRefresh();
      try {
        const payload = parseJwt(event.newValue);
        state.profile = {
          email: payload.email,
          name: readableName(payload.name || payload.email),
          picture: payload.picture || ""
        };
      } catch (error) {
        return;
      }
      renderAccount();
      return;
    }
    if (!event.newValue && state.token) logout(false);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    if (!state.token || !tokenAlive(state.token) || tokenExp(state.token) - Date.now() < 5 * 60 * 1000) renewToken();
  });
  if (state.token && tokenAlive(state.token) && workerReady()) refreshMe();
}

boot();
