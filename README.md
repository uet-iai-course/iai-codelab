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

1. Tạo Google OAuth client kiểu Web. Thêm origin của trang. Apps Script kiểm tra token tại `oauth2.googleapis.com/tokeninfo` (đúng client id, email đã xác minh, đuôi miền). Tham số `hd` chỉ là gợi ý trên trình duyệt.
2. Điền `GOOGLE_CLIENT_ID` vào `config.js`.
3. Trong Apps Script, dán các file trong `gas/`. Sao `gas/CauHinh.example.gs` thành `CauHinh.gs`, điền token, chạy `configure()` một lần rồi xóa token khỏi file. `gas/CauHinh.gs` không được commit.
4. Deploy web app: chạy dưới quyền chủ script, quyền truy cập Anyone, kể cả ẩn danh. Dán URL `/exec` vào `GAS_URL` trong `config.js`.
5. Script properties: `GH_TOKEN`, `GH_OWNER`, `GH_REPO`, `JUDGE_SECRET`, `GOOGLE_CLIENT_ID`, `ALLOWED_DOMAIN`. `SHEET_ID` được script tự tạo khi có lượt nộp đầu tiên. Bảng tên “IAI CodeLab Data”.
6. Trên GitHub, secrets `JUDGE_SECRET` và `GAS_CALLBACK_URL` phải trùng phía Apps Script. Workflow phải nằm trên nhánh mặc định. Token GitHub cần quyền `repo` và `workflow` vì repo riêng tư.

Giới hạn: mã tối đa 30000 ký tự, một lượt đang chờ, tối đa 30 lần Check mỗi giờ. Lượt kẹt quá 12 phút thành SYSTEM.
