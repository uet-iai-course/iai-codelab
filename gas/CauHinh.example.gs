/**
 * Sao chép thành CauHinh.gs, điền giá trị, chọn hàm configure rồi bấm Run.
 * Xóa token khỏi file sau khi chạy. Không commit CauHinh.gs.
 */
function configure() {
  PropertiesService.getScriptProperties().setProperties({
    GH_TOKEN: "github_pat_thay_bang_token",
    GH_OWNER: "ten-to-chuc-hoac-user",
    GH_REPO: "ten-repo-private",
    JUDGE_SECRET: "chuoi-bi-mat-dai-ngau-nhien",
    GOOGLE_CLIENT_ID: "xxxxx.apps.googleusercontent.com",
    ALLOWED_DOMAIN: "vnu.edu.vn",
    PROBLEMS_URL: "https://ten-tai-khoan.github.io/ten-repo/problems.json"
  });
}
