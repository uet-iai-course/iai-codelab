# IAI CodeLab

Trang luyện và chấm bài cho Python, Java, C và C++. Giao diện nằm ngay ở thư mục gốc để GitHub Pages xuất được. Máy chấm là GitHub Actions, gọi bằng API. Apps Script kiểm tra đăng nhập Google, chỉ nhận email đúng miền (mặc định `@vnu.edu.vn`) và lưu điểm.

Đây không phải hệ thống chính thức của nhà trường.

## Bài tập

Có 65 câu, nhập từ bộ CodeRunner XML của OnlineCompiler.io, giấy phép CC BY 4.0. Ghi công nằm trong `NOTICE.md` và ở cuối mỗi đề.

Mỗi bài là một thư mục:

```text
problems/OC-PY-01/
  problem.json          đề, ví dụ, khung Answer
  public/tests.json     mọi test được hiện sau Check
  private/tests.json    test ẩn
```

`problem.json` chỉ có ví dụ in trên đề. Không có lời giải mẫu.

Các nguồn sau không được chép vào ngân hàng:

- CSES và bộ ntanthedev/CSES-Problems-set: lời đề và test chính thức thuộc bản quyền, dù một repo bên thứ ba ghi MIT.
- ICPC archive: đề là PDF của kỳ thi, không phải bộ test có cấu trúc được phép phân phối lại.
- library-checker-problems: giấy phép Apache 2.0, nhưng test được sinh bằng bộ công cụ của họ, không có file input/output tĩnh để chấm.
- danielcregg/coderunner-skill: công cụ sinh câu hỏi Moodle XML, không phải kho bài.

Điểm mỗi bài là 100. AC một lần thì được điểm. Precheck không tính điểm. Bảng xếp hạng lấy 100 người: điểm giảm, số bài giảm, số lần nộp tăng, thời điểm AC tăng.

## GitHub Pages

Chạy workflow `pages.yml`. Artifact chỉ gồm `index.html`, `css/`, `js/`, `config.js`, `favicon.svg`, `catalog.json` và `problems/*/problem.json`.

Không bật Pages kiểu “Deploy from a branch” trên cả repo. Cách đó sẽ đưa `public/tests.json` và `private/tests.json` lên web. Repo phải để riêng tư. Không thêm sinh viên vào danh sách cộng tác viên của repo.

## Máy chấm

Workflow `judge.yml` nhận `repository_dispatch` với `event_type` là `judge`, và cũng chạy được bằng `workflow_dispatch`. Payload gồm `submission_id`, `problem_id`, `language`, `mode`, `source_b64`.

Mỗi bài làm được bằng C, C++, Python hoặc Java. Workflow chỉ chạy đúng ngôn ngữ của lượt nộp, so stdout với đáp án, và giữ giới hạn thời gian với bộ nhớ. Precheck chỉ chạy ví dụ. Check chạy test công khai, rồi test ẩn nếu phần công khai đúng. Test ẩn sai thì kết quả chỉ có một dòng “Hidden test”, không có input, đáp án hay chỉ số test.

So khớp mặc định theo token. Bài hàm được ghép `testcode` vào mã rồi biên dịch từng test. Bài đọc stdin biên dịch một lần.

## Cài đặt

1. Tạo OAuth client theo mục [Google OAuth](#google-oauth) bên dưới.
2. Điền `GOOGLE_CLIENT_ID` vào `config.js`.
3. Trong Apps Script, dán các file trong `gas/`. Sao `gas/CauHinh.example.gs` thành `CauHinh.gs`, điền token, chạy `configure()` một lần rồi xóa token khỏi file. `gas/CauHinh.gs` không được commit.
4. Deploy web app: chạy dưới quyền chủ script, quyền truy cập Anyone, kể cả ẩn danh. Dán URL `/exec` vào `GAS_URL` trong `config.js`.
5. Script properties: `GH_TOKEN`, `GH_OWNER`, `GH_REPO`, `JUDGE_SECRET`, `GOOGLE_CLIENT_ID`, `ALLOWED_DOMAIN`. `SHEET_ID` được script tự tạo khi có lượt nộp đầu tiên. Bảng tên “IAI CodeLab Data”.
6. Trên GitHub, secrets `JUDGE_SECRET` và `GAS_CALLBACK_URL` phải trùng phía Apps Script. Workflow phải nằm trên nhánh mặc định. Token GitHub cần quyền `repo` và `workflow` vì repo riêng tư.

Giới hạn: mã tối đa 30000 ký tự, một lượt đang chờ. Precheck chỉ chạy ví dụ đã hiện input và output, tối đa 10 lần mỗi giờ. Check tối đa 5 lần mỗi giờ. Lượt kẹt quá 12 phút thành SYSTEM.

## Google OAuth

Trang dùng nút đăng nhập Google (Google Identity Services). Google trả về một ID token. Apps Script kiểm tra token đó tại `https://oauth2.googleapis.com/tokeninfo`. Không cần client secret, và không điền secret vào `config.js`.

### Tạo client

1. Mở [Google Cloud Console](https://console.cloud.google.com/) và chọn một project. Chưa có thì tạo project mới, ví dụ `IAI CodeLab`.
2. Vào **Google Auth platform** (trên giao diện cũ là **APIs & Services → OAuth consent screen**).
3. Điền tên ứng dụng `IAI CodeLab`, email hỗ trợ và email liên hệ của bạn. Audience để **External**.
4. Nếu trạng thái đang là **Testing**, chỉ những email được thêm trong **Test users** đăng nhập được. Muốn mọi tài khoản `@vnu.edu.vn` vào được thì bấm **Publish app**. Nút đăng nhập chỉ xin email và tên, không cần xin Google duyệt thêm quyền nhạy cảm.
5. Ở màn hình consent, điền **Privacy policy** bằng URL công khai của `privacy.html` và **Terms of service** bằng URL công khai của `terms.html`. Sau khi xuất GitHub Pages, đó là địa chỉ trang cộng `/privacy.html` và `/terms.html`.
6. Vào **Clients** (trên giao diện cũ là **APIs & Services → Credentials → Create credentials → OAuth client ID**).
7. Loại ứng dụng chọn **Web application**. Đặt tên, ví dụ `IAI CodeLab Web`.
8. **Authorized JavaScript origins** thêm đúng địa chỉ trang, không có đường dẫn ở sau:
   - Máy local: `http://127.0.0.1:8766` hoặc `http://localhost:8766`, đúng cổng đang mở. Hai địa chỉ này là hai origin khác nhau.
   - GitHub Pages: `https://TEN-TAI-KHOAN.github.io`
9. **Authorized redirect URIs** để trống. Nút đăng nhập nhận token ngay trên trang, không chuyển hướng sang một URL callback.
10. Tạo xong, copy **Client ID**. Chuỗi có dạng `xxxxx.apps.googleusercontent.com`.

### Gắn vào trang và Apps Script

Điền cùng một Client ID vào hai chỗ:

- `config.js`: `GOOGLE_CLIENT_ID`
- Script property `GOOGLE_CLIENT_ID` của Apps Script

`ALLOWED_DOMAIN` để `vnu.edu.vn` ở cả `config.js` và script property. Tham số `hd` trên trình duyệt chỉ gợi ý cho cửa sổ chọn tài khoản. Việc chặn miền nằm ở Apps Script: token phải đúng client id (`aud`), email đã xác minh (`email_verified`), và email kết thúc bằng `@vnu.edu.vn`.

### Khi nút đăng nhập không hiện hoặc báo lỗi

- Origin trên Cloud Console khác địa chỉ đang mở (thiếu `https`, sai cổng, hoặc thêm đường dẫn `/ten-repo`).
- Client ID trong `config.js` khác Client ID trong Apps Script. Token bị từ chối với lỗi không dành cho ứng dụng này.
- Ứng dụng vẫn ở trạng thái Testing và email đang dùng chưa nằm trong Test users.
- Email không kết thúc bằng `@vnu.edu.vn`, hoặc email Google chưa được xác minh.
