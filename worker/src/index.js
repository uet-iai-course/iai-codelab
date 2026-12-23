const HISTORY_LIMIT = 15;
const STALE_MS = 2 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const POINTS_TTL_MS = 600 * 1000;
const VERDICTS = new Set(["AC", "WA", "TLE", "RE", "CE", "OLE", "SYSTEM", "QUEUED"]);
const LANGS = new Set(["c", "cpp", "python", "java"]);

let pointsCache = { at: 0, map: null };

function db(env) {
  const database = env.iai_codelab || env.DB;
  if (!database) throw new Error("Worker chưa gắn database D1.");
  return database;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    }
  });
}

function cleanError(err) {
  let message = String((err && err.message) || err || "Lỗi máy chủ");
  message = message.replace(/github_pat_\w+/g, "[token]").replace(/Bearer\s+\S+/g, "Bearer [token]");
  return message.length > 300 ? message.slice(0, 300) : message;
}

function clipText(value, limit) {
  let text = String(value || "").replace(/[\u0000-\u001F]/g, "").trim();
  if (text.length > limit) text = text.slice(0, limit);
  return text;
}

function safePicture(url) {
  const value = String(url || "");
  if (!/^https:\/\/lh[3-6]\.googleusercontent\.com\//.test(value)) return "";
  return value.slice(0, 400);
}

function nowIso() {
  return new Date().toISOString();
}

function parseTime(value) {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function sameSecret(given, expected) {
  const left = String(given || "");
  const right = String(expected || "");
  if (!left || !right || left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

function hourLimit(env, key, fallback) {
  const number = Number(String(env[key] || "").trim());
  if (!number || number < 1 || number > 10000) return fallback;
  return Math.floor(number);
}

function judgeServers(env) {
  return String(env.JUDGE_SERVERS || "")
    .split(/[\s,;]+/)
    .map((url) => url.replace(/\/+$/, ""))
    .filter((url) => url.startsWith("https://") || url.startsWith("http://"));
}

function callbackUrl(env, request) {
  const configured = String(env.CALLBACK_URL || "").trim().replace(/\/+$/, "");
  if (configured.startsWith("https://")) return configured;
  const origin = new URL(request.url).origin;
  return origin.startsWith("https://") ? origin : "";
}

function validKeystrokes(value, charCount) {
  const packed = Number(value);
  if (!Number.isInteger(packed) || packed < 0 || packed > 100000000) return null;
  const keys = Math.floor(packed / 10);
  const check = packed % 10;
  const digits = String(charCount) + String(keys) + String(check);
  const n = digits.length;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += Number(digits[i]) * (n - i);
  return sum % 10 === 0 ? packed : null;
}

function keystrokeCount(packed) {
  if (packed == null || packed === "") return null;
  const number = Number(packed);
  if (!Number.isInteger(number) || number < 0) return null;
  return Math.floor(number / 10);
}

function validUnfocus(value) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0) return 0;
  return number > 100000 ? 100000 : number;
}

function penaltyPercent(fails) {
  const count = Math.max(0, Math.floor(Number(fails) || 0));
  if (count >= 12) return 30;
  if (count >= 6) return 5 * (count - 5);
  return 0;
}

function awardPoints(maxPoints, earnedPercent, fails) {
  const max = Number(maxPoints) || 0;
  const earned = Math.round(max * Math.max(0, Math.round(Number(earnedPercent) || 0)) / 100);
  const penalty = Math.round(max * penaltyPercent(fails) / 100);
  const awarded = earned - penalty;
  return awarded < 0 ? earned : awarded;
}

function sourceB64(source) {
  const bytes = new TextEncoder().encode(String(source));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

async function verifyUser(env, idToken) {
  if (!idToken || String(idToken).length < 20) {
    return { ok: false, error: "auth", message: "Hãy đăng nhập bằng tài khoản Google." };
  }
  const response = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(idToken));
  if (!response.ok) {
    return { ok: false, error: "auth", message: "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại." };
  }
  const info = await response.json();
  const clientId = String(env.GOOGLE_CLIENT_ID || "");
  if (clientId && info.aud !== clientId) {
    return { ok: false, error: "auth", message: "Token không dành cho ứng dụng này." };
  }
  if (String(info.email_verified) !== "true") {
    return { ok: false, error: "auth", message: "Email Google chưa được xác minh." };
  }
  const domain = String(env.ALLOWED_DOMAIN || "vnu.edu.vn").toLowerCase();
  const email = String(info.email || "").toLowerCase();
  if (!email || !email.endsWith("@" + domain)) {
    return { ok: false, error: "domain", message: "Chỉ tài khoản @" + domain + " mới được vào hệ thống." };
  }
  const hd = String(info.hd || "").toLowerCase();
  if (hd && hd !== domain) {
    return { ok: false, error: "domain", message: "Tài khoản không thuộc miền @" + domain + "." };
  }
  return {
    ok: true,
    email,
    name: clipText(info.name || email, 80),
    picture: safePicture(info.picture)
  };
}

async function pointsMap(env) {
  if (pointsCache.map && Date.now() - pointsCache.at < POINTS_TTL_MS) return pointsCache.map;
  const url = String(env.PROBLEMS_URL || "");
  if (url) {
    const response = await fetch(url);
    if (response.ok) {
      const data = await response.json();
      const map = {};
      for (const item of data.problems || []) {
        const id = String(item.id || "");
        const number = Number(item.points);
        if (!/^[A-Z][A-Z0-9-]{1,30}$/.test(id) || !number || number < 0) continue;
        map[id] = number;
      }
      pointsCache = { at: Date.now(), map };
      await db(env).prepare("INSERT INTO meta (key, value) VALUES ('points', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
        .bind(JSON.stringify(map)).run();
      return map;
    }
  }
  const saved = await db(env).prepare("SELECT value FROM meta WHERE key = 'points'").first();
  if (saved && saved.value) return JSON.parse(saved.value);
  throw new Error("Không đọc được problems.json để lấy điểm.");
}

function pointsOf(map, problemId) {
  const number = Number(map && map[problemId]);
  if (!number || number < 0) return 100;
  return number;
}

async function touchUser(env, user) {
  const now = nowIso();
  await db(env).prepare(`
    INSERT INTO users (email, name, picture, created_at, last_login)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(email) DO UPDATE SET name = excluded.name, picture = excluded.picture, last_login = excluded.last_login
  `).bind(user.email, user.name, user.picture, now, now).run();
}

async function expireStale(env) {
  const cutoff = new Date(Date.now() - STALE_MS).toISOString();
  await db(env).prepare(`
    UPDATE submissions
    SET verdict = 'SYSTEM', message = 'Hết thời gian chờ máy chấm.', finished_at = ?
    WHERE verdict = 'QUEUED' AND created_at < ?
  `).bind(nowIso(), cutoff).run();
}

async function trimHistory(env, email) {
  await db(env).prepare(`
    DELETE FROM submissions
    WHERE email = ? AND id NOT IN (
      SELECT id FROM submissions WHERE email = ? ORDER BY created_at DESC LIMIT ?
    )
  `).bind(email, email, HISTORY_LIMIT).run();
}

function reportRows(value) {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  try {
    const parsed = JSON.parse(String(value));
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    return [];
  }
}

function submitPercent(row) {
  if (String(row.mode) !== "submit") return null;
  const verdict = String(row.verdict || "");
  if (!verdict || verdict === "QUEUED" || verdict === "SYSTEM") return null;
  if (verdict === "AC") return 100;
  const report = reportRows(row.public_report);
  let visible = 0;
  let passed = 0;
  for (const item of report) {
    if (!item || item.hidden === true || item.hidden === "true") continue;
    visible++;
    if (item.ok === true || item.ok === "true") passed++;
  }
  if (!visible) return 0;
  return Math.round(passed * 100 / visible);
}

function scoreOf(verdict, report, passed, total) {
  if (verdict === "AC") return 100;
  if (!verdict || verdict === "QUEUED" || verdict === "SYSTEM") return null;
  const count = Number(total) || 0;
  if (count > 0) return Math.round((Number(passed) || 0) * 100 / count);
  return submitPercent({ mode: "submit", verdict, public_report: report });
}

function compareStanding(a, b) {
  if (b.points !== a.points) return b.points - a.points;
  if (b.solved !== a.solved) return b.solved - a.solved;
  if (a.attempts !== b.attempts) return a.attempts - b.attempts;
  if (a.lastAt < b.lastAt) return -1;
  if (a.lastAt > b.lastAt) return 1;
  if (a.email < b.email) return -1;
  if (a.email > b.email) return 1;
  return 0;
}

async function standings(env) {
  const rows = await db(env).prepare(`
    SELECT email,
      SUM(points) AS points,
      SUM(CASE WHEN solved_at IS NOT NULL AND solved_at != '' THEN 1 ELSE 0 END) AS solved,
      SUM(attempts) AS attempts,
      MAX(CASE WHEN solved_at IS NOT NULL AND solved_at != '' THEN solved_at ELSE '' END) AS last_at
    FROM solves
    GROUP BY email
  `).all();
  const list = [];
  for (const row of rows.results || []) {
    const item = {
      email: String(row.email || "").toLowerCase(),
      points: Math.round(Number(row.points) || 0),
      solved: Number(row.solved) || 0,
      attempts: Number(row.attempts) || 0,
      lastAt: String(row.last_at || "")
    };
    if (!item.email || (!item.attempts && !item.points && !item.solved)) continue;
    list.push(item);
  }
  list.sort(compareStanding);
  return list;
}

function standingOf(list, email) {
  const index = list.findIndex((row) => row.email === email);
  const row = index >= 0 ? list[index] : null;
  return {
    place: index >= 0 ? index + 1 : 0,
    total: list.length,
    points: row ? row.points : 0,
    solved: row ? row.solved : 0,
    attempts: row ? row.attempts : 0,
    lastAt: row ? row.lastAt : ""
  };
}

async function rankRows(env, list) {
  const users = await db(env).prepare("SELECT email, name FROM users").all();
  const names = {};
  for (const row of users.results || []) names[String(row.email).toLowerCase()] = String(row.name || row.email);
  return list.slice(0, 10).map((row, index) => ({
    place: index + 1,
    name: names[row.email] || "Sinh viên",
    points: row.points,
    solved: row.solved,
    attempts: row.attempts,
    lastAt: row.lastAt
  }));
}

async function recentSubmits(env) {
  const recentRows = await db(env).prepare(`
    SELECT s.email, s.problem_id, s.score, s.finished_at, u.name
    FROM submissions s
    LEFT JOIN users u ON u.email = s.email
    WHERE s.mode = 'submit' AND s.finished_at IS NOT NULL AND s.finished_at != ''
    ORDER BY s.finished_at DESC
    LIMIT 10
  `).all();
  return (recentRows.results || []).map((row) => ({
    name: String(row.name || "Sinh viên"),
    problemId: String(row.problem_id || ""),
    score: row.score == null ? null : Number(row.score) || 0,
    at: String(row.finished_at || "")
  }));
}

async function historyItems(env, email) {
  const rows = await db(env).prepare(`
    SELECT id, problem_id, language, mode, verdict, message, created_at, finished_at, source, score, run_ms, compile_ms, memory_bytes, unfocus
    FROM submissions WHERE email = ?
    ORDER BY created_at DESC LIMIT ?
  `).bind(email, HISTORY_LIMIT).all();
  return (rows.results || []).map((row) => ({
    id: String(row.id),
    problemId: String(row.problem_id),
    language: String(row.language),
    mode: String(row.mode),
    verdict: String(row.verdict || ""),
    message: String(row.message || ""),
    createdAt: String(row.created_at || ""),
    finishedAt: row.finished_at ? String(row.finished_at) : "",
    source: String(row.source || ""),
    score: row.score == null ? null : Number(row.score) || 0,
    runMs: Number(row.run_ms) || 0,
    compileMs: Number(row.compile_ms) || 0,
    memoryBytes: Number(row.memory_bytes) || 0,
    unfocus: row.unfocus == null ? null : Number(row.unfocus) || 0
  }));
}

async function solveItems(env, email) {
  const rows = await db(env).prepare(`
    SELECT problem_id, points, attempts, solved_at, score, fails, keystrokes, unfocus, updated_at
    FROM solves WHERE email = ?
    ORDER BY updated_at DESC
  `).bind(email).all();
  return (rows.results || []).map((row) => ({
    problemId: String(row.problem_id),
    points: Number(row.points) || 0,
    attempts: Number(row.attempts) || 0,
    solvedAt: row.solved_at ? String(row.solved_at) : "",
    score: row.score == null ? 0 : Number(row.score) || 0,
    fails: Number(row.fails) || 0,
    keystrokes: row.keystrokes == null ? null : Number(row.keystrokes) || 0,
    unfocus: row.unfocus == null ? null : Number(row.unfocus) || 0,
    updatedAt: row.updated_at ? String(row.updated_at) : ""
  }));
}

async function handleMe(env, user) {
  await touchUser(env, user);
  await expireStale(env);
  const solved = await solveItems(env, user.email);
  const standing = standingOf(await standings(env), user.email);
  return { ok: true, email: user.email, name: user.name, picture: user.picture, solved, standing };
}

async function handleStanding(env, user) {
  const standing = standingOf(await standings(env), user.email);
  return { ok: true, ...standing };
}

async function handleSummary(env) {
  const list = await standings(env);
  return { ok: true, rank: await rankRows(env, list), recent: await recentSubmits(env) };
}

async function handleHistory(env, user) {
  await expireStale(env);
  return { ok: true, items: await historyItems(env, user.email) };
}

async function handleBoard(env, user) {
  await expireStale(env);
  const list = await standings(env);
  const [rank, recent, items, solves] = await Promise.all([
    rankRows(env, list),
    recentSubmits(env),
    historyItems(env, user.email),
    solveItems(env, user.email)
  ]);
  return {
    ok: true,
    standing: standingOf(list, user.email),
    rank,
    recent,
    items,
    solves
  };
}

function statusPayload(row) {
  let report = [];
  try {
    report = row.public_report ? JSON.parse(row.public_report) : [];
  } catch (err) {
    report = [];
  }
  return {
    ok: true,
    submissionId: String(row.id),
    problemId: String(row.problem_id),
    language: String(row.language),
    mode: String(row.mode),
    verdict: String(row.verdict || ""),
    message: String(row.message || ""),
    compileLog: String(row.compile_log || ""),
    publicReport: report,
    createdAt: String(row.created_at || ""),
    finishedAt: row.finished_at ? String(row.finished_at) : "",
    score: row.score == null ? null : Number(row.score) || 0,
    runMs: Number(row.run_ms) || 0,
    compileMs: Number(row.compile_ms) || 0,
    memoryBytes: Number(row.memory_bytes) || 0,
    passedCases: row.passed_cases == null ? null : Number(row.passed_cases),
    totalCases: row.total_cases == null ? null : Number(row.total_cases),
    caseScope: String(row.case_scope || "")
  };
}

async function handleStatus(env, user, body) {
  await expireStale(env);
  const id = String(body.submissionId || "");
  const row = await db(env).prepare("SELECT * FROM submissions WHERE id = ?").bind(id).first();
  if (!row) return { ok: false, error: "not_found", message: "Không thấy lượt nộp." };
  if (String(row.email).toLowerCase() !== user.email) {
    return { ok: false, error: "forbidden", message: "Không xem được lượt nộp của người khác." };
  }
  return statusPayload(row);
}

async function triggerJudge(env, request, fields) {
  const servers = judgeServers(env);
  if (!servers.length) throw new Error("Chưa cấu hình JUDGE_SERVERS.");
  const secret = String(env.JUDGE_SECRET || "");
  if (!secret) throw new Error("Chưa cấu hình JUDGE_SECRET.");
  const callback = callbackUrl(env, request);
  if (!callback) throw new Error("Chưa cấu hình CALLBACK_URL.");
  const saved = await db(env).prepare("SELECT value FROM meta WHERE key = 'judge_cursor'").first();
  let cursor = Number(saved && saved.value) || 0;
  if (cursor < 0) cursor = 0;
  let lastError = "Không gọi được máy chấm.";
  let allBusy = true;
  for (let n = 0; n < servers.length; n++) {
    const url = servers[(cursor + n) % servers.length];
    try {
      const response = await fetch(url + "/grade", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + secret },
        body: JSON.stringify({
          secret,
          submission_id: fields.submission_id,
          problem_id: fields.problem_id,
          language: fields.language,
          mode: fields.mode,
          source_b64: fields.source_b64 || "",
          callback_url: callback
        })
      });
      if (response.status === 200 || response.status === 202) {
        await db(env).prepare("INSERT INTO meta (key, value) VALUES ('judge_cursor', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
          .bind(String((cursor + n + 1) % servers.length)).run();
        return;
      }
      allBusy = allBusy && response.status === 503;
      lastError = response.status === 503 ? "Máy chấm đang bận." : "Máy chấm " + url + " trả về mã " + response.status + ".";
    } catch (err) {
      allBusy = false;
      lastError = cleanError(err);
    }
  }
  if (allBusy) throw new Error("Mọi máy chấm đang bận. Hãy thử lại sau ít phút.");
  throw new Error(lastError);
}

async function handleSubmit(env, request, user, body) {
  const problemId = String(body.problemId || "");
  const language = String(body.language || "").toLowerCase();
  const mode = String(body.mode || "");
  const source = String(body.source || "");
  if (!/^[A-Z][A-Z0-9-]{1,30}$/.test(problemId)) {
    return { ok: false, error: "bad_request", message: "Mã bài không hợp lệ." };
  }
  if (!LANGS.has(language)) {
    return { ok: false, error: "bad_request", message: "Chỉ hỗ trợ C, C++, Python và Java." };
  }
  if (mode !== "precheck" && mode !== "submit") {
    return { ok: false, error: "bad_request", message: "Chế độ chấm không hợp lệ." };
  }
  if (!source.trim()) return { ok: false, error: "bad_request", message: "Hãy viết mã trước khi chạy." };
  if (source.length > 30000) return { ok: false, error: "bad_request", message: "Mã nguồn vượt quá 30000 ký tự." };
  const keystrokes = mode === "submit" ? validKeystrokes(body.keystrokes, source.length) : null;
  const unfocus = validUnfocus(body.unfocus);

  await touchUser(env, user);
  await expireStale(env);
  const queued = await db(env).prepare(`
    SELECT id FROM submissions WHERE email = ? AND verdict = 'QUEUED' LIMIT 1
  `).bind(user.email).first();
  if (queued) return { ok: false, error: "busy", message: "Bạn đang có một lượt chấm. Hãy đợi lượt đó xong." };

  const since = new Date(Date.now() - HOUR_MS).toISOString();
  const counts = await db(env).prepare(`
    SELECT mode, COUNT(*) AS n FROM submissions
    WHERE email = ? AND created_at >= ?
    GROUP BY mode
  `).bind(user.email, since).all();
  let recentSubmit = 0;
  let recentCheck = 0;
  for (const row of counts.results || []) {
    if (row.mode === "submit") recentSubmit = Number(row.n) || 0;
    if (row.mode === "precheck") recentCheck = Number(row.n) || 0;
  }
  const submitLimit = hourLimit(env, "MAX_SUBMIT_PER_HOUR", 5);
  const checkLimit = hourLimit(env, "MAX_CHECK_PER_HOUR", 10);
  if (mode === "submit" && recentSubmit >= submitLimit) {
    return { ok: false, error: "rate", message: "Bạn đã hết " + submitLimit + " lần Submit trong một giờ. Hãy thử lại sau." };
  }
  if (mode === "precheck" && recentCheck >= checkLimit) {
    return { ok: false, error: "rate", message: "Bạn đã hết " + checkLimit + " lần Check trong một giờ. Hãy thử lại sau." };
  }

  const id = crypto.randomUUID();
  const createdAt = nowIso();
  const inserted = await db(env).prepare(`
    INSERT INTO submissions (id, email, problem_id, language, mode, verdict, message, created_at, source, keystrokes, unfocus)
    SELECT ?, ?, ?, ?, ?, 'QUEUED', 'Đang chờ máy chấm.', ?, ?, ?, ?
    WHERE NOT EXISTS (SELECT 1 FROM submissions WHERE email = ? AND verdict = 'QUEUED')
  `).bind(id, user.email, problemId, language, mode, createdAt, source, keystrokes, unfocus, user.email).run();
  if (!inserted.meta || !inserted.meta.changes) {
    return { ok: false, error: "busy", message: "Bạn đang có một lượt chấm. Hãy đợi lượt đó xong." };
  }
  await trimHistory(env, user.email);
  await watchSubmission(env, id, createdAt);
  try {
    await triggerJudge(env, request, {
      submission_id: id,
      problem_id: problemId,
      language,
      mode,
      source_b64: sourceB64(source)
    });
  } catch (err) {
    const message = cleanError(err);
    await db(env).prepare(`
      UPDATE submissions SET verdict = 'SYSTEM', message = ?, finished_at = ? WHERE id = ? AND verdict = 'QUEUED'
    `).bind(message, nowIso(), id).run();
    await notifyWait(env, id);
    return { ok: false, error: "judge", message };
  }
  return { ok: true, submissionId: id, verdict: "QUEUED", message: "Đã gửi máy chấm." };
}

async function handleSource(env, body) {
  if (!sameSecret(body.secret, env.JUDGE_SECRET)) {
    return { ok: false, error: "forbidden", message: "Từ chối." };
  }
  const id = String(body.submissionId || "");
  if (!/^[A-Za-z0-9-]{8,80}$/.test(id)) {
    return { ok: false, error: "bad_request", message: "Mã lượt nộp không hợp lệ." };
  }
  const row = await db(env).prepare("SELECT source FROM submissions WHERE id = ?").bind(id).first();
  if (!row) return { ok: false, error: "not_found", message: "Không thấy lượt nộp." };
  if (!row.source) return { ok: false, error: "not_found", message: "Lượt nộp không có mã nguồn." };
  return { ok: true, source: String(row.source) };
}

async function handleCallback(env, body) {
  if (!sameSecret(body.secret, env.JUDGE_SECRET)) {
    return { ok: false, error: "forbidden", message: "Từ chối callback." };
  }
  const verdict = String(body.verdict || "");
  if (!VERDICTS.has(verdict) || verdict === "QUEUED") {
    return { ok: false, error: "bad_request", message: "Verdict không hợp lệ." };
  }
  const id = String(body.submissionId || "");
  const row = await db(env).prepare("SELECT * FROM submissions WHERE id = ?").bind(id).first();
  if (!row) return { ok: false, error: "not_found", message: "Không thấy lượt nộp." };
  if (String(row.verdict) !== "QUEUED") {
    await notifyWait(env, id);
    return { ok: true, duplicate: true };
  }

  let report = JSON.stringify(body.publicReport || []);
  if (report.length > 20000) report = report.slice(0, 20000);
  const passedCases = Math.max(0, Math.round(Number(body.passedCases) || 0));
  const totalCases = Math.max(0, Math.round(Number(body.totalCases) || 0));
  const score = scoreOf(verdict, body.publicReport || [], passedCases, totalCases);
  const finishedAt = nowIso();
  const updated = await db(env).prepare(`
    UPDATE submissions SET
      verdict = ?, message = ?, finished_at = ?, public_report = ?, compile_log = ?,
      score = ?, run_ms = ?, compile_ms = ?, memory_bytes = ?,
      passed_cases = ?, total_cases = ?, case_scope = ?
    WHERE id = ? AND verdict = 'QUEUED'
  `).bind(
    verdict,
    clipText(body.message || "", 500),
    finishedAt,
    report,
    clipText(body.compileLog || "", 4000),
    score,
    Math.max(0, Math.round(Number(body.runMs) || 0)),
    Math.max(0, Math.round(Number(body.compileMs) || 0)),
    Math.max(0, Math.round(Number(body.memoryBytes) || 0)),
    totalCases ? passedCases : null,
    totalCases || null,
    String(body.caseScope || ""),
    id
  ).run();
  if (!updated.meta || !updated.meta.changes) {
    await notifyWait(env, id);
    return { ok: true, duplicate: true };
  }

  if (String(row.mode) === "submit" && verdict !== "SYSTEM") {
    let map = {};
    try { map = await pointsMap(env); } catch (err) { map = {}; }
    const email = String(row.email).toLowerCase();
    const problemId = String(row.problem_id);
    const maxPoints = pointsOf(map, problemId);
    const existing = await db(env).prepare(`
      SELECT points, solved_at, fails FROM solves WHERE email = ? AND problem_id = ?
    `).bind(email, problemId).first();
    const alreadySolved = !!(existing && existing.solved_at);
    const accepted = verdict === "AC";
    const percent = accepted ? 100 : Math.max(0, Math.round(Number(score) || 0));
    const prevFails = Math.max(0, Math.round(Number(existing && existing.fails) || 0));
    let fails = prevFails;
    let points;
    let solvedAt;
    if (alreadySolved) {
      points = Math.round(Number(existing.points) || 0);
      solvedAt = String(existing.solved_at);
    } else if (accepted) {
      points = awardPoints(maxPoints, 100, fails);
      solvedAt = finishedAt;
    } else {
      fails = prevFails + 1;
      points = awardPoints(maxPoints, percent, fails);
      solvedAt = "";
    }
    await db(env).prepare(`
      INSERT INTO solves (email, problem_id, points, attempts, solved_at, score, best_verdict, run_ms, memory_bytes, updated_at, code, keystrokes, unfocus, fails)
      VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(email, problem_id) DO UPDATE SET
        points = excluded.points,
        attempts = solves.attempts + 1,
        solved_at = excluded.solved_at,
        score = excluded.score,
        best_verdict = excluded.best_verdict,
        run_ms = excluded.run_ms,
        memory_bytes = excluded.memory_bytes,
        updated_at = excluded.updated_at,
        code = excluded.code,
        keystrokes = excluded.keystrokes,
        unfocus = excluded.unfocus,
        fails = excluded.fails
    `).bind(
      email,
      problemId,
      points,
      solvedAt,
      percent,
      verdict,
      Math.max(0, Math.round(Number(body.runMs) || 0)),
      Math.max(0, Math.round(Number(body.memoryBytes) || 0)),
      finishedAt,
      String(row.source || ""),
      keystrokeCount(row.keystrokes),
      row.unfocus == null ? null : validUnfocus(row.unfocus),
      fails
    ).run();
  }
  await trimHistory(env, String(row.email || "").toLowerCase());
  await notifyWait(env, id);
  return { ok: true };
}

async function watchSubmission(env, submissionId, createdAt) {
  if (!env.WAIT) return;
  try {
    const stub = env.WAIT.get(env.WAIT.idFromName(submissionId));
    await stub.fetch("https://wait/watch", {
      method: "POST",
      body: JSON.stringify({ submissionId, createdAt })
    });
  } catch (err) {}
}

async function notifyWait(env, submissionId) {
  if (!env.WAIT) return;
  try {
    const row = await db(env).prepare("SELECT * FROM submissions WHERE id = ?").bind(submissionId).first();
    if (!row || String(row.verdict) === "QUEUED") return;
    const stub = env.WAIT.get(env.WAIT.idFromName(submissionId));
    await stub.fetch("https://wait/notify", {
      method: "POST",
      body: JSON.stringify(statusPayload(row))
    });
  } catch (err) {}
}

async function expireOne(env, submissionId) {
  const cutoff = new Date(Date.now() - STALE_MS).toISOString();
  await db(env).prepare(`
    UPDATE submissions
    SET verdict = 'SYSTEM', message = 'Hết thời gian chờ máy chấm.', finished_at = ?
    WHERE id = ? AND verdict = 'QUEUED' AND created_at < ?
  `).bind(nowIso(), submissionId, cutoff).run();
}

async function route(request, env) {
  if (request.method === "OPTIONS") return json({ ok: true });
  if (request.headers.get("Upgrade") === "websocket") {
    if (!env.WAIT) return json({ ok: false, error: "server", message: "Worker chưa gắn Durable Object." }, 503);
    const submissionId = new URL(request.url).searchParams.get("submission") || "";
    if (!/^[A-Za-z0-9-]{8,80}$/.test(submissionId)) {
      return json({ ok: false, error: "bad_request", message: "Mã lượt nộp không hợp lệ." }, 400);
    }
    return env.WAIT.get(env.WAIT.idFromName(submissionId)).fetch(request);
  }
  if (request.method === "GET") return json({ ok: true, service: "iai-codelab" });
  if (request.method !== "POST") return json({ ok: false, error: "bad_request", message: "Chỉ nhận POST." }, 405);
  let body;
  try {
    body = JSON.parse(await request.text());
  } catch (err) {
    return json({ ok: false, error: "bad_request", message: "Thiếu nội dung." });
  }
  const action = String(body.action || "");
  if (action === "callback") return json(await handleCallback(env, body));
  if (action === "source") return json(await handleSource(env, body));
  const user = await verifyUser(env, body.idToken);
  if (!user.ok) return json(user);
  if (action === "me") return json(await handleMe(env, user));
  if (action === "standing") return json(await handleStanding(env, user));
  if (action === "summary" || action === "leaderboard") return json(await handleSummary(env));
  if (action === "history") return json(await handleHistory(env, user));
  if (action === "board") return json(await handleBoard(env, user));
  if (action === "status") return json(await handleStatus(env, user, body));
  if (action === "submit") return json(await handleSubmit(env, request, user, body));
  return json({ ok: false, error: "bad_request", message: "Hành động không hợp lệ." });
}

export class SubmissionWait {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/watch" && request.method === "POST") {
      const body = await request.json();
      const submissionId = String(body.submissionId || "");
      const createdAt = String(body.createdAt || "");
      await this.state.storage.put("submissionId", submissionId);
      const created = parseTime(createdAt) || Date.now();
      await this.state.storage.setAlarm(created + STALE_MS);
      return new Response("ok");
    }
    if (url.pathname === "/notify" && request.method === "POST") {
      this.push(await request.json());
      return new Response("ok");
    }
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Cần WebSocket.", { status: 426 });
    }
    const submissionId = url.searchParams.get("submission") || "";
    const pair = new WebSocketPair();
    this.state.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({ submissionId, email: "" });
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async webSocketMessage(ws, message) {
    let body;
    try {
      body = JSON.parse(typeof message === "string" ? message : new TextDecoder().decode(message));
    } catch (err) {
      ws.send(JSON.stringify({ ok: false, error: "bad_request", message: "Thiếu nội dung." }));
      ws.close(1008, "bad");
      return;
    }
    const attached = ws.deserializeAttachment() || {};
    const submissionId = String(body.submissionId || "");
    if (!submissionId || submissionId !== attached.submissionId) {
      ws.send(JSON.stringify({ ok: false, error: "bad_request", message: "Mã lượt nộp không hợp lệ." }));
      ws.close(1008, "bad");
      return;
    }
    const user = await verifyUser(this.env, body.idToken);
    if (!user.ok) {
      ws.send(JSON.stringify(user));
      ws.close(1008, "auth");
      return;
    }
    await expireOne(this.env, submissionId);
    const row = await db(this.env).prepare("SELECT * FROM submissions WHERE id = ?").bind(submissionId).first();
    if (!row || String(row.email).toLowerCase() !== user.email) {
      ws.send(JSON.stringify({ ok: false, error: "not_found", message: "Không thấy lượt nộp." }));
      ws.close(1008, "missing");
      return;
    }
    ws.serializeAttachment({ submissionId, email: user.email });
    const payload = statusPayload(row);
    ws.send(JSON.stringify(payload));
    if (payload.verdict && payload.verdict !== "QUEUED") {
      ws.close(1000, "done");
      return;
    }
    const created = parseTime(row.created_at) || Date.now();
    await this.state.storage.put("submissionId", submissionId);
    await this.state.storage.setAlarm(created + STALE_MS);
  }

  push(payload) {
    const text = JSON.stringify(payload);
    for (const ws of this.state.getWebSockets()) {
      const info = ws.deserializeAttachment() || {};
      if (!info.email) continue;
      try {
        ws.send(text);
        ws.close(1000, "done");
      } catch (err) {}
    }
  }

  async alarm() {
    const submissionId = await this.state.storage.get("submissionId");
    if (!submissionId) return;
    await expireOne(this.env, submissionId);
    const row = await db(this.env).prepare("SELECT * FROM submissions WHERE id = ?").bind(submissionId).first();
    if (row && String(row.verdict) !== "QUEUED") this.push(statusPayload(row));
  }
}

export default {
  async fetch(request, env) {
    try {
      return await route(request, env);
    } catch (err) {
      return json({ ok: false, error: "server", message: cleanError(err) });
    }
  }
};
