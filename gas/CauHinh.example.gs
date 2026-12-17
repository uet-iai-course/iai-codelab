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
    PROBLEMS_URL: "https://ten-tai-khoan.github.io/ten-repo/problems.json",
    JUDGE_BACKEND: "github",
    JUDGE_SERVERS: "https://cham-1.example.com,https://cham-2.example.com",
    GAS_CALLBACK_URL: "https://script.google.com/macros/s/DEPLOY_ID/exec",
    MAX_CHECK_PER_HOUR: "10",
    MAX_SUBMIT_PER_HOUR: "5"
  });
}
