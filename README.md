# IAI CodeLab

Trang luyện và chấm bài cho Python, Java, C và C++. Giao diện nằm ngay ở thư mục gốc để GitHub Pages xuất được. Máy chấm là GitHub Actions, gọi bằng API. Apps Script kiểm tra đăng nhập Google, chỉ nhận email đúng miền (mặc định `@vnu.edu.vn`), đọc điểm từ `problems.json` và lưu kết quả vào một Google Sheet.

Đây không phải hệ thống chính thức của nhà trường.

## Bài tập

Có 129 câu. 65 câu nhập từ bộ CodeRunner XML của OnlineCompiler.io, giấy phép CC BY 4.0. 64 câu mã `EX-` chuyển từ [Exercism problem-specifications](https://github.com/exercism/problem-specifications), giấy phép MIT, chỉ những bài một hàm thuần và có test tĩnh. Ghi công nằm trong `NOTICE.md` và ở cuối mỗi đề.

Đề, điểm, độ khó, loại, giới hạn thời gian, ví dụ in trên đề và khung soạn thảo nằm chung trong `problems.json` ở repo của trang web. Mỗi bài có `scaffold` cho Python, C, C++ và Java, gồm phần import khóa, hàm mẫu và đoạn đọc input khóa. Web đọc file này để hiện bài. Apps Script đọc cùng file, qua `PROBLEMS_URL`, để biết điểm khi chấm.

Test công khai nằm cạnh trang web, trong `public-tests/<mã-bài>.json`. Input và đáp án của các test này là công khai. Precheck chạy chúng trên trình duyệt, không giới hạn số lần và không gửi mã lên máy chủ. Check chạy cùng bộ đó trên GitHub Actions, tối đa 10 lần mỗi giờ. Submit chạy thêm test ẩn, tối đa 5 lần mỗi giờ. Cả Check và Submit đều lưu mã vào lịch sử ngay khi gửi.

Test ẩn nằm ở repo riêng tư:

```text
tests/OC-PY-01/private/tests.json
```

`problems.json` có ví dụ in trên đề và khung hàm để bắt đầu. Không có lời giải mẫu và không có test ẩn.

Các nguồn sau không được chép vào ngân hàng:

- CSES và bộ ntanthedev/CSES-Problems-set: lời đề và test chính thức thuộc bản quyền, dù một repo bên thứ ba ghi MIT.
- ICPC archive: đề là PDF của kỳ thi, không phải bộ test có cấu trúc được phép phân phối lại.
- LeetCode, HackerRank, NeetCode và các bộ bám theo chúng, gồm `rpgr18/dsa-cli` và `MTrajK/coding-problems`. Giấy phép MIT của repo lời giải không cấp lại đề gốc.
- `donnemartin/interactive-coding-challenges`: Apache-2.0 của repo không cấp lại phần đề lấy từ HackerRank, CareerCup hoặc sách.
- Các bài Exercism ghi nguồn Project Euler, và các bài Exercism là chuỗi thao tác trên cấu trúc (danh sách liên kết, hàng đợi vòng, cây, robot) vì test của họ không phải một hàm trả về một kết quả.
- library-checker-problems: giấy phép Apache 2.0, nhưng test được sinh bằng bộ công cụ của họ, không có file input/output tĩnh để chấm.
- danielcregg/coderunner-skill: công cụ sinh câu hỏi Moodle XML, không phải kho bài.

Bài dễ tối đa 100 điểm, trung bình 200, khó 300. Submit đúng một phần nhận đúng tỷ lệ đó. Mỗi lần Submit ghi đè điểm lần cuối của bài đó, kể cả khi chưa AC. Precheck và Check không tính điểm. Bảng xếp hạng trên web đọc sheet **Tổng hợp** đã xuất bản, tối đa 10 người: tổng điểm các lần Submit cuối giảm, số bài AC giảm, số lần nộp tăng, thời điểm AC tăng. Cách tạo sheet và dán link nằm ở [Sheet Tổng hợp](#sheet-tổng-hợp).

## GitHub Pages

Chạy workflow `pages.yml`. Artifact gồm trang web, `problems.json`, `public-tests/`, `vendor/` (máy biên dịch trên trình duyệt), `css/` và `js/`. Không có thư mục `tests/`.

Repo trang web có thể để công khai. Repo chứa `tests/` phải để riêng tư. Không thêm sinh viên vào danh sách cộng tác viên của repo test. Trước khi công khai repo web, chuyển `tests/` sang repo riêng rồi xóa khỏi repo web.

## Máy chấm

Workflow `judge.yml` chạy bằng `workflow_dispatch`. Apps Script gọi `POST /repos/OWNER/REPO/actions/workflows/judge.yml/dispatches` với `ref` và `inputs` toàn chuỗi: `submission_id`, `problem_id`, `language`, `mode`. `source_b64` chỉ gửi khi chuỗi base64 không quá 60000 ký tự và không có xuống dòng. Bản dài hơn được workflow đọc lại từ Sheet qua action `source`.

Mỗi bài làm được bằng C, C++, Python hoặc Java. Workflow chỉ chạy đúng ngôn ngữ của lượt nộp, so stdout với đáp án, và giữ giới hạn thời gian với bộ nhớ. Khung soạn thảo khóa phần import và đoạn đọc input; người làm viết hàm trong vùng còn lại. Mã nháp nằm trong local storage của trình duyệt. Precheck chạy test công khai trên trình duyệt. Check chạy test công khai trên workflow. Submit chạy test công khai, rồi test ẩn nếu phần công khai đúng. Test ẩn sai thì kết quả chỉ có một dòng “Hidden test”, không có input, đáp án hay chỉ số test.

So khớp mặc định theo token. Máy chấm đọc `problems.json` và test công khai từ repo web công khai, và đọc test ẩn từ thư mục `tests/` của repo riêng tư. Cách tạo repo đó và gắn secret nằm ở [Repo test riêng tư](#repo-test-riêng-tư) và [GitHub Action](#github-action).

## Repo test riêng tư

Thư mục `codelab-judge/` là bản để tạo repo private. Nội dung thư mục đó là gốc repo, gồm workflow `judge`, chương trình chấm và test ẩn `tests/`. Đề và test công khai không nằm ở đây: workflow kéo chúng từ repo web. Cách tạo repo và gắn secret nằm trong `codelab-judge/README.md`.

Repo trang web không cần workflow máy chấm. Trước khi để repo trang web ở chế độ công khai, đừng đẩy thư mục `tests/` và `codelab-judge/` lên repo đó. Workflow Pages không đóng gói hai thư mục này, nhưng file đã commit trên repo công khai vẫn bị nhìn thấy.

`tests.json` là một mảng. Máy chấm đưa `stdin` vào chương trình và so stdout với `output`. `test` là nhãn nội bộ, sinh viên không thấy. `testcode` để chuỗi rỗng.

## GitHub Action

Máy chấm là workflow trong `codelab-judge/.github/workflows/judge.yml`. Apps Script gọi `POST /repos/{GH_OWNER}/{GH_REPO}/actions/workflows/judge.yml/dispatches`. `ref` mặc định là `main`; đặt script property `GH_REF` nếu nhánh khác. File workflow phải nằm trên nhánh đó.

`pages.yml` nằm ở repo trang web. Workflow đó chỉ xuất trang và test công khai.

### Secret

Trên repo private, **Settings → Secrets and variables → Actions**:

| Secret | Giá trị |
| --- | --- |
| `JUDGE_SECRET` | Cùng chuỗi với script property `JUDGE_SECRET` của Apps Script |
| `GAS_CALLBACK_URL` | Chỉ workflow GitHub Actions. URL `/exec` của Apps Script. Máy chấm isolate không dùng secret này |
| `WEB_REPO` | Repo web công khai, dạng `owner/ten-repo`. Workflow clone `problems.json` và `public-tests/` từ đây |

Test ẩn nằm trong `tests/` của chính repo máy chấm. Workflow không đọc secret trong điều kiện `if`, vì GitHub từ chối cả file khi gọi `workflow_dispatch`. `WEB_REPO` là đầu mối duy nhất của đề và test công khai.

`GH_TOKEN` là script property của Apps Script. Tạo fine-grained personal access token, chỉ repo máy chấm, quyền **Actions: Read and write**. Điền lúc chạy `configure()`, rồi xóa khỏi `CauHinh.gs`. Token classic cần scope `repo` và `workflow`.

`JUDGE_SECRET` phía GitHub và phía Apps Script là cùng một chuỗi. Workflow gửi chuỗi này khi trả kết quả. Apps Script so sánh rồi mới ghi điểm.

### Chạy thử

1. Trên trang workflow **judge**, bấm **Run workflow**.
2. `problem_id` điền `OC-PY-01`. `language` điền `python`. `mode` điền `precheck` để chỉ chạy test công khai, hoặc `submit` để chạy thêm test ẩn. `source_b64` là mã nguồn UTF-8 đã mã hóa base64, một dòng, không xuống dòng. Bỏ trống trường này thì máy chấm đọc mã từ Sheet.
3. Log in `CALLBACK` rồi một mã trạng thái là Apps Script đã nhận kết quả. Log `CALLBACK_SKIPPED` nghĩa là thiếu `GAS_CALLBACK_URL` hoặc `JUDGE_SECRET`. Workflow dừng giữa chừng thì bước cuối gọi callback với verdict `SYSTEM`. Apps Script cũng đọc danh sách run của `judge.yml`: run đã kết thúc thì dòng `QUEUED` thành `SYSTEM` ngay, để Check hoặc Submit tiếp theo không bị chặn. Nếu GitHub không trả được danh sách run, lượt kẹt quá 12 phút vẫn thành `SYSTEM`.
4. Từ trang web, Check hoặc Submit gọi API `workflow_dispatch` ở trên. Trang hỏi Apps Script mỗi giây và dừng khi có kết quả. Workflow chạy xong thì gọi hook `callback` của Apps Script để ghi điểm, log, thời gian chạy và bộ nhớ.

## Cài đặt

1. Tạo OAuth client theo mục [Google OAuth](#google-oauth) bên dưới.
2. Điền `GOOGLE_CLIENT_ID` vào `config.js`.
3. Trong Apps Script, dán các file trong `gas/`, gồm `Setup.gs`. Sao `gas/CauHinh.example.gs` thành `CauHinh.gs`, điền token, chạy `configure()` một lần rồi xóa token khỏi file. `gas/CauHinh.gs` không được commit. Chạy `setupSheets` và xuất bản trang Tổng hợp theo [Sheet Tổng hợp](#sheet-tổng-hợp).
4. Deploy web app: chạy dưới quyền chủ script, quyền truy cập Anyone, kể cả ẩn danh. Dán URL `/exec` vào mảng `GAS_URLS` trong `config.js`. Muốn hai project cùng chia tải thì làm theo [Hai Apps Script](#hai-apps-script).
5. Script properties: `GH_TOKEN`, `GH_OWNER`, `GH_REPO`, `JUDGE_SECRET`, `GOOGLE_CLIENT_ID`, `ALLOWED_DOMAIN`, `PROBLEMS_URL`, `GAS_CALLBACK_URL`. `GAS_CALLBACK_URL` là URL `/exec` của chính web app đó. Apps Script gửi kèm khi gọi API chấm. Máy chấm isolate không cần biến này. `PROBLEMS_URL` là URL công khai của `problems.json`. `SHEET_ID` trỏ tới một Google Sheet. Nếu để trống, script tự tạo bảng “IAI CodeLab Data” lúc có lượt nộp đầu tiên. Bảng có ba trang: Users, Submissions (tối đa 15 lượt gần nhất của mỗi người, gồm điểm, log, thời gian chạy và bộ nhớ), Solves (một dòng cho mỗi người và mỗi bài, luôn là lần Submit cuối; cột `code` giữ mã nguồn của lần đó). Hồ sơ và lịch sử được cache 15 giây. Bảng điểm đọc từ `problems.json` được nhớ 10 phút. Trạng thái lượt đang chấm không đi qua cache này. Trang Tổng hợp cho bảng xếp hạng làm theo [Sheet Tổng hợp](#sheet-tổng-hợp).
6. Dựng repo test ẩn và workflow máy chấm theo [Repo test riêng tư](#repo-test-riêng-tư) và [GitHub Action](#github-action).

Giới hạn: mã tối đa 30000 ký tự, một lượt đang chạy. Precheck trên trình duyệt không giới hạn số lần. Check tối đa 10 lần mỗi giờ. Submit tối đa 5 lần mỗi giờ. Lượt mà workflow đã dừng được gỡ khỏi trạng thái chờ. Lượt không đối chiếu được với GitHub sau 12 phút thành SYSTEM.

Precheck dùng Pyodide, Clang WASM và javac WASM đã tải sẵn trong `vendor/`. Ba máy được khởi động khi mở trang; nút Precheck khóa đến khi khởi động xong. Check và Submit gửi máy chấm, không đợi máy trên trình duyệt. Cùng một mã nguồn chỉ biên dịch một lần, rồi chạy lại với từng stdin. Nếu máy chính không chạy, Python chuyển sang Skulpt và C/C++ chuyển sang JSCPP. Java cần trình duyệt có WebAssembly GC. Font, trình soạn mã và các máy chạy này đều nằm trong repo, không tải từ CDN khi chạy. Nút đăng nhập Google vẫn tải từ `accounts.google.com`. Khung hàm của từng bài nằm trong `scaffold` của `problems.json`.

## Hai Apps Script

Hai project Apps Script đọc và ghi cùng một Google Sheet được. Mỗi project chạy bằng tài khoản đã deploy nó, nên tài khoản đó phải sửa được spreadsheet. Cả hai project dùng cùng `SHEET_ID`. Nếu project thứ hai để trống `SHEET_ID`, nó sẽ tạo một bảng mới và không thấy dữ liệu cũ.

Khóa `LockService` không dùng chung giữa hai project. Vì vậy một project bận không chặn project kia. Trang web, mỗi tab, chọn ngẫu nhiên một URL trong `GAS_URLS` và giữ lựa chọn đó đến khi đóng tab. URL đang chọn trả lỗi máy chủ hoặc không trả lời thì tab chuyển sang URL còn lại.

Cách gắn:

1. Tạo project Apps Script thứ hai, dán cùng các file `gas/`, chạy `configure()` với cùng `JUDGE_SECRET`, `GOOGLE_CLIENT_ID`, `ALLOWED_DOMAIN`, `PROBLEMS_URL`, `JUDGE_BACKEND`, `JUDGE_SERVERS`. `SHEET_ID` điền đúng id bảng đang dùng, không để trống.
2. Deploy web app riêng: chạy dưới quyền chủ script, Anyone kể cả ẩn danh. Lấy URL `/exec`.
3. Trong `config.js`, thêm URL đó vào mảng `GAS_URLS`, cạnh URL cũ. Tăng `config.js?v=` trong `index.html`, rồi Ctrl+F5.

Mỗi project tự điền script property `GAS_CALLBACK_URL` bằng URL `/exec` của chính project đó. Lúc gọi API chấm, Apps Script gửi URL này. Máy chấm gọi lại đúng project đã nhận bài. Cả hai vẫn ghi cùng một sheet, nên project kia đọc sheet là thấy điểm. Hai bên cùng sửa một dòng Solves lúc rất sát nhau thì một lần ghi có thể đè lần kia. Điểm vẫn là lần Submit cuối mà script ghi được.

## Sheet Tổng hợp

Trang Bảng xếp hạng không hỏi Apps Script. Nó đọc một Google Sheet đã xuất bản ra web, nên lần mở sau không chờ script. Sheet đó tên **Tổng hợp**, gồm hai bảng làm bằng công thức của chính Google Sheets:

- **Top 10**: hạng, tên, email, điểm, số bài AC, số lần nộp, thời điểm AC gần nhất. Cách xếp giống mô tả ở mục [Bài tập](#bài-tập). Công thức chỉ đọc `Solves!A:J`, nên cột `code` không ra trang public.
- **10 lần Submit gần nhất**: người nộp, email, mã bài, điểm, thời điểm. Không có mã nguồn.

Trang web bỏ cột email. Link xuất bản thì vẫn hiện email, vì đó là nội dung của sheet. Ai có link đều xem được.

### Gắn Setup.gs

Spreadsheet phải đã tồn tại và đã có các trang Users, Submissions, Solves. Mở trang web, đăng nhập và nộp một lần, hoặc điền `SHEET_ID` rồi chạy web app một lần, để Apps Script tạo “IAI CodeLab Data”.

1. Mở project Apps Script đang deploy (cùng project với `Code.gs`).
2. Thêm một file, đặt tên `Setup.gs`. Dán toàn bộ nội dung `gas/Setup.gs` trong repo này vào file đó. Lưu.
3. Trên thanh chọn hàm, chọn `setupSheets`, rồi bấm **Run**. Lần đầu Google hỏi quyền đọc và sửa spreadsheet; chấp nhận bằng đúng tài khoản chủ script.
4. `setupSheets` tìm bảng theo `SHEET_ID`. Nếu property trống, nó tìm file Drive tên “IAI CodeLab Data” hoặc “IAI Codelab Data”. Không thấy thì dừng và báo lỗi.
5. Hàm tạo hoặc viết lại trang **Tổng hợp**. Mỗi ô là công thức (`QUERY`, `INDEX`, `VLOOKUP`), nên nộp bài mới thì sheet tự đổi, không cần chạy lại hàm. Script thử dấu phẩy và dấu chấm phẩy để khớp locale của spreadsheet (bảng tiếng Việt thường dùng chấm phẩy). Ô hiện `#ERROR!` thì dán lại file `Setup.gs` mới nhất và chạy `setupSheets` thêm một lần.
6. Chạy lại `setupSheets` chỉ xóa nội dung trang Tổng hợp rồi gắn công thức mới. Trang Users, Submissions và Solves giữ nguyên, kể cả cột mã nguồn. Hai trang cũ tên “Submit gần đây” và “Top 10”, nếu còn, bị xóa.

Mở spreadsheet, chọn trang Tổng hợp. Phía trên là tiêu đề Top 10 và các dòng hạng. Phía dưới, sau vài dòng trống, là tiêu đề “10 lần Submit gần nhất”.

### Xuất bản lên web

1. Trong Google Sheets, chọn **Tệp → Chia sẻ → Xuất bản lên web** (bản tiếng Anh: **File → Share → Publish to web**).
2. Ô thứ nhất chọn đúng trang **Tổng hợp**, không chọn “Toàn bộ tài liệu”. Ô thứ hai chọn **Trang web**.
3. Bấm **Xuất bản**, rồi xác nhận. Bật mục tự động xuất bản lại khi có thay đổi, nếu hộp thoại có mục đó, để điểm mới hiện mà không cần xuất bản lại bằng tay.
4. Copy link. Link có dạng:

```text
https://docs.google.com/spreadsheets/d/e/2PACX-.../pubhtml?gid=...&single=true
```

`gid` là mã trang Tổng hợp. Giữ nguyên trang này thì `gid` không đổi. Xóa trang rồi tạo lại thì `gid` đổi, và phải dán link mới.

5. Dán link vào `SUMMARY_URL` trong `config.js`. Giữ nguyên đuôi `/pubhtml?gid=...&single=true`. Trang web tự đổi thành bản CSV (`/pub?...&output=csv`) khi tải.
6. Trong `index.html`, tăng số ở `config.js?v=` (ví dụ `warm23` thành `warm24`) để trình duyệt lấy file cấu hình mới. Rồi **Ctrl+F5**.

Sau khi đăng nhập, mục Bảng xếp hạng hiện Top 10 (bục 3 người đầu và bảng đủ cột trừ email) và bảng 10 lần Submit gần nhất. Mã bài trong bảng đó là liên kết tới đề. Sheet chưa có dòng nào thì trang ghi chưa có bài Submit. Link xuất bản hỏng hoặc chưa điền `SUMMARY_URL` thì trang hiện lỗi, và không gọi Apps Script để lấy bảng thay thế.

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
