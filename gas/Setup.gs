/**
 * Tạo sheet "Tổng hợp" trên spreadsheet IAI CodeLab Data.
 * Trong Apps Script: chọn hàm setupSheets rồi bấm Run.
 * Chạy lại khi muốn viết lại công thức. Không ghi đè mã nguồn bài làm.
 *
 * Cùng một sheet có hai bảng:
 * - Top 10: đọc Solves, cùng cách xếp với bảng xếp hạng trên web.
 * - 10 lần Submit gần nhất: đọc Submissions, không lấy mã nguồn.
 */
var SUMMARY_SHEET_ = "Tổng hợp";
var RECENT_ROWS_ = 10;
var RANK_ROWS_ = 10;
var RANK_TITLE_ROW_ = 1;
var RECENT_TITLE_ROW_ = 15;

var RECENT_QUERY_ = 'QUERY(Submissions!A2:S,"select B, C, M, H where E = \'submit\' and B is not null and H is not null order by H desc limit 10",0)';
var RANK_QUERY_ = 'QUERY(Solves!A2:J,"select A, sum(C), count(E), sum(D), max(E) where A is not null group by A order by sum(C) desc, count(E) desc, sum(D) asc, max(E) asc limit 10",0)';

function setupSheets() {
  var book = codelabBook_();
  var sep = argumentSeparator_(book);
  var sheet = prepareSheet_(book, SUMMARY_SHEET_);
  writeRankBlock_(sheet, sep, RANK_TITLE_ROW_);
  writeRecentBlock_(sheet, sep, RECENT_TITLE_ROW_);
  sheet.setFrozenRows(0);
  sheet.setColumnWidth(1, 180);
  for (var c = 2; c <= 7; c++) sheet.setColumnWidth(c, 170);
  sheet.setTabColor("#dbeafe");
  removeOldSheets_(book);
  Logger.log("Đã gắn công thức vào sheet Tổng hợp: " + book.getUrl() + " (dấu phân cách " + sep + ")");
}

function argumentSeparator_(book) {
  var probe = book.insertSheet("_codelab_sep_");
  try {
    var cell = probe.getRange("A1");
    cell.setFormula("=IF(TRUE,1,0)");
    SpreadsheetApp.flush();
    if (String(cell.getDisplayValue()) === "1") {
      return cell.getFormula().indexOf(";") >= 0 ? ";" : ",";
    }
    cell.setFormula("=IF(TRUE;1;0)");
    SpreadsheetApp.flush();
    if (String(cell.getDisplayValue()) === "1") return ";";
    return ",";
  } finally {
    book.deleteSheet(probe);
  }
}

function localizeFormula_(formula, sep) {
  if (sep !== ";") return formula;
  var out = "";
  var quoted = false;
  for (var i = 0; i < formula.length; i++) {
    var ch = formula.charAt(i);
    if (ch === '"') {
      out += ch;
      if (quoted && formula.charAt(i + 1) === '"') {
        out += '"';
        i++;
      } else {
        quoted = !quoted;
      }
      continue;
    }
    out += (ch === "," && !quoted) ? ";" : ch;
  }
  return out;
}

function localizeGrid_(rows, sep) {
  return rows.map(function (row) {
    return row.map(function (formula) { return localizeFormula_(formula, sep); });
  });
}

function codelabBook_() {
  var id = PropertiesService.getScriptProperties().getProperty("SHEET_ID");
  if (id) return SpreadsheetApp.openById(id);
  var names = ["IAI CodeLab Data", "IAI Codelab Data"];
  for (var i = 0; i < names.length; i++) {
    var found = DriveApp.getFilesByName(names[i]);
    if (found.hasNext()) return SpreadsheetApp.open(found.next());
  }
  throw new Error("Không thấy spreadsheet. Hãy chạy web app một lần để tạo IAI CodeLab Data, hoặc đặt SHEET_ID.");
}

function prepareSheet_(book, name) {
  var sheet = book.getSheetByName(name);
  if (!sheet) sheet = book.insertSheet(name);
  sheet.getRange(1, 1, sheet.getMaxRows(), sheet.getMaxColumns()).breakApart();
  sheet.clear();
  sheet.clearNotes();
  return sheet;
}

function removeOldSheets_(book) {
  var names = ["Submit gần đây", "Top 10"];
  for (var i = 0; i < names.length; i++) {
    var old = book.getSheetByName(names[i]);
    if (old && book.getSheets().length > 1) book.deleteSheet(old);
  }
}

function queryIndex_(row, first, skipLabel) {
  var target = row - first + 1 + (skipLabel ? 1 : 0);
  var delta = target - row;
  if (delta === 0) return "ROW()";
  return "ROW()" + (delta > 0 ? "+" + delta : String(delta));
}

function writeRankBlock_(sheet, sep, titleRow) {
  var headerRow = titleRow + 1;
  var first = headerRow + 1;
  sheet.getRange(titleRow, 1, 1, 7).merge().setValue("Top 10").setFontWeight("bold").setFontSize(14).setBackground("#dcfce7");
  sheet.getRange(headerRow, 1, 1, 7).setValues([["Hạng", "Sinh viên", "Email", "Điểm", "Bài AC", "Lần nộp", "AC gần nhất"]]).setFontWeight("bold").setBackground("#f3f4f6");
  var rows = [];
  for (var i = 0; i < RANK_ROWS_; i++) {
    var row = first + i;
    var at = queryIndex_(row, first, true);
    rows.push([
      '=IF(C' + row + '="","",ROW()-' + (first - 1) + ')',
      '=IF(C' + row + '="","",IFERROR(VLOOKUP(C' + row + ',Users!A:B,2,FALSE),C' + row + '))',
      '=IFERROR(INDEX(' + RANK_QUERY_ + ',' + at + ',1),"")',
      '=IFERROR(INDEX(' + RANK_QUERY_ + ',' + at + ',2),"")',
      '=IFERROR(INDEX(' + RANK_QUERY_ + ',' + at + ',3),"")',
      '=IFERROR(INDEX(' + RANK_QUERY_ + ',' + at + ',4),"")',
      '=IFERROR(INDEX(' + RANK_QUERY_ + ',' + at + ',5),"")'
    ]);
  }
  sheet.getRange(first, 1, RANK_ROWS_, 7).setFormulas(localizeGrid_(rows, sep));
}

function writeRecentBlock_(sheet, sep, titleRow) {
  var headerRow = titleRow + 1;
  var first = headerRow + 1;
  sheet.getRange(titleRow, 1, 1, 5).merge().setValue("10 lần Submit gần nhất").setFontWeight("bold").setFontSize(14).setBackground("#dbeafe");
  sheet.getRange(headerRow, 1, 1, 5).setValues([["Người nộp", "Email", "Bài", "Điểm", "Thời điểm nộp"]]).setFontWeight("bold").setBackground("#f3f4f6");
  var rows = [];
  for (var i = 0; i < RECENT_ROWS_; i++) {
    var row = first + i;
    var at = queryIndex_(row, first, false);
    rows.push([
      '=IF(B' + row + '="","",IFERROR(VLOOKUP(B' + row + ',Users!A:B,2,FALSE),B' + row + '))',
      '=IFERROR(INDEX(' + RECENT_QUERY_ + ',' + at + ',1),"")',
      '=IFERROR(INDEX(' + RECENT_QUERY_ + ',' + at + ',2),"")',
      '=IFERROR(INDEX(' + RECENT_QUERY_ + ',' + at + ',3),"")',
      '=IFERROR(INDEX(' + RECENT_QUERY_ + ',' + at + ',4),"")'
    ]);
  }
  sheet.getRange(first, 1, RECENT_ROWS_, 5).setFormulas(localizeGrid_(rows, sep));
}
