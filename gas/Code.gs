var HEADERS_ = {
  Users: ["email", "name", "picture", "createdAt", "lastLogin"],
  Submissions: ["id", "email", "problemId", "language", "mode", "verdict", "message", "createdAt", "finishedAt", "publicReport", "compileLog", "source", "score", "runMs", "compileMs", "memoryBytes", "passedCases", "totalCases", "caseScope"],
  Solves: ["email", "problemId", "points", "attempts", "solvedAt", "score", "bestVerdict", "runMs", "memoryBytes", "updatedAt", "code"]
};
var HISTORY_LIMIT_ = 15;
var HEAVY_ = { source: 1, publicReport: 1, compileLog: 1, code: 1 };
var BOOK_ = null;
var SHEETS_READY_ = false;

var VERDICTS_ = { AC: 1, WA: 1, TLE: 1, RE: 1, CE: 1, OLE: 1, SYSTEM: 1, QUEUED: 1 };
var LANGS_ = { c: 1, cpp: 1, python: 1, java: 1 };
var STALE_MS_ = 12 * 60 * 1000;
var RUN_GRACE_MS_ = 60 * 1000;
var RUN_MATCH_MS_ = 45 * 1000;
var HOUR_MS_ = 60 * 60 * 1000;
var MAX_PUBLIC_PER_HOUR_ = 10;
var MAX_SUBMIT_PER_HOUR_ = 5;
var READ_TTL_ = 15;
var POINTS_TTL_ = 600;

function doGet() {
  return json_({ ok: true, service: "vnu-codelab" });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return json_({ ok: false, error: "bad_request", message: "Thiếu nội dung." });
    }
    var body = JSON.parse(e.postData.contents);
    var action = String(body.action || "");
    if (action === "callback") return json_(handleCallback_(body));
    if (action === "source") return json_(handleSource_(body));
    var user = verifyUser_(body.idToken);
    if (!user.ok) return json_(user);
    if (action === "me") return json_(handleMe_(user));
    if (action === "standing") return json_(handleStanding_(user));
    if (action === "leaderboard") return json_(handleLeaderboard_());
    if (action === "history") return json_(handleHistory_(user));
    if (action === "status") return json_(handleStatus_(user, body));
    if (action === "submit") return json_(handleSubmit_(user, body));
    return json_({ ok: false, error: "bad_request", message: "Hành động không hợp lệ." });
  } catch (err) {
    return json_({ ok: false, error: "server", message: cleanError_(err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function cleanError_(err) {
  var message = String((err && err.message) || err || "Lỗi máy chủ");
  message = message.replace(/github_pat_\w+/g, "[token]");
  message = message.replace(/Bearer\s+\S+/g, "Bearer [token]");
  if (message.length > 300) message = message.slice(0, 300);
  return message;
}

function prop_(key) {
  return PropertiesService.getScriptProperties().getProperty(key) || "";
}

function readCache_(key) {
  var raw = CacheService.getScriptCache().get(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (err) {
    return null;
  }
}

function writeCache_(key, value) {
  var raw = JSON.stringify(value);
  if (raw.length > 90000) return;
  CacheService.getScriptCache().put(key, raw, READ_TTL_);
}

function userCacheKey_(kind, email) {
  return kind + "-v1-" + String(email || "").toLowerCase();
}

function forgetUser_(email) {
  CacheService.getScriptCache().removeAll([
    userCacheKey_("me", email),
    "me-v3-" + String(email || "").toLowerCase(),
    userCacheKey_("history", email),
    "leaderboard-v1",
    "standings-v1"
  ]);
}

function pointsMap_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get("problem-points-v1");
  if (hit) return JSON.parse(hit);
  var url = prop_("PROBLEMS_URL");
  var fresh = null;
  if (url) {
    var response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (response.getResponseCode() === 200) {
      var data = JSON.parse(response.getContentText());
      var list = data.problems || [];
      fresh = {};
      for (var i = 0; i < list.length; i++) {
        var id = String(list[i].id || "");
        var number = Number(list[i].points);
        if (!/^[A-Z][A-Z0-9-]{1,30}$/.test(id) || !number || number < 0) continue;
        fresh[id] = number;
      }
      var raw = JSON.stringify(fresh);
      cache.put("problem-points-v1", raw, POINTS_TTL_);
      PropertiesService.getScriptProperties().setProperty("POINTS_CACHE", raw);
      return fresh;
    }
  }
  var saved = prop_("POINTS_CACHE");
  if (saved) return JSON.parse(saved);
  throw new Error("Không đọc được problems.json để lấy điểm.");
}

function verifyUser_(idToken) {
  if (!idToken || String(idToken).length < 20) {
    return { ok: false, error: "auth", message: "Hãy đăng nhập bằng tài khoản Google." };
  }
  var response = UrlFetchApp.fetch(
    "https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(idToken),
    { muteHttpExceptions: true }
  );
  if (response.getResponseCode() !== 200) {
    return { ok: false, error: "auth", message: "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại." };
  }
  var info = JSON.parse(response.getContentText());
  var clientId = prop_("GOOGLE_CLIENT_ID");
  if (clientId && info.aud !== clientId) {
    return { ok: false, error: "auth", message: "Token không dành cho ứng dụng này." };
  }
  if (String(info.email_verified) !== "true") {
    return { ok: false, error: "auth", message: "Email Google chưa được xác minh." };
  }
  var domain = (prop_("ALLOWED_DOMAIN") || "vnu.edu.vn").toLowerCase();
  var email = String(info.email || "").toLowerCase();
  if (!email || email.slice(-domain.length - 1) !== "@" + domain) {
    return { ok: false, error: "domain", message: "Chỉ tài khoản @" + domain + " mới được vào hệ thống." };
  }
  var hd = String(info.hd || "").toLowerCase();
  if (hd && hd !== domain) {
    return { ok: false, error: "domain", message: "Tài khoản không thuộc miền @" + domain + "." };
  }
  return {
    ok: true,
    email: email,
    name: clipText_(info.name || email, 80),
    picture: safePicture_(info.picture)
  };
}

function clipText_(value, limit) {
  var text = String(value || "").replace(/[\u0000-\u001F]/g, "").trim();
  if (text.length > limit) text = text.slice(0, limit);
  return text;
}

function safePicture_(url) {
  var value = String(url || "");
  if (value.indexOf("https://lh3.googleusercontent.com/") !== 0 &&
      value.indexOf("https://lh4.googleusercontent.com/") !== 0 &&
      value.indexOf("https://lh5.googleusercontent.com/") !== 0 &&
      value.indexOf("https://lh6.googleusercontent.com/") !== 0) {
    return "";
  }
  return value.slice(0, 400);
}

function spreadsheet_() {
  if (BOOK_) return BOOK_;
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty("SHEET_ID");
  if (id) {
    BOOK_ = SpreadsheetApp.openById(id);
    return BOOK_;
  }
  var created = SpreadsheetApp.create("IAI CodeLab Data");
  props.setProperty("SHEET_ID", created.getId());
  ensureSheets_(created);
  SHEETS_READY_ = true;
  BOOK_ = created;
  return BOOK_;
}

function ensureHeaders_(sheet, headers) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    return;
  }
  var width = Math.max(sheet.getLastColumn(), 1);
  var current = sheet.getRange(1, 1, 1, width).getValues()[0];
  var have = {};
  var used = 0;
  for (var i = 0; i < current.length; i++) {
    var label = String(current[i] || "");
    if (!label) continue;
    have[label] = true;
    used = i + 1;
  }
  var extra = [];
  for (var h = 0; h < headers.length; h++) {
    if (!have[headers[h]]) extra.push(headers[h]);
  }
  if (extra.length) sheet.getRange(1, used + 1, 1, extra.length).setValues([extra]);
}

function ensureSheets_(book) {
  var names = Object.keys(HEADERS_);
  for (var i = 0; i < names.length; i++) {
    var name = names[i];
    var sheet = book.getSheetByName(name);
    if (!sheet) sheet = book.insertSheet(name);
    ensureHeaders_(sheet, HEADERS_[name]);
  }
  var defaultSheet = book.getSheetByName("Sheet1");
  if (defaultSheet && book.getSheets().length > 1) book.deleteSheet(defaultSheet);
}

function sheet_(name) {
  var book = spreadsheet_();
  if (!SHEETS_READY_) {
    ensureSheets_(book);
    SHEETS_READY_ = true;
  }
  return book.getSheetByName(name);
}

function headerMap_(sheet) {
  var width = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, width).getValues()[0];
  var index = {};
  for (var i = 0; i < headers.length; i++) {
    var label = String(headers[i] || "");
    if (label) index[label] = i + 1;
  }
  return index;
}

function sheetText_(value) {
  var text = String(value == null ? "" : value);
  if (text.length > 50000) text = text.slice(0, 50000);
  var first = text.charAt(0);
  if (first === "=" || first === "+" || first === "-" || first === "@") return "'" + text;
  return text;
}

function setCells_(sheet, rowNumber, updates) {
  var width = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, width).getValues()[0];
  var cols = [];
  for (var c = 0; c < headers.length; c++) {
    var label = String(headers[c] || "");
    if (!label || !Object.prototype.hasOwnProperty.call(updates, label)) continue;
    cols.push(c);
  }
  if (!cols.length) return;
  var groups = [];
  var start = cols[0];
  var prev = cols[0];
  for (var i = 1; i < cols.length; i++) {
    if (cols[i] === prev + 1) {
      prev = cols[i];
      continue;
    }
    groups.push([start, prev]);
    start = prev = cols[i];
  }
  groups.push([start, prev]);
  for (var g = 0; g < groups.length; g++) {
    var from = groups[g][0];
    var to = groups[g][1];
    var values = [];
    for (var col = from; col <= to; col++) {
      var name = String(headers[col] || "");
      var value = updates[name];
      values.push(name === "code" ? sheetText_(value) : value);
    }
    sheet.getRange(rowNumber, from + 1, 1, values.length).setValues([values]);
  }
}

function appendByHeader_(name, values) {
  var sheet = sheet_(name);
  var width = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, width).getValues()[0];
  var row = [];
  for (var i = 0; i < headers.length; i++) {
    var label = String(headers[i] || "");
    var value = label && values[label] != null ? values[label] : "";
    row.push(label === "code" ? sheetText_(value) : value);
  }
  sheet.getRange(sheet.getLastRow() + 1, 1, 1, row.length).setValues([row]);
}

function trimHistory_(email) {
  var sheet = sheet_("Submissions");
  var all = rows_("Submissions", HEAVY_);
  var mine = [];
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].email).toLowerCase() !== email) continue;
    mine.push(all[i]);
  }
  if (mine.length <= HISTORY_LIMIT_) return;
  mine.sort(function (a, b) { return parseTime_(a.createdAt) - parseTime_(b.createdAt); });
  var doomed = mine.slice(0, mine.length - HISTORY_LIMIT_).map(function (row) { return row._row; });
  doomed.sort(function (a, b) { return b - a; });
  for (var d = 0; d < doomed.length; d++) sheet.deleteRow(doomed[d]);
}

function rows_(name, omit) {
  var sheet = sheet_(name);
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var lastRow = sheet.getLastRow();
  var header = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  if (lastRow < 2) return [];
  var cols = [];
  for (var c = 0; c < header.length; c++) {
    var label = String(header[c] || "");
    if (!label || (omit && omit[label])) continue;
    cols.push(c);
  }
  if (!cols.length) return [];
  var blocks = [];
  var start = cols[0];
  var prev = cols[0];
  for (var i = 1; i < cols.length; i++) {
    if (cols[i] === prev + 1) {
      prev = cols[i];
      continue;
    }
    blocks.push([start, prev]);
    start = prev = cols[i];
  }
  blocks.push([start, prev]);
  var packed = [];
  for (var b = 0; b < blocks.length; b++) {
    var from = blocks[b][0];
    var to = blocks[b][1];
    packed.push({
      from: from,
      values: sheet.getRange(2, from + 1, lastRow - 1, to - from + 1).getValues()
    });
  }
  var out = [];
  for (var r = 0; r < lastRow - 1; r++) {
    var item = { _row: r + 2 };
    var empty = true;
    for (var p = 0; p < packed.length; p++) {
      var block = packed[p];
      for (var k = 0; k < block.values[r].length; k++) {
        var name = String(header[block.from + k] || "");
        if (!name) continue;
        var value = block.values[r][k];
        item[name] = value;
        if (value !== "" && value !== null) empty = false;
      }
    }
    if (!empty) out.push(item);
  }
  return out;
}

function cellAt_(sheet, rowNumber, header) {
  var index = headerMap_(sheet);
  var col = index[header];
  if (!col) return "";
  return sheet.getRange(rowNumber, col).getValue();
}

function fillHeavy_(row) {
  if (!row || row._heavy) return row;
  var sheet = sheet_("Submissions");
  var names = ["publicReport", "compileLog", "source"];
  for (var i = 0; i < names.length; i++) row[names[i]] = cellAt_(sheet, row._row, names[i]);
  row._heavy = true;
  return row;
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(25000);
  } catch (err) {
    throw new Error("Hệ thống đang bận vì nhiều người nộp cùng lúc. Hãy thử lại sau vài giây.");
  }
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function reconcileSolves_() {
  var cache = CacheService.getScriptCache();
  if (cache.get("solves-reconcile-v1")) return false;
  try { pointsMap_(); } catch (ignore) {}
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(5000);
  } catch (err) {
    return false;
  }
  try {
    if (cache.get("solves-reconcile-v1")) return false;
    var wrote = ensureSolves_();
    cache.put("solves-reconcile-v1", "1", 60);
    return wrote;
  } finally {
    lock.releaseLock();
  }
}

function nowIso_() {
  return new Date().toISOString();
}

function parseTime_(value) {
  if (value instanceof Date) return value.getTime();
  var parsed = Date.parse(value);
  return isNaN(parsed) ? 0 : parsed;
}

function touchUser_(user) {
  var all = rows_("Users");
  var now = nowIso_();
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].email).toLowerCase() === user.email) {
      sheet_("Users").getRange(all[i]._row, 2, 1, 4).setValues([[user.name, user.picture, all[i].createdAt || now, now]]);
      return;
    }
  }
  sheet_("Users").appendRow([user.email, user.name, user.picture, now, now]);
}

function expireStale_() {
  var all = rows_("Submissions", HEAVY_);
  var now = Date.now();
  var target = sheet_("Submissions");
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].verdict) !== "QUEUED") continue;
    if (now - parseTime_(all[i].createdAt) > STALE_MS_) {
      target.getRange(all[i]._row, 6, 1, 4).setValues([[
        "SYSTEM",
        "Hết thời gian chờ máy chấm.",
        all[i].createdAt,
        nowIso_()
      ]]);
    }
  }
}

function reportRows_(value) {
  if (Object.prototype.toString.call(value) === "[object Array]") return value;
  if (!value) return [];
  try {
    var parsed = JSON.parse(String(value));
    return Object.prototype.toString.call(parsed) === "[object Array]" ? parsed : [];
  } catch (err) {
    return [];
  }
}

function submitPercent_(row) {
  if (String(row.mode) !== "submit") return null;
  var verdict = String(row.verdict || "");
  if (!verdict || verdict === "QUEUED" || verdict === "SYSTEM") return null;
  if (verdict === "AC") return 100;
  var report = reportRows_(row.publicReport);
  var visible = 0;
  var passed = 0;
  for (var i = 0; i < report.length; i++) {
    var item = report[i] || {};
    if (item.hidden === true || item.hidden === "true") continue;
    visible++;
    if (item.ok === true || item.ok === "true") passed++;
  }
  if (!visible) return 0;
  return Math.round(passed * 100 / visible);
}

function handleMe_(user) {
  var cacheKey = "me-v3-" + user.email;
  var cached = readCache_(cacheKey);
  if (cached) return cached;
  if (reconcileSolves_()) forgetUser_(user.email);
  var data = withLock_(function () {
    touchUser_(user);
    expireStale_();
    var last = {};
    var submissions = rows_("Submissions", HEAVY_);
    for (var s = 0; s < submissions.length; s++) {
      if (String(submissions[s].email).toLowerCase() !== user.email) continue;
      if (String(submissions[s].mode) !== "submit") continue;
      var verdict = String(submissions[s].verdict || "");
      if (!verdict || verdict === "QUEUED" || verdict === "SYSTEM") continue;
      var raw = submissions[s].score;
      var percent = raw === "" || raw == null ? submitPercent_(submissions[s]) : Number(raw);
      if (percent == null || isNaN(percent)) continue;
      var problemId = String(submissions[s].problemId);
      var at = parseTime_(submissions[s].finishedAt || submissions[s].createdAt);
      if (!last[problemId] || at >= last[problemId].at) last[problemId] = { at: at, score: percent };
    }
    var solved = [];
    var seen = {};
    var all = rows_("Solves", HEAVY_);
    for (var i = 0; i < all.length; i++) {
      if (String(all[i].email).toLowerCase() !== user.email) continue;
      var id = String(all[i].problemId);
      seen[id] = true;
      var solvedAt = all[i].solvedAt ? String(all[i].solvedAt) : "";
      var stored = all[i].score === "" || all[i].score == null ? null : Number(all[i].score);
      var score = stored != null && !isNaN(stored) ? stored : 0;
      solved.push({
        problemId: id,
        points: Number(all[i].points) || 0,
        attempts: Number(all[i].attempts) || 0,
        solvedAt: solvedAt,
        score: score
      });
    }
    for (var key in last) {
      if (seen[key]) continue;
      solved.push({ problemId: key, points: 0, attempts: 1, solvedAt: "", score: last[key].score });
    }
    return { ok: true, email: user.email, name: user.name, picture: user.picture, solved: solved };
  });
  if (data && data.ok) writeCache_(cacheKey, data);
  return data;
}

function compareStanding_(a, b) {
  if (b.points !== a.points) return b.points - a.points;
  if (b.solved !== a.solved) return b.solved - a.solved;
  if (a.attempts !== b.attempts) return a.attempts - b.attempts;
  if (a.lastAt < b.lastAt) return -1;
  if (a.lastAt > b.lastAt) return 1;
  if (a.email < b.email) return -1;
  if (a.email > b.email) return 1;
  return 0;
}

function standings_() {
  var cached = readCache_("standings-v1");
  if (cached && cached.rows) return cached.rows;
  var board = {};
  var solves = rows_("Solves", HEAVY_);
  for (var s = 0; s < solves.length; s++) {
    var email = String(solves[s].email || "").toLowerCase();
    if (!email) continue;
    if (!board[email]) board[email] = { email: email, points: 0, solved: 0, attempts: 0, lastAt: "" };
    board[email].attempts += Number(solves[s].attempts) || 0;
    board[email].points += Math.round(Number(solves[s].points) || 0);
    if (solves[s].solvedAt) {
      board[email].solved += 1;
      var at = String(solves[s].solvedAt);
      if (!board[email].lastAt || at > board[email].lastAt) board[email].lastAt = at;
    }
  }
  var list = [];
  for (var key in board) {
    if (!board[key].attempts && !board[key].points && !board[key].solved) continue;
    list.push(board[key]);
  }
  list.sort(compareStanding_);
  writeCache_("standings-v1", { rows: list });
  return list;
}

function handleStanding_(user) {
  var list = standings_();
  var email = String(user.email || "").toLowerCase();
  var place = 0;
  var row = null;
  for (var i = 0; i < list.length; i++) {
    if (list[i].email !== email) continue;
    place = i + 1;
    row = list[i];
    break;
  }
  return {
    ok: true,
    place: place,
    total: list.length,
    points: row ? row.points : 0,
    solved: row ? row.solved : 0,
    attempts: row ? row.attempts : 0,
    lastAt: row ? row.lastAt : ""
  };
}

function handleLeaderboard_() {
  var hit = readCache_("leaderboard-v1");
  if (hit) return hit;
  if (reconcileSolves_()) CacheService.getScriptCache().remove("leaderboard-v1");
  hit = readCache_("leaderboard-v1");
  if (hit) return hit;
  var users = {};
  var userRows = rows_("Users");
  for (var i = 0; i < userRows.length; i++) {
    users[String(userRows[i].email).toLowerCase()] = {
      name: String(userRows[i].name || userRows[i].email),
      picture: safePicture_(userRows[i].picture)
    };
  }
  var board = {};
  var solves = rows_("Solves", HEAVY_);
  for (var s = 0; s < solves.length; s++) {
    var email = String(solves[s].email).toLowerCase();
    if (!board[email]) board[email] = { email: email, points: 0, solved: 0, attempts: 0, lastAt: "" };
    var attempts = Number(solves[s].attempts) || 0;
    board[email].attempts += attempts;
    board[email].points += Math.round(Number(solves[s].points) || 0);
    if (solves[s].solvedAt) {
      board[email].solved += 1;
      var at = String(solves[s].solvedAt);
      if (!board[email].lastAt || at > board[email].lastAt) board[email].lastAt = at;
    }
  }
  var list = [];
  for (var key in board) {
    if (!board[key].attempts && !board[key].points && !board[key].solved) continue;
    var profile = users[key] || { name: key, picture: "" };
    list.push({
      name: profile.name,
      picture: profile.picture,
      points: board[key].points,
      solved: board[key].solved,
      attempts: board[key].attempts,
      lastAt: board[key].lastAt
    });
  }
  list.sort(function (a, b) {
    if (b.points !== a.points) return b.points - a.points;
    if (b.solved !== a.solved) return b.solved - a.solved;
    if (a.attempts !== b.attempts) return a.attempts - b.attempts;
    if (a.lastAt < b.lastAt) return -1;
    if (a.lastAt > b.lastAt) return 1;
    return 0;
  });
  var top = list.slice(0, 100);
  var payload = { ok: true, updatedAt: nowIso_(), rows: top };
  writeCache_("leaderboard-v1", payload);
  return payload;
}

function handleHistory_(user) {
  var cached = readCache_(userCacheKey_("history", user.email));
  if (cached) return cached;
  var all = rows_("Submissions", HEAVY_);
  var mine = [];
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].email).toLowerCase() !== user.email) continue;
    mine.push(all[i]);
  }
  mine.sort(function (a, b) {
    return parseTime_(b.createdAt) - parseTime_(a.createdAt);
  });
  mine = mine.slice(0, HISTORY_LIMIT_);
  for (var h = 0; h < mine.length; h++) fillHeavy_(mine[h]);
  var items = mine.map(function (row) {
    return {
      id: String(row.id),
      problemId: String(row.problemId),
      language: String(row.language),
      mode: String(row.mode),
      verdict: String(row.verdict || ""),
      message: String(row.message || ""),
      createdAt: String(row.createdAt || ""),
      finishedAt: row.finishedAt ? String(row.finishedAt) : "",
      source: String(row.source || ""),
      score: row.score === "" || row.score == null ? null : Number(row.score) || 0,
      runMs: Number(row.runMs) || 0,
      compileMs: Number(row.compileMs) || 0,
      memoryBytes: Number(row.memoryBytes) || 0
    };
  });
  var data = { ok: true, items: items };
  writeCache_(userCacheKey_("history", user.email), data);
  return data;
}

function submissionById_(id) {
  var all = rows_("Submissions", HEAVY_);
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].id) !== id) continue;
    if (String(all[i].verdict || "") !== "QUEUED") fillHeavy_(all[i]);
    return all[i];
  }
  return null;
}

function statusPayload_(row) {
  var report = [];
  try {
    report = row.publicReport ? JSON.parse(row.publicReport) : [];
  } catch (ignore) {
    report = [];
  }
  return {
    ok: true,
    submissionId: String(row.id),
    problemId: String(row.problemId),
    language: String(row.language),
    mode: String(row.mode),
    verdict: String(row.verdict || ""),
    message: String(row.message || ""),
    compileLog: String(row.compileLog || ""),
    publicReport: report,
    createdAt: String(row.createdAt || ""),
    finishedAt: row.finishedAt ? String(row.finishedAt) : "",
    score: row.score === "" || row.score == null ? null : Number(row.score) || 0,
    runMs: Number(row.runMs) || 0,
    compileMs: Number(row.compileMs) || 0,
    memoryBytes: Number(row.memoryBytes) || 0,
    passedCases: row.passedCases === "" || row.passedCases == null ? null : Number(row.passedCases),
    totalCases: row.totalCases === "" || row.totalCases == null ? null : Number(row.totalCases),
    caseScope: String(row.caseScope || "")
  };
}

function handleStatus_(user, body) {
  var id = String(body.submissionId || "");
  var row = submissionById_(id);
  if (!row) return { ok: false, error: "not_found", message: "Không thấy lượt nộp." };
  if (String(row.email).toLowerCase() !== user.email) {
    return { ok: false, error: "forbidden", message: "Không xem được lượt nộp của người khác." };
  }
  if (judgeBackend_() !== "server" && String(row.verdict) === "QUEUED" && Date.now() - parseTime_(row.createdAt) >= 20000) {
    var message = clearMessage_(row, workflowRuns_());
    if (message) {
      withLock_(function () {
        var fresh = submissionById_(id);
        if (fresh && String(fresh.verdict) === "QUEUED") {
          var again = clearMessage_(fresh, workflowRuns_());
          if (again) clearQueued_(fresh, again);
        }
        if (fresh) row = fresh;
      });
    }
  }
  return statusPayload_(row);
}

function handleSubmit_(user, body) {
  var problemId = String(body.problemId || "");
  var language = String(body.language || "").toLowerCase();
  var mode = String(body.mode || "");
  var source = String(body.source || "");
  if (!/^[A-Z][A-Z0-9-]{1,30}$/.test(problemId)) {
    return { ok: false, error: "bad_request", message: "Mã bài không hợp lệ." };
  }
  if (!LANGS_[language]) {
    return { ok: false, error: "bad_request", message: "Chỉ hỗ trợ C, C++, Python và Java." };
  }
  if (mode !== "precheck" && mode !== "submit") {
    return { ok: false, error: "bad_request", message: "Chế độ chấm không hợp lệ." };
  }
  if (!source.trim()) {
    return { ok: false, error: "bad_request", message: "Hãy viết mã trước khi chạy." };
  }
  if (source.length > 30000) {
    return { ok: false, error: "bad_request", message: "Mã nguồn vượt quá 30000 ký tự." };
  }
  if (judgeBackend_() !== "server") {
    try { workflowRuns_(); } catch (ignore) {}
  }
  var queued = withLock_(function () {
    touchUser_(user);
    expireStale_();
    var all = rows_("Submissions", HEAVY_);
    var mine = [];
    for (var q = 0; q < all.length; q++) {
      if (String(all[q].email).toLowerCase() === user.email) mine.push(all[q]);
    }
    releaseQueued_(mine);
    var now = Date.now();
    var recentPublic = 0;
    var recentSubmit = 0;
    for (var i = 0; i < all.length; i++) {
      if (String(all[i].email).toLowerCase() !== user.email) continue;
      var created = parseTime_(all[i].createdAt);
      if (String(all[i].verdict) === "QUEUED" && now - created < STALE_MS_) {
        return { ok: false, error: "busy", message: "Bạn đang có một lượt chấm. Hãy đợi lượt đó xong." };
      }
      if (now - created >= HOUR_MS_) continue;
      if (String(all[i].mode) === "submit") recentSubmit++;
      else if (String(all[i].mode) === "precheck") recentPublic++;
    }
    var submitLimit = hourLimit_("MAX_SUBMIT_PER_HOUR", MAX_SUBMIT_PER_HOUR_);
    var checkLimit = hourLimit_("MAX_CHECK_PER_HOUR", MAX_PUBLIC_PER_HOUR_);
    if (mode === "submit" && recentSubmit >= submitLimit) {
      return { ok: false, error: "rate", message: "Bạn đã hết " + submitLimit + " lần Submit trong một giờ. Hãy thử lại sau." };
    }
    if (mode === "precheck" && recentPublic >= checkLimit) {
      return { ok: false, error: "rate", message: "Bạn đã hết " + checkLimit + " lần Check trong một giờ. Hãy thử lại sau." };
    }
    var id = Utilities.getUuid();
    var createdAt = nowIso_();
    appendByHeader_("Submissions", {
      id: id,
      email: user.email,
      problemId: problemId,
      language: language,
      mode: mode,
      verdict: "QUEUED",
      message: judgeBackend_() === "server" ? "Đang chờ máy chấm." : "Đang chờ GitHub Actions.",
      createdAt: createdAt,
      source: source
    });
    trimHistory_(user.email);
    return { ok: true, id: id };
  });
  if (!queued.ok) return queued;
  try {
    trigger_({
      submission_id: String(queued.id),
      problem_id: String(problemId),
      language: String(language),
      mode: String(mode),
      source_b64: sourceB64_(source)
    });
  } catch (err) {
    var message = cleanError_(err);
    try {
      withLock_(function () { markSubmission_(queued.id, "SYSTEM", message, "", ""); });
    } catch (ignore) {}
    forgetUser_(user.email);
    return { ok: false, error: "github", message: message };
  }
  forgetUser_(user.email);
  return { ok: true, submissionId: queued.id, verdict: "QUEUED", message: "Đã gửi máy chấm." };
}

function githubFetch_(path) {
  var owner = prop_("GH_OWNER");
  var repo = prop_("GH_REPO");
  var token = prop_("GH_TOKEN");
  if (!owner || !repo || !token) return null;
  try {
    var response = UrlFetchApp.fetch("https://api.github.com/repos/" + owner + "/" + repo + path, {
      method: "get",
      headers: {
        Authorization: "Bearer " + token,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "vnu-codelab"
      },
      muteHttpExceptions: true
    });
    if (response.getResponseCode() !== 200) return null;
    return JSON.parse(response.getContentText() || "{}");
  } catch (err) {
    return null;
  }
}

function workflowRuns_() {
  var cached = readCache_("gh-runs-v1");
  if (cached && cached.fetched) return cached.runs;
  var runs = null;
  var body = githubFetch_("/actions/workflows/judge.yml/runs?per_page=100");
  if (body && Object.prototype.toString.call(body.workflow_runs) === "[object Array]") {
    runs = [];
    var list = body.workflow_runs;
    for (var i = 0; i < list.length; i++) {
      var run = list[i] || {};
      runs.push({
        name: String(run.name || ""),
        title: String(run.display_title || ""),
        status: String(run.status || ""),
        conclusion: String(run.conclusion || ""),
        createdAt: String(run.created_at || "")
      });
    }
  }
  writeCache_("gh-runs-v1", { fetched: true, runs: runs });
  return runs;
}

function runAlive_(run) {
  var status = String(run.status || "");
  return status === "queued" || status === "in_progress" || status === "waiting" || status === "requested" || status === "pending";
}

function runMessage_(run) {
  var conclusion = String(run.conclusion || "");
  if (conclusion === "cancelled") return "Workflow bị hủy. Hãy chạy lại.";
  if (conclusion === "timed_out") return "Workflow hết giờ. Hãy chạy lại.";
  if (conclusion === "success") return "Workflow đã xong nhưng không ghi được kết quả. Hãy chạy lại.";
  return "Workflow dừng giữa chừng. Hãy chạy lại.";
}

function clearMessage_(row, runs) {
  if (!runs) return "";
  var id = String(row.id || "");
  var created = parseTime_(row.createdAt);
  var matched = null;
  for (var i = 0; i < runs.length; i++) {
    var label = runs[i].name + "\n" + runs[i].title;
    if (id && label.indexOf(id) !== -1) {
      matched = runs[i];
      break;
    }
  }
  if (matched) return runAlive_(matched) ? "" : runMessage_(matched);
  if (Date.now() - created < RUN_GRACE_MS_) return "";
  for (var k = 0; k < runs.length; k++) {
    var stamp = parseTime_(runs[k].createdAt);
    if (!stamp || Math.abs(stamp - created) > RUN_MATCH_MS_) continue;
    if (runAlive_(runs[k])) return "";
  }
  return "Không thấy workflow còn chạy. Hãy chạy lại.";
}

function clearQueued_(row, message) {
  markSubmission_(row.id, "SYSTEM", message, "", "");
  row.verdict = "SYSTEM";
  row.message = message;
  row.publicReport = "";
  row.compileLog = "";
  row.score = "";
  row.finishedAt = nowIso_();
  forgetUser_(row.email);
}

function releaseQueued_(rows) {
  if (judgeBackend_() === "server") return;
  var runs = null;
  var loaded = false;
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].verdict) !== "QUEUED") continue;
    if (!loaded) {
      runs = workflowRuns_();
      loaded = true;
    }
    var message = clearMessage_(rows[i], runs);
    if (message) clearQueued_(rows[i], message);
  }
}

function sourceB64_(source) {
  var encoded = Utilities.base64Encode(Utilities.newBlob(String(source), "text/plain; charset=utf-8").getBytes());
  return String(encoded || "").replace(/\s+/g, "");
}

function githubInputs_(fields) {
  var names = ["submission_id", "problem_id", "language", "mode"];
  var inputs = {};
  for (var i = 0; i < names.length; i++) {
    var key = names[i];
    var value = fields[key];
    if (value === null || value === undefined) {
      throw new Error("Thiếu " + key + " khi gửi GitHub.");
    }
    value = String(value);
    if (!value) throw new Error("Trường " + key + " đang rỗng.");
    inputs[key] = value;
  }
  var encoded = String(fields.source_b64 || "").replace(/\s+/g, "");
  if (encoded && encoded.length <= 60000) inputs.source_b64 = encoded;
  return inputs;
}

function githubDetail_(response) {
  var text = "";
  try {
    text = String(response.getContentText() || "");
  } catch (err) {
    text = "";
  }
  var message = text;
  try {
    var parsed = JSON.parse(text);
    if (parsed && parsed.message) message = String(parsed.message);
  } catch (err2) {}
  return message.replace(/\s+/g, " ").trim();
}

function hourLimit_(key, fallback) {
  var raw = String(prop_(key) || "").trim();
  if (!raw) return fallback;
  var number = Number(raw);
  if (!number || number < 1 || number > 10000) return fallback;
  return Math.floor(number);
}

function judgeBackend_() {
  var mode = String(prop_("JUDGE_BACKEND") || "github").toLowerCase();
  if (mode === "server" || mode === "isolate") return "server";
  return "github";
}

function judgeServers_() {
  var parts = String(prop_("JUDGE_SERVERS") || "").split(/[\s,;]+/);
  var list = [];
  for (var i = 0; i < parts.length; i++) {
    var url = String(parts[i] || "").replace(/\/+$/, "");
    if (url.indexOf("https://") !== 0 && url.indexOf("http://") !== 0) continue;
    list.push(url);
  }
  return list;
}

function callbackUrl_() {
  var url = String(prop_("GAS_CALLBACK_URL") || "").trim().replace(/\/+$/, "");
  if (url.indexOf("https://script.google.com/macros/") !== 0 || url.slice(-5) !== "/exec") return "";
  return url;
}

function triggerServer_(fields) {
  var servers = judgeServers_();
  if (!servers.length) throw new Error("Chưa cấu hình JUDGE_SERVERS.");
  var secret = prop_("JUDGE_SECRET");
  if (!secret) throw new Error("Chưa cấu hình JUDGE_SECRET.");
  var callback = callbackUrl_();
  if (!callback) throw new Error("Chưa cấu hình GAS_CALLBACK_URL.");
  var cursor = Number(prop_("JUDGE_CURSOR") || "0") || 0;
  if (cursor < 0) cursor = 0;
  var lastError = "Không gọi được máy chấm.";
  var allBusy = true;
  for (var n = 0; n < servers.length; n++) {
    var url = servers[(cursor + n) % servers.length];
    try {
      var response = UrlFetchApp.fetch(url + "/grade", {
        method: "post",
        contentType: "application/json",
        headers: { Authorization: "Bearer " + secret },
        payload: JSON.stringify({
          secret: secret,
          submission_id: fields.submission_id,
          problem_id: fields.problem_id,
          language: fields.language,
          mode: fields.mode,
          source_b64: fields.source_b64 || "",
          callback_url: callback
        }),
        muteHttpExceptions: true
      });
      var code = response.getResponseCode();
      if (code === 200 || code === 202) {
        PropertiesService.getScriptProperties().setProperty("JUDGE_CURSOR", String((cursor + n + 1) % servers.length));
        return;
      }
      allBusy = allBusy && code === 503;
      lastError = code === 503 ? "Máy chấm đang bận." : "Máy chấm " + url + " trả về mã " + code + ".";
    } catch (err) {
      allBusy = false;
      lastError = cleanError_(err);
    }
  }
  if (allBusy) throw new Error("Mọi máy chấm đang bận. Hãy thử lại sau ít phút.");
  throw new Error(lastError);
}

function trigger_(fields) {
  if (judgeBackend_() === "server") {
    triggerServer_(fields);
    return;
  }
  var owner = prop_("GH_OWNER");
  var repo = prop_("GH_REPO");
  var token = prop_("GH_TOKEN");
  if (!owner || !repo || !token) {
    throw new Error("Máy chủ chưa cấu hình GitHub. Hãy chạy hàm configure.");
  }
  var ref = String(prop_("GH_REF") || "main");
  var inputs = githubInputs_(fields);
  var payload = JSON.stringify({ ref: ref, inputs: inputs });
  var response = UrlFetchApp.fetch("https://api.github.com/repos/" + owner + "/" + repo + "/actions/workflows/judge.yml/dispatches", {
    method: "post",
    contentType: "application/json",
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "vnu-codelab"
    },
    payload: payload,
    muteHttpExceptions: true
  });
  var code = response.getResponseCode();
  if (code === 204 || code === 200) return;
  var detail = githubDetail_(response);
  if (code === 401 || code === 403) {
    throw new Error("GitHub từ chối token. PAT cần quyền Actions: Read and write trên repo private.");
  }
  if (code === 404) {
    throw new Error("Không thấy workflow judge.yml trên nhánh " + ref + ". " + detail);
  }
  if (code === 422) {
    throw new Error("GitHub không nhận yêu cầu trên nhánh " + ref + ". " + (detail || "Kiểm tra workflow_dispatch trong judge.yml."));
  }
  throw new Error("GitHub trả về mã " + code + ". " + detail);
}

function handleSource_(body) {
  var expected = prop_("JUDGE_SECRET");
  if (!sameSecret_(String(body.secret || ""), expected)) {
    return { ok: false, error: "forbidden", message: "Từ chối." };
  }
  var id = String(body.submissionId || "");
  if (!/^[A-Za-z0-9-]{8,80}$/.test(id)) {
    return { ok: false, error: "bad_request", message: "Mã lượt nộp không hợp lệ." };
  }
  var all = rows_("Submissions", HEAVY_);
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].id) !== id) continue;
    var source = String(cellAt_(sheet_("Submissions"), all[i]._row, "source") || "");
    if (!source) return { ok: false, error: "not_found", message: "Lượt nộp không có mã nguồn." };
    return { ok: true, source: source };
  }
  return { ok: false, error: "not_found", message: "Không thấy lượt nộp." };
}

function sameSecret_(given, expected) {
  if (!given || !expected || given.length !== expected.length) return false;
  var diff = 0;
  for (var i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

function handleCallback_(body) {
  var expected = prop_("JUDGE_SECRET");
  if (!sameSecret_(String(body.secret || ""), expected)) {
    return { ok: false, error: "forbidden", message: "Từ chối callback." };
  }
  var verdict = String(body.verdict || "");
  if (!VERDICTS_[verdict] || verdict === "QUEUED") {
    return { ok: false, error: "bad_request", message: "Verdict không hợp lệ." };
  }
  try { pointsMap_(); } catch (ignore) {}
  return withLock_(function () {
    var id = String(body.submissionId || "");
    var all = rows_("Submissions", HEAVY_);
    var row = null;
    for (var i = 0; i < all.length; i++) {
      if (String(all[i].id) === id) row = all[i];
    }
    if (!row) return { ok: false, error: "not_found", message: "Không thấy lượt nộp." };
    if (String(row.verdict) !== "QUEUED") return { ok: true, duplicate: true };
    var report = JSON.stringify(body.publicReport || []);
    if (report.length > 20000) report = report.slice(0, 20000);
    var log = clipText_(body.compileLog || "", 4000);
    var message = clipText_(body.message || "", 500);
    var passedCases = Math.max(0, Math.round(Number(body.passedCases) || 0));
    var totalCases = Math.max(0, Math.round(Number(body.totalCases) || 0));
    var score = scoreOf_(verdict, body.publicReport || [], passedCases, totalCases);
    var stats = {
      score: score,
      runMs: Math.max(0, Math.round(Number(body.runMs) || 0)),
      compileMs: Math.max(0, Math.round(Number(body.compileMs) || 0)),
      memoryBytes: Math.max(0, Math.round(Number(body.memoryBytes) || 0)),
      passedCases: passedCases,
      totalCases: totalCases,
      caseScope: String(body.caseScope || "")
    };
    markSubmission_(id, verdict, message, report, log, stats, row._row, row.createdAt);
    if (String(row.mode) === "submit" && verdict !== "SYSTEM") {
      recordAttempt_(String(row.email).toLowerCase(), String(row.problemId), verdict === "AC", {
        score: score,
        verdict: verdict,
        runMs: stats.runMs,
        memoryBytes: stats.memoryBytes,
        source: String(cellAt_(sheet_("Submissions"), row._row, "source") || "")
      });
    }
    trimHistory_(String(row.email || "").toLowerCase());
    forgetUser_(String(row.email || ""));
    return { ok: true };
  });
}

function scoreOf_(verdict, report, passed, total) {
  if (verdict === "AC") return 100;
  if (!verdict || verdict === "QUEUED" || verdict === "SYSTEM") return null;
  var count = Number(total) || 0;
  if (count > 0) return Math.round((Number(passed) || 0) * 100 / count);
  return submitPercent_({ mode: "submit", verdict: verdict, publicReport: report });
}

function markSubmission_(id, verdict, message, report, log, stats, rowNumber, createdAt) {
  stats = stats || {};
  if (!rowNumber) {
    var all = rows_("Submissions", HEAVY_);
    for (var i = 0; i < all.length; i++) {
      if (String(all[i].id) !== id) continue;
      rowNumber = all[i]._row;
      createdAt = all[i].createdAt;
      break;
    }
  }
  if (!rowNumber) return;
  setCells_(sheet_("Submissions"), rowNumber, {
    verdict: verdict,
    message: message,
    createdAt: createdAt || "",
    finishedAt: nowIso_(),
    publicReport: report,
    compileLog: log,
    score: stats.score == null ? "" : stats.score,
    runMs: stats.runMs || 0,
    compileMs: stats.compileMs || 0,
    memoryBytes: stats.memoryBytes || 0,
    passedCases: stats.totalCases ? stats.passedCases || 0 : "",
    totalCases: stats.totalCases || "",
    caseScope: stats.caseScope || ""
  });
}

function recordAttempt_(email, problemId, accepted, stats) {
  stats = stats || {};
  var all = rows_("Solves", HEAVY_);
  var full = pointsOf_(problemId);
  var score = accepted ? 100 : Math.max(0, Math.round(Number(stats.score) || 0));
  var now = nowIso_();
  var points = Math.round(full * score / 100);
  var solvedAt = accepted ? now : "";
  var fields = {
    points: points,
    score: score,
    solvedAt: solvedAt,
    bestVerdict: String(stats.verdict || ""),
    runMs: Number(stats.runMs) || 0,
    memoryBytes: Number(stats.memoryBytes) || 0,
    updatedAt: now
  };
  if (stats.source) fields.code = String(stats.source);
  for (var i = 0; i < all.length; i++) {
    if (String(all[i].email).toLowerCase() !== email) continue;
    if (String(all[i].problemId) !== problemId) continue;
    fields.attempts = (Number(all[i].attempts) || 0) + 1;
    setCells_(sheet_("Solves"), all[i]._row, fields);
    return;
  }
  fields.attempts = 1;
  fields.email = email;
  fields.problemId = problemId;
  appendByHeader_("Solves", fields);
}

function pointsOf_(problemId) {
  try {
    var value = pointsMap_()[problemId];
    var number = Number(value);
    if (!number || number < 0) return 100;
    return number;
  } catch (err) {
    return 100;
  }
}

function ensureSolves_() {
  var latest = {};
  var counts = {};
  var submissions = rows_("Submissions", HEAVY_);
  for (var s = 0; s < submissions.length; s++) {
    var row = submissions[s];
    if (String(row.mode) !== "submit") continue;
    var verdict = String(row.verdict || "");
    if (!verdict || verdict === "QUEUED" || verdict === "SYSTEM") continue;
    var email = String(row.email || "").toLowerCase();
    var problemId = String(row.problemId || "");
    if (!email || !problemId) continue;
    var key = email + "\n" + problemId;
    counts[key] = (counts[key] || 0) + 1;
    var at = parseTime_(row.finishedAt || row.createdAt);
    if (!latest[key] || at >= latest[key].at) latest[key] = { at: at, row: row, email: email, problemId: problemId };
  }
  var grouped = {};
  var solves = rows_("Solves");
  for (var i = 0; i < solves.length; i++) {
    var id = String(solves[i].email).toLowerCase() + "\n" + String(solves[i].problemId);
    if (!grouped[id]) grouped[id] = [];
    grouped[id].push(solves[i]);
  }
  var wrote = false;
  var sheet = sheet_("Solves");
  var remove = [];
  for (var name in latest) {
    var item = latest[name];
    var source = item.row;
    var accepted = String(source.verdict) === "AC";
    var score = accepted ? 100 : Math.max(0, Math.round(Number(source.score) || 0));
    var fields = {
      points: Math.round(pointsOf_(item.problemId) * score / 100),
      attempts: Math.max(counts[name] || 1, grouped[name] && grouped[name][0] ? Number(grouped[name][0].attempts) || 0 : 0),
      solvedAt: accepted ? String(source.finishedAt || source.createdAt || "") : "",
      score: score,
      bestVerdict: String(source.verdict || ""),
      runMs: Number(source.runMs) || 0,
      memoryBytes: Number(source.memoryBytes) || 0,
      updatedAt: String(source.finishedAt || source.createdAt || nowIso_())
    };
    var found = grouped[name] || [];
    var code = "";
    if (!found.length || !String(found[0].code || "")) {
      code = String(cellAt_(sheet_("Submissions"), source._row, "source") || "");
    }
    if (code) fields.code = code;
    if (!found.length) {
      fields.email = item.email;
      fields.problemId = item.problemId;
      appendByHeader_("Solves", fields);
      wrote = true;
      continue;
    }
    var current = found[0];
    var same = Number(current.score) === score && String(current.solvedAt || "") === fields.solvedAt && String(current.bestVerdict || "") === fields.bestVerdict && Number(current.points) === fields.points && (!fields.code || String(current.code || "") === fields.code);
    if (!same) {
      setCells_(sheet, current._row, fields);
      wrote = true;
    }
    for (var extra = 1; extra < found.length; extra++) remove.push(found[extra]._row);
  }
  remove.sort(function (a, b) { return b - a; });
  for (var r = 0; r < remove.length; r++) {
    sheet.deleteRow(remove[r]);
    wrote = true;
  }
  return wrote;
}
