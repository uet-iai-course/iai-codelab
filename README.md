# IAI CodeLab

Trang luyện và chấm bài cho Python, Java, C và C++. Giao diện nằm ngay ở thư mục gốc để GitHub Pages xuất được. Cloudflare Worker kiểm tra đăng nhập Google, chỉ nhận email đúng miền (mặc định `@vnu.edu.vn`), đọc điểm từ `problems.json` và lưu kết quả vào Cloudflare D1. Máy chấm isolate nhận bài từ Worker và gọi lại Worker khi chấm xong.

Đây không phải hệ thống chính thức của nhà trường.

## Bài tập

Có 535 câu. 65 câu nhập từ bộ CodeRunner XML của OnlineCompiler.io, giấy phép CC BY 4.0. 64 câu mã `EX-` chuyển từ [Exercism problem-specifications](https://github.com/exercism/problem-specifications), giấy phép MIT, chỉ những bài một hàm thuần và có test tĩnh. 406 câu mã `UET-` lấy từ bộ câu hỏi INT2215; các bản trùng nội dung đã bỏ, và các bài cần tệp dữ liệu không có trong bản xuất cũng không đưa vào. Ghi công nằm trong `NOTICE.md` và ở cuối mỗi đề.

Đề, điểm, độ khó, loại, giới hạn thời gian, ví dụ in trên đề và khung soạn thảo nằm chung trong `problems.json` ở repo của trang web. Mỗi bài có `scaffold` cho Python, C, C++ và Java, gồm phần import khóa, hàm mẫu và đoạn đọc input khóa. Web đọc file này để hiện bài. Worker đọc cùng file, qua `PROBLEMS_URL`, để biết điểm khi chấm.

Test công khai nằm cạnh trang web, trong `public-tests/<mã-bài>.json`. Input và đáp án của các test này là công khai. Precheck chạy chúng trên trình duyệt, không giới hạn số lần và không gửi mã lên máy chủ. Check chạy cùng bộ đó trên máy chấm isolate, tối đa 10 lần mỗi giờ. Submit chạy thêm test ẩn, tối đa 5 lần mỗi giờ. Cả Check và Submit đều lưu mã vào lịch sử ngay khi gửi.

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

Bài dễ tối đa 100 điểm, trung bình 200, khó 300. Submit đúng một phần lấy điểm theo tỷ lệ đúng, rồi trừ phạt nếu đã sai quá 5 lần. Trước AC lần đầu, điểm theo lần Submit cuối. Lần Submit không đạt AC, trừ SYSTEM, cộng vào cột `fails`, kể cả lần hiện tại. 5 lần sai đầu không phạt. Từ lần sai thứ 6 đến thứ 11, điểm bị trừ là `(số lần sai - 5) × 5% × điểm tối đa`, kể cả khi lần đó chưa AC. Ví dụ bài 100 điểm, đã sai 8 lần và được 90% thì còn 75 điểm. Từ lần sai thứ 12, điểm bị trừ luôn là `30% × điểm tối đa`, nên AC chỉ còn 70%. Nếu điểm đạt được trừ điểm phạt ra số âm, người làm nhận đủ điểm phần đúng. Ví dụ đã sai 13 lần, lần thứ 14 đúng 25% trên bài 100 điểm thì `25 - 30 = -5`, nên vẫn được 25 điểm. Điểm đã ghi trước khi bật thống kê này giữ nguyên. Sau AC lần đầu, điểm và số lần sai không đổi, kể cả khi nộp lại. Solves lưu số phím và số lần unfocus của lần Submit cuối. Submissions lưu số lần unfocus của từng lượt. API `me`, `board` và `history` không trả hai cột này về trình duyệt. Precheck và Check không tính điểm. Bảng xếp hạng và lịch sử nằm cùng một trang. Một lần mở trang đó hỏi Worker một lần: hạng của bạn, tối đa 10 người trên bảng, 10 lần Submit gần nhất, 15 lượt nộp của bạn, và các dòng Solves của bạn. Bảng xếp theo tổng điểm đã ghi giảm, số bài AC giảm, số lần nộp tăng, thời điểm AC tăng. Email không hiện trên trang.

## GitHub Pages

Chạy workflow `pages.yml`. Artifact gồm trang web, `problems.json`, `public-tests/`, `vendor/` (máy biên dịch trên trình duyệt), `css/` và `js/`. Không có thư mục `tests/`.

Repo trang web có thể để công khai. Repo chứa `tests/` phải để riêng tư. Không thêm sinh viên vào danh sách cộng tác viên của repo test. Trước khi công khai repo web, chuyển `tests/` sang repo riêng rồi xóa khỏi repo web.

## Máy chấm

Worker gửi bài tới máy isolate qua `POST /grade`. Máy chấm trả 202, chấm nền, rồi gọi lại Worker. Mã nguồn đi kèm lượt gọi; nếu thiếu, máy chấm hỏi Worker bằng action `source`.

Mỗi bài làm được bằng C, C++, Python hoặc Java. Máy chấm chỉ chạy đúng ngôn ngữ của lượt nộp, so stdout với đáp án, và giữ giới hạn thời gian với bộ nhớ. Khung soạn thảo khóa phần import và đoạn đọc input; người làm viết hàm trong vùng còn lại. Mã nháp nằm trong local storage của trình duyệt. Precheck chạy test công khai trên trình duyệt. Check chạy test công khai trên máy chấm. Submit chạy test công khai, rồi test ẩn nếu phần công khai đúng. Test ẩn sai thì kết quả chỉ có một dòng “Hidden test”, không có input, đáp án hay chỉ số test.

So khớp mặc định theo token. Máy isolate đọc `problems.json` và test công khai từ URL đã cấu hình, và đọc test ẩn từ repo riêng tư. Cách tạo repo đó nằm ở [Repo test riêng tư](#repo-test-riêng-tư). Workflow GitHub Actions trong repo máy chấm chỉ dùng khi không chấm bằng isolate.

## Repo test riêng tư

Thư mục `codelab-judge/` là bản để tạo repo private. Nội dung thư mục đó là gốc repo, gồm workflow `judge`, chương trình chấm và test ẩn `tests/`. Đề và test công khai không nằm ở đây: workflow kéo chúng từ repo web. Cách tạo repo và gắn secret nằm trong `codelab-judge/README.md`.

Repo trang web không cần workflow máy chấm. Trước khi để repo trang web ở chế độ công khai, đừng đẩy thư mục `tests/` và `codelab-judge/` lên repo đó. Workflow Pages không đóng gói hai thư mục này, nhưng file đã commit trên repo công khai vẫn bị nhìn thấy.

`tests.json` là một mảng. Máy chấm đưa `stdin` vào chương trình và so stdout với `output`. `test` là nhãn nội bộ, sinh viên không thấy. `testcode` để chuỗi rỗng.

## GitHub Action

Workflow `judge.yml` trong repo máy chấm chỉ dùng khi không chấm bằng isolate. Worker hiện gọi máy isolate qua `JUDGE_SERVERS`.

`pages.yml` nằm ở repo trang web. Workflow đó chỉ xuất trang và test công khai.

### Secret

Trên repo private, **Settings → Secrets and variables → Actions**:

| Secret | Giá trị |
| --- | --- |
| `JUDGE_SECRET` | Cùng chuỗi với secret `JUDGE_SECRET` của Worker |
| `CALLBACK_URL` | URL `https` của Worker. Máy chấm isolate không dùng secret này |
| `WEB_REPO` | Repo web công khai, dạng `owner/ten-repo`. Workflow clone `problems.json` và `public-tests/` từ đây |

Test ẩn nằm trong `tests/` của chính repo máy chấm. `WEB_REPO` là đầu mối duy nhất của đề và test công khai.

`JUDGE_SECRET` phía GitHub và phía Worker là cùng một chuỗi. Workflow gửi chuỗi này khi trả kết quả. Worker so sánh rồi mới ghi điểm.

### Chạy thử

1. Trên trang workflow **judge**, bấm **Run workflow**.
2. `problem_id` điền `OC-PY-01`. `language` điền `python`. `mode` điền `precheck` để chỉ chạy test công khai, hoặc `submit` để chạy thêm test ẩn. `source_b64` là mã nguồn UTF-8 đã mã hóa base64, một dòng, không xuống dòng. Bỏ trống trường này thì máy chấm đọc mã từ Worker.
3. Log in `CALLBACK` rồi một mã trạng thái là Worker đã nhận kết quả. Log `CALLBACK_SKIPPED` nghĩa là thiếu `CALLBACK_URL` hoặc `JUDGE_SECRET`. Workflow dừng giữa chừng thì bước cuối gọi callback với verdict `SYSTEM`. Lượt còn `QUEUED` quá 2 phút cũng thành `SYSTEM`.

## Cài đặt

1. Tạo OAuth client theo mục [Google OAuth](#google-oauth) bên dưới.
2. Điền `GOOGLE_CLIENT_ID` vào `config.js`.
3. Tạo Worker và D1 theo [Cloudflare Worker](#cloudflare-worker).
4. Nếu đang có dữ liệu trên Google Sheet, chuyển sang D1 theo [Chuyển từ Sheet sang D1](#chuyển-từ-sheet-sang-d1).
5. Dựng lại máy chấm isolate để nó nhận URL callback của Worker. Lệnh nằm ở cuối mục Cloudflare Worker.
6. Dán URL Worker vào `WORKER_URL` trong `config.js`, tăng `config.js?v=` và `js/app.js?v=` trong `index.html`, rồi xuất bản lại trang.

Giới hạn: mã tối đa 30000 ký tự, một lượt đang chạy. Precheck trên trình duyệt không giới hạn số lần. Check tối đa 10 lần mỗi giờ. Submit tối đa 5 lần mỗi giờ. Lượt chờ quá 2 phút thành SYSTEM.

## Cloudflare Worker

Mã nằm trong `worker/`. Worker nhận các action `me`, `board`, `standing`, `summary`, `history`, `status`, `submit`. Trang bảng xếp hạng gọi `board` một lần. `me` trả thêm hạng của tài khoản để thanh trên cùng không hỏi thêm. Máy chấm gọi `callback` và `source`. Dữ liệu nằm trong D1: `users`, `submissions`, `solves`. Mỗi tài khoản giữ 15 lượt nộp gần nhất. Cột `code` của `solves` giữ mã Submit cuối của bài đó và không ra bảng xếp hạng.

Cần tài khoản Cloudflare, Node.js, và Wrangler.

1. Đăng nhập:

```text
npx wrangler login
```

2. Tạo database, chạy lệnh trong thư mục `worker`:

```text
npx wrangler d1 create iai-codelab
```

Copy `database_id` mà lệnh in ra, dán vào `worker/wrangler.toml`, thay dòng `00000000-0000-0000-0000-000000000000`.

3. Tạo bảng:

```text
npx wrangler d1 execute iai-codelab --remote --file=schema.sql
```

Nếu D1 đã có bảng từ trước, chạy thêm các cột mới trước khi deploy Worker:

```text
npx wrangler d1 execute iai-codelab --remote --file=migrate-stats.sql
```

Lệnh này thêm `submissions.unfocus`, `solves.keystrokes`, `solves.unfocus` và `solves.fails`. Chạy một lần. Không tính lại điểm cũ và không đếm lại các lần sai trước đó. `fails` bắt đầu từ 0. Cột `submissions.keystrokes` đã có trên D1 hiện tại.

4. Trong `worker/wrangler.toml`, kiểm tra `[vars]`:
   - `GOOGLE_CLIENT_ID`: cùng Client ID với `config.js`.
   - `ALLOWED_DOMAIN`: `vnu.edu.vn`.
   - `PROBLEMS_URL`: URL công khai của `problems.json`.
   - `JUDGE_SERVERS`: URL máy chấm, cách nhau bởi dấu phẩy nếu có nhiều máy. Ví dụ `https://codelab.linguist-ai.app`.
   - `CALLBACK_URL`: để trống nếu Worker được gọi đúng địa chỉ `https://...workers.dev` hoặc tên miền riêng đã gắn vào Worker. Worker sẽ gửi địa chỉ đó cho máy chấm.
   - `MAX_CHECK_PER_HOUR` và `MAX_SUBMIT_PER_HOUR`.

5. Đặt secret chấm bài. Dùng đúng chuỗi `JUDGE_SECRET` mà máy chấm đang giữ:

```text
npx wrangler secret put JUDGE_SECRET
```

6. Deploy. Lần đầu có Durable Object, Wrangler tạo class `SubmissionWait` theo mục `migrations` trong `wrangler.toml`. Trang mở WebSocket tới Worker để chờ kết quả chấm, không hỏi lại mỗi giây.

```text
npx wrangler deploy
```

Lệnh in URL dạng `https://iai-codelab.<tài-khoản>.workers.dev`. Mở URL đó trên trình duyệt phải thấy `{"ok":true,"service":"iai-codelab"}`.

7. Dán URL đó vào `WORKER_URL` trong `config.js`. Trong `index.html`, tăng `config.js?v=` và `js/app.js?v=`. Xuất bản lại trang web, rồi Ctrl+F5.

8. Trong thư mục `codelab-judge/server` trên máy chấm, lấy mã mới rồi dựng lại:

```text
docker compose --profile extra up -d --build
```

Bỏ `--profile extra` nếu máy đó chỉ chạy một container.

`JUDGE_SECRET` trên Worker và trên máy chấm phải là một chuỗi. Worker gửi chuỗi này khi gọi `POST /grade`, và máy chấm gửi lại khi gọi `callback`.

## Chuyển từ Sheet sang D1

Làm bước này sau khi đã tạo bảng D1, và trước khi học viên nộp bài trên Worker. Chạy lại thì các dòng trùng khóa bị ghi đè, không nhân đôi.

1. Mở spreadsheet **IAI CodeLab Data**.
2. Chọn trang **Users**. **Tệp → Tải xuống → Giá trị được phân tách bằng dấu phẩy (.csv)**. Lưu thành `users.csv`.
3. Làm tương tự với trang **Submissions** và trang **Solves**, lưu `submissions.csv` và `solves.csv`. Giữ nguyên hàng tiêu đề. Không xuất trang Tổng hợp.
4. Trong thư mục repo trang web:

```text
python scripts/sheet_to_d1.py users.csv submissions.csv solves.csv -o migrate.sql
```

Script in số dòng Users, Submissions và Solves. Đối chiếu với số dòng trên sheet, không tính hàng tiêu đề.

5. Nạp vào D1, từ thư mục `worker`:

```text
npx wrangler d1 execute iai-codelab --remote --file=../migrate.sql
```

6. Kiểm tra số dòng:

```text
npx wrangler d1 execute iai-codelab --remote --command "SELECT COUNT(*) AS users FROM users; SELECT COUNT(*) AS submissions FROM submissions; SELECT COUNT(*) AS solves FROM solves;"
```

7. Đăng nhập trang web, mở Bảng xếp hạng. Hạng của bạn, bảng, 10 lần Submit gần nhất và 15 lượt của bạn phải khớp dữ liệu đã chuyển. Cột mã nguồn không hiện trên bảng xếp hạng.

File CSV và `migrate.sql` chứa email và mã nguồn. Không commit các file đó. `.gitignore` đã bỏ qua chúng.

Sheet chỉ giữ 15 lượt gần nhất của mỗi người, nên D1 cũng chỉ nhận được chừng đó. Điểm trên Solves được giữ nguyên, kể cả điểm đã lưu trước khi bài trung bình và bài khó tăng điểm, và kể cả điểm đã lưu trước khi phạt theo số lần sai. Lần AC đầu sau khi bật thống kê mới mới áp dụng mức phạt.

Precheck dùng Pyodide, Clang WASM và javac WASM đã tải sẵn trong `vendor/`. Ba máy được khởi động khi mở trang; nút Precheck khóa đến khi khởi động xong. Check và Submit gửi máy chấm, không đợi máy trên trình duyệt. Cùng một mã nguồn chỉ biên dịch một lần, rồi chạy lại với từng stdin. Nếu máy chính không chạy, Python chuyển sang Skulpt và C/C++ chuyển sang JSCPP. Java cần trình duyệt có WebAssembly GC. Font, trình soạn mã và các máy chạy này đều nằm trong repo, không tải từ CDN khi chạy. Nút đăng nhập Google vẫn tải từ `accounts.google.com`. Khung hàm của từng bài nằm trong `scaffold` của `problems.json`.

## Google OAuth

Trang dùng nút đăng nhập Google (Google Identity Services). Google trả về một ID token. Worker kiểm tra token đó tại `https://oauth2.googleapis.com/tokeninfo`. Không cần client secret, và không điền secret vào `config.js`.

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

### Gắn vào trang và Worker

Điền cùng một Client ID vào hai chỗ:

- `config.js`: `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_ID` trong `worker/wrangler.toml`

`ALLOWED_DOMAIN` để `vnu.edu.vn` ở cả `config.js` và `wrangler.toml`. Tham số `hd` trên trình duyệt chỉ gợi ý cho cửa sổ chọn tài khoản. Việc chặn miền nằm ở Worker: token phải đúng client id (`aud`), email đã xác minh (`email_verified`), và email kết thúc bằng `@vnu.edu.vn`.

### Khi nút đăng nhập không hiện hoặc báo lỗi

- Origin trên Cloud Console khác địa chỉ đang mở (thiếu `https`, sai cổng, hoặc thêm đường dẫn `/ten-repo`).
- Client ID trong `config.js` khác Client ID trên Worker. Token bị từ chối với lỗi không dành cho ứng dụng này.
- Ứng dụng vẫn ở trạng thái Testing và email đang dùng chưa nằm trong Test users.
- Email không kết thúc bằng `@vnu.edu.vn`, hoặc email Google chưa được xác minh.
