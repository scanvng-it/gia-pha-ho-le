# Gia Phả Dòng Tộc — bản chia sẻ miễn phí

Ứng dụng web quản lý và tra cứu gia phả dạng cây cho một dòng họ: xem cây
theo đời, tìm người không dấu, tra xưng hô, đề xuất sửa thông tin có phê
duyệt, nhật ký sửa kể cả Admin, kiểm tra dữ liệu tự động, xác nhận thông
tin theo chi (nút Tiến độ xác nhận + Copy link từng chi), nhắc ngày giỗ,
ảnh đại diện/ảnh mộ, biệt danh, nơi an táng, link bản đồ, đường kim vàng
về cụ tổ khi chạm/rê chuột vào ô, và in phả đồ khổ lớn 120×240 cm (hai
lựa chọn "Xuất bản in gia phả" hàng ngang và "Xuất phả đồ trực quan" theo
cành; ô ngang đời 1–4 chữ to hơn, vạch chia từng người, xuất JPEG nét cao
khoảng 10MB tải ngay trên điện thoại).

Bản này chỉ kèm dữ liệu giả họ "Mẫu" (44 người, 9 đời) để xem thử, có
đủ các ca thường gặp: nhiều vợ, con nuôi, con nối theo mẹ, liệt sỹ, chưa
rõ còn sống hay đã mất, người ngoài họ lấy vào và nhánh đứt. Không giới
hạn số đời trên cây web. Lưu ý: bản in khổ 120×240 được thiết kế cho
khoảng 9 đời; họ nhiều đời hơn app sẽ báo không vừa khổ thay vì in chữ
quá nhỏ.

## Ảnh chụp màn hình (dữ liệu giả họ Mẫu)

Cây gia phả mở hết 9 đời:

![Cây gia phả họ Mẫu](docs/cay-gia-pha-mau.png)

Chi tiết một người (ca nhiều vợ):

![Chi tiết người họ Mẫu](docs/chi-tiet-nguoi-mau.png)

Bản in gia phả hàng ngang khổ 120×240 cm (họ Mẫu ít người nên cây nằm
giữa khổ; họ đông người cây sẽ trải rộng hơn):

![Bản in gia phả họ Mẫu](docs/ban-in-gia-pha-mau.png)

Hộp đăng nhập một nút ĐĂNG NHẬP:

![Đăng nhập họ Mẫu](docs/dang-nhap-mau.png)

Tiến độ xác nhận và Copy link từng chi:

![Tiến độ xác nhận họ Mẫu](docs/tien-do-xac-nhan-mau.png)

## Cần chuẩn bị

- Tài khoản [Supabase](https://supabase.com) (gói Free đủ dùng cho một họ).
- Tài khoản [Vercel](https://vercel.com) để triển khai web (gói Free).
- [Node.js](https://nodejs.org) 18 trở lên nếu chạy thử trên máy.

## Cài đặt từng bước

### 1. Lấy mã nguồn

Đăng nhập GitHub, bấm Fork ở góc trên phải để có bản riêng (cần bản này để Vercel tự cập nhật). Không dùng GitHub thì bấm Code > Download ZIP.

### 2. Tạo project Supabase

Tạo project mới của riêng dòng họ bạn, chọn vùng gần Việt Nam
(Singapore). Đặt mật khẩu database và lưu lại cẩn thận.

### 3. Chạy file SQL

Mở **SQL Editor → New query**, dán toàn bộ nội dung `supabase/schema.sql`
và chạy. File này tạo đủ bảng, bucket ảnh `gia-pha-media`, hàm lưu chỉ
Admin và bật RLS: chưa đăng nhập (anon) không đọc, không ghi được gì;
Thành viên chỉ đọc + gửi đề xuất; chỉ Admin ghi dữ liệu chính.

### 4. Tạo tài khoản đăng nhập

Trong **Authentication → Sign In / Providers**, tắt "Confirm email" và tắt
"Allow new users to sign up". Trong **Authentication → Users**, tạo hai
tài khoản với email do bạn tự chọn (email chỉ là tên tài khoản ẩn, người
dùng không phải gõ; có thể là địa chỉ tự đặt, không cần hộp thư thật):

- một email cho tài khoản Admin
- một email cho tài khoản Thành viên dùng chung

Ghi lại hai email này để điền ở bước 5. Hai email sẽ nằm trong mã chạy
trên trình duyệt (ai mở trang cũng xem được), vì vậy đừng dùng email cá
nhân nếu không muốn lộ. Tự đặt mật khẩu của riêng bạn (tối thiểu 6 ký tự). Bản này không có mật
khẩu mặc định ở bất kỳ đâu. Gán vai trò bằng `app_metadata.role`
(`admin` / `member`) cho từng tài khoản trong Authentication → Users.

### 5. Điền biến môi trường

Sao chép `.env.example` thành `.env` và điền URL + anon/publishable key
của project Supabase của bạn (Settings → API Keys), cùng hai email đã tạo
ở bước 4:

```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_ADMIN_EMAIL=
VITE_MEMBER_EMAIL=
```

Thiếu `VITE_ADMIN_EMAIL` hoặc `VITE_MEMBER_EMAIL` thì app báo "Chưa cấu
hình" và không đăng nhập được.

### 6. Chạy thử và deploy Vercel

```bash
npm install
npm run dev      # xem thử trên máy
npm run build    # bản triển khai
```

Deploy lên Vercel: import thư mục này thành project mới, đặt bốn biến môi
trường `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_ADMIN_EMAIL`,
`VITE_MEMBER_EMAIL` ở mục Environment Variables (Production), rồi Deploy.
Muốn Admin đổi mật khẩu ngay trong app và keep-alive chạy bằng khóa server
thì đặt thêm hai biến phía server `SUPABASE_URL` +
`SUPABASE_SERVICE_ROLE_KEY` (không tiền tố `VITE_`). Trước khi deploy
project nào cũng phải đặt `VITE_ADMIN_EMAIL`/`VITE_MEMBER_EMAIL` đúng email
tài khoản đang có trong Supabase Auth của project đó.

Supabase gói Free chỉ chạy 2 project cùng lúc và tự tạm dừng project sau
khoảng 7 ngày ít hoạt động (bấm Resume trong vòng 1 năm thì trở lại nguyên
trạng; quá hạn phải tải bản sao lưu dựng project mới). Gói Free cũng không
có sao lưu tự động hằng ngày nên hãy tự xuất dữ liệu định kỳ. App có sẵn
lịch chạy hằng ngày `/api/keep-alive` (khai báo trong `vercel.json`) đọc
nhẹ database để giữ project hoạt động, không phụ thuộc nhắc giỗ hay email. Lịch này dùng các biến Supabase ở trên, không cần cấu
hình thêm; nếu đặt `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` thì nó
dùng khóa server. Nhắc giỗ qua email là tùy chọn: đặt
thêm biến phía server `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
`RESEND_API_KEY`, `REMINDER_FROM_EMAIL`, `CRON_SECRET` trên Vercel
(tuyệt đối không tiền tố `VITE_`, không đưa vào code/repo).

### 7. Nạp dữ liệu mẫu, rồi nhập họ của bạn

- Đăng nhập Admin, dùng nút nạp dữ liệu mẫu để xem thử họ "Mẫu"
  (`data/gia-pha-mau.csv`, 23 cột).
- Khi dùng thật: xóa dữ liệu mẫu, chuẩn bị file CSV của dòng họ bạn theo
  đúng 23 cột của file mẫu, kiểm tra bằng
  `node scripts/validate-csv.mjs <file.csv>`, rồi đăng nhập Admin và nhập
  qua giao diện (có màn hình So sánh trước khi lưu).
- Ảnh kèm theo là bản không chữ; thay bằng ảnh của dòng họ bạn trong
  `public/images/`, `public/icon-192.png`, `public/icon-512.png`.

## Đăng nhập

Hộp đăng nhập vẫn giữ ô mật khẩu và nút **ĐĂNG NHẬP** như cũ: mật khẩu
Thành viên vào đúng tài khoản Thành viên, mật khẩu Admin vào đúng tài khoản
Admin. Sau khi đăng nhập bằng mật khẩu, mở lại hộp đăng nhập khi đang ở
trong app, nhập lại mật khẩu của tài khoản hiện tại và chọn **ĐĂNG KÝ VÂN
TAY / KHUÔN MẶT** để tạo passkey cho thiết bị này. Khi phiên đăng nhập hết
hạn hoặc đã đăng xuất, có thể chọn **ĐĂNG NHẬP BẰNG VÂN TAY / KHUÔN MẶT**.
Nếu phiên còn hiệu lực, app vẫn tự mở như trước, không hỏi xác thực lại.

Passkey được Supabase Auth gắn trực tiếp với đúng tài khoản đã đăng ký;
Admin và Thành viên không dùng chung passkey. Thiết bị tự xác thực bằng
vân tay, khuôn mặt, PIN hoặc phương thức mở khóa an toàn mà hệ điều hành
hỗ trợ. Dữ liệu sinh trắc học không được gửi lên Supabase; máy chủ chỉ lưu
thông tin khóa công khai để xác minh. Có thể tiếp tục đăng nhập bằng mật
khẩu nếu thiết bị không hỗ trợ passkey.

**Bật passkey một lần trên Supabase:** vào Authentication → Passkeys,
bật Enable Passkey authentication, đặt:
- Relying Party Display Name: `Gia Phả Họ Lê`
- Relying Party ID: `gia-pha-ho-le.pages.dev`
- Relying Party Origins: `https://gia-pha-ho-le.pages.dev`

Không thêm dấu gạch cuối URL hoặc các tên miền preview. Không đổi Relying
Party ID sau khi đã đăng ký passkey, vì sẽ làm các passkey cũ không dùng
được. Tính năng passkey dùng Supabase JS 2.120.0 trở lên.

## Cập nhật từ bản cũ

Đã cài bản trước thì không cần cài lại: lấy code mới (Fork tự cập nhật
hoặc tải ZIP đè), chạy thêm trong SQL Editor lần lượt
`supabase/013-nhap-lieu.sql` rồi `supabase/031-xoa-anh.sql` (chạy lại nhiều
lần không sao), đặt thêm biến server ở bước 6 nếu chưa có, rồi deploy lại.
Cài mới từ đầu chỉ cần `supabase/schema.sql` (đã gộp đủ).

Tài khoản Thành viên là tài khoản dùng chung cho cả họ, nên app không biết
chắc ai đang bấm: người có mật khẩu Thành viên có thể gõ tên người khác khi
xác nhận hay đề xuất sửa. Bù lại, mọi thay đổi đều ghi vào nhật ký (tên đã
gõ, thời gian, giá trị cũ và mới) và Admin hoàn tác được. Chỉ chia mật khẩu
Thành viên trong con cháu trong họ, và đổi mật khẩu khi nghi bị lộ.

Xuất ảnh in khổ 120×240 ra JPEG 9600×4800px chất lượng cao (khoảng
10MB), bấm tải ngay trên điện thoại được; máy yếu tự thử lại khổ nhỏ hơn
để vẫn tải được.

## Giấy phép

PolyForm Noncommercial License 1.0.0 — xem file `LICENSE`. Miễn phí cho
mục đích phi thương mại (dòng họ, gia đình, cộng đồng); không dùng để
kinh doanh, bán lại hay thu phí dịch vụ trên bản này.

Bản quyền © 2026 NGUYỄN VĂN HÁN - GIA TỘC HỌ NGUYỄN - Ô CÁCH

## Ủng hộ dự án

App này miễn phí và sẽ luôn miễn phí cho mọi dòng họ. Tác giả là một người đi làm bình thường, dành nhiều tối và cuối tuần để làm ra nó, tác giả chỉ mong con cháu đời sau giữ được cội nguồn.

Tác giả biết ai cũng có lúc khó khăn, chính tác giả cũng vậy. Nhưng tác giả tin cho đi rồi sẽ nhận lại, và gia phả là thứ dòng họ nào cũng nên có.

Nếu app giúp dòng họ anh chị đỡ được công sức, anh chị có thể mời tác giả một ly cà phê. Khoản nào, dù nhỏ, cũng là động lực để tác giả tiếp tục sửa lỗi, thêm tính năng và hỗ trợ các dòng họ khác.

<img src="docs/qr-ung-ho.jpg" alt="Mã QR ủng hộ dự án" width="240">

Vietcombank – 9973987261 – NGUYEN VAN HAN

Không ủng hộ cũng không sao cả. Anh chị dùng app, giới thiệu cho dòng họ khác và báo lỗi giúp tác giả, như vậy là quý lắm rồi. Tác giả xin cảm ơn anh chị.

## Hướng dẫn cài đặt giúp – gói 699k

Không rành công nghệ mà muốn có người hướng dẫn cài đặt giúp và hướng dẫn
trưởng họ sử dụng? Gói hướng dẫn cài đặt giúp: 699.000đ (chỉ gồm cài đặt;
nhập liệu phả giấy tính riêng theo số người). Đăng ký tại form [Đăng ký cài đặt Gia phả dòng họ](https://forms.gle/jDpmctYAKMNSrrJ28).

Nếu thấy hữu ích, hãy bấm Star cho repo.
