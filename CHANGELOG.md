# Nhật ký cập nhật

## v1.6.0 — 25/12/2026 (Bản in 120×240 mới: file PDF nét, line gọn, ô ngang)
- Hộp **In ấn** → mục 5 có thêm thẻ **Bản in 120×240 mới (file PDF nét)**: nút **Tải PDF in 120×240** cho file PDF đúng khổ 1200×2400mm, chữ và line là nét vector nên phóng to vẫn sắc, mang thẳng ra tiệm in (~1MB); nút **Tải ảnh xem trước** cho JPEG 4800×2400 để gửi Zalo. Có 2 ô Người lập, Người thu thập (để trống thì không in, lưu trên máy).
- **Thẻ "Xuất bản in gia phả" (mục 1) đổi sang kiểu mới**, vẫn xuất JPEG 9600×4800 như trước. Không còn kiểu vẽ cũ. Thẻ "Xuất phả đồ trực quan" không đổi.
- Kiểu mới: line nối con nằm sát đầu ô con, mỗi nhà một line dọc lên cha, ít đoạn dọc dài; suất đinh còn sống đời 5–6 được ô ngang khi còn chỗ (có con, có vợ, sinh trước được ưu tiên), từ đời 7 ô dọc; nhãn đời tròn to trong viền trái; ô chú thích tự tìm chỗ trống (ngày in dương và âm, người lập, tổng người, đã mất, liệt sỹ, chú giải màu chữ kèm số người); chữ tên nhỏ nhất không nhỏ hơn bản cũ.
- Người đã mất chưa có năm mất: có ngày giỗ ghi "Giỗ 24/01"; có năm sinh mà không có ngày giỗ ghi "1937 – Đã mất"; không có gì ghi "Đã mất". Người có năm mất vẫn "1937 – 1995". Không sửa dữ liệu.
- PDF in thử A4/A3 (mục 5) khi chọn bản in gia phả cũng ra kiểu mới.
- Có file `public/images/print-frame-hd.jpg` (ảnh khung ≥9600px) thì bản in tự dùng cho viền và rồng nét hơn; chưa có thì dùng `print-frame.webp` như cũ.
- Code mới nằm riêng ở `src/features/in-moi/ban-in-vr6/`; `posterRowLayout.ts` thêm 1 tham số tùy chọn (không truyền thì xếp như cũ), `printExport.ts` chỉ còn gọi sang module mới cho bản in gia phả.
- Chỉ đổi code, **không có migration, không đổi dữ liệu, không thêm biến Vercel, không thêm gói npm**.
- Nâng cấp từ v1.5.1: chỉ lấy code mới, Redeploy. Lần đầu mở bản in gia phả chờ thêm vài giây để xếp chỗ.

## v1.5.1 — 24/12/2026 (thứ tự anh chị em, màu vai trò, thêm con chọn mẹ, chặn đường dẫn ảnh)
- **Ẩn mẹ vẫn giữ thứ tự con**: bỏ tích hiển thị cho mẹ thì con vợ cả không còn bị đẩy xuống cuối nhà, trên cây online lẫn bản in. Thứ tự vợ của mẹ chỉ giữ trong bản hiển thị, không lưu vào dữ liệu.
- **Thứ tự anh chị em một quy tắc cho mọi nhà**: cả nhà đã gán mẹ thì gom con theo mẹ (con vợ cả trái, con vợ hai phải), trong cùng mẹ xếp từ lớn đến bé; còn người chưa gán mẹ thì cả hàng con xếp theo tuổi. Chỉ xếp theo tuổi khi nhà có từ 2 năm sinh trở lên, không thì giữ thứ tự giấy. Nhãn "Thứ N" khớp vị trí trái → phải trên phả đồ, bản in, bảng thông tin và Xem theo nhánh. **Bản in theo cùng quy tắc này.**
- Bảng **Kiểm tra gia phả** có thêm cảnh báo "Chưa gán đủ bố mẹ" (trừ Cụ Tổ): bấm để mở người đó; gợi ý mẹ chỉ để hỏi, không tự điền, không chặn lưu.
- **Màu theo vai trò khớp phả đồ**: suất đinh và Cụ Tổ đỏ, vợ/con dâu đen, con gái xanh; dùng chung cho thẻ phả đồ, bảng thông tin và Xem theo nhánh.
- **Thêm con phải chọn mẹ**: ô "Mẹ của con" trong form thêm con. Bố 1 vợ thì chọn sẵn, bố nhiều vợ phải chọn đúng mẹ, chưa biết thì chọn rõ "Chưa rõ mẹ" (người đó vào danh sách cảnh báo). Admin duyệt đề xuất thì mẹ được ghi vào dữ liệu.
- Lưu ý: khi Admin sửa năm sinh hoặc thứ tự một người con, app đánh lại "Thứ" cả nhà đó theo quy tắc trên và ghi vào Nhật ký sửa như trước.
- **An toàn ảnh đại diện**: migration mới `supabase/migrations/0005_kiem_quyen_004.sql` chặn đường dẫn ảnh đại diện nằm ngoài thư mục `avatars/<mã người>/`; tự kiểm hàm lưu chỉ cho Admin và không còn cột mật khẩu dạng chữ, thiếu thì báo `DUNG:` và không đổi gì. Người dùng không thấy khác.
- Nâng cấp từ v1.5.0: lấy code mới, chạy `0005_kiem_quyen_004.sql` trong SQL Editor (sau 0004), Redeploy. Không chạy 0005 thì app vẫn chạy như cũ. Không thêm biến Vercel.

## v1.5.0 — 24/12/2026 (Xem theo nhánh, link tới một người, Tôi là ai, đường nối)
- **Xem theo nhánh** (bảng thông tin một người → "Xem theo nhánh"): người được chọn ở trên cùng, nam có vợ cùng ô; hàng con xếp từ lớn đến bé; dưới mỗi con là dải cháu thu nhỏ (kèm số con) và tên chắt; chọn 2/3/4 đời, mặc định 4. Thanh trên cùng là dòng trực hệ Cụ Tổ → người đang xem. Bấm ai thì người đó lên trên cùng; lên bố bằng nút ^, lăn chuột lên, vuốt xuống hoặc phím mũi tên lên; nút quay lại người vừa xem; nút "Về cây đầy đủ".
- **Link tới một người**: nút "Sao chép link" cho link dạng `…/#nguoi=<mã>`; mở link (sau khi đăng nhập) là vào thẳng Xem theo nhánh tại người đó.
- **Tôi là ai**: chọn "Đây là tôi" trong bảng thông tin (lưu trên máy, không lưu máy chủ, không cấp quyền); bảng thông tin người khác hiện "Bạn gọi người này là … · Người này gọi bạn là …"; nút "Đổi tôi là ai".
- **Con gái liên tiếp gộp hết vào 1 ô** trên phả đồ online (cây và Xem theo nhánh; trước đây tối đa 3 người một ô); con gái có con nối theo vẫn ô riêng. **Bản in không đổi** (vẫn luật cũ).
- **Đường nối hai người trên cây**: từ "Tôi là ai" hoặc hộp Xưng hô, cây sáng các ô và đoạn nối từ hai người lên tới tổ chung, các ô khác mờ; thanh dưới có nút Tắt.
- Code mới nằm riêng ở `src/features/xem-cay/`; các file tổng chỉ thêm điểm nối (App 18 dòng, cây 14, bảng thông tin 6, hộp xưng hô 4); luật gộp con gái thêm 1 tham số trong `treeLayout.ts` (mặc định giữ như cũ cho bản in).
- Chỉ đổi cách xem, **không có migration, không đổi dữ liệu, không thêm biến Vercel**.
- Nâng cấp từ v1.4.0: chỉ lấy code mới, Redeploy.

## v1.4.0 — 24/12/2026 (Kiểu in mới: Phả ký theo đời + PDF in thử A4/A3)
- Hộp **In ấn** có thêm mục **5. Kiểu in mới (lựa chọn thêm)**, đứng riêng. **Hai lựa chọn in 120×240 hiện có (bản in gia phả, phả đồ trực quan) giữ nguyên**, không đổi bố cục, cách vẽ hay nút tải ảnh.
- **Phả ký theo đời**: cả gia phả thành sách A4 có bìa, mục lục, mỗi đời một trang; mỗi người ghi năm sinh, năm mất, ngày giỗ âm, bố mẹ, vợ, các con; dòng "Còn thiếu" cho người thiếu năm sinh, năm mất hoặc ngày giỗ. In hoặc lưu PDF bằng nút In của trình duyệt. Chỉ ghi năm, không ghi nghề nghiệp, địa chỉ, số điện thoại.
- **PDF in thử A4/A3**: chọn một trong 2 bản in hiện có, cắt thành nhiều tờ để in ở nhà soát chữ trước khi ra tiệm; giấy A4/A3, cỡ 25%, 50% hoặc đúng khổ; mỗi tờ có lề máy in, nét đứt chỗ dán chồng 10mm, nhãn hàng/cột. Máy không vẽ nổi khổ đầy đủ (iPhone) thì PDF tự hạ độ nét. Không thêm gói npm.
- Code mới nằm riêng ở `src/features/in-moi/`; hộp In ấn chỉ thêm 4 dòng để gắn vào.
- Chỉ đổi code, **không có migration, không đổi dữ liệu, không thêm biến Vercel**.
- Nâng cấp từ v1.3.1: chỉ lấy code mới, Redeploy.

## v1.3.1 — 23/12/2026
- Cụ Tổ đời 1 hiện "Cụ Tổ", vợ hiện "Vợ Cụ Tổ", không còn "Con thứ 1".
- Thống kê có hàng Tổng/Đã mất/Còn sống; thống kê, xác nhận và số đầu trang chỉ tính người hiển thị.
- Chỉ đổi cách hiển thị, **không có migration, không đổi dữ liệu**.
- Nâng cấp từ v1.3.0: chỉ lấy code mới, Redeploy.

## v1.3.0 — 23/12/2026 (bản cập nhật lớn: Sao lưu 1 chạm + Khôi phục)
- Khung mới **Sao lưu đầy đủ (dữ liệu + ảnh)** trong Xuất nhập file dữ liệu (chỉ Admin):
  - **Sao lưu lên Google Drive**: app tự tạo thư mục "Sao lưu gia phả" trong Drive người bấm, tải file lên, kiểm mã sha256 trên Drive. Chỉ xin quyền `drive.file` (app chỉ thấy file do chính app tạo). Cần biến tùy chọn `VITE_GOOGLE_CLIENT_ID`.
  - **Tải file sao lưu về máy**: luôn có, dùng khi chưa có khóa Google hoặc đăng nhập Google lỗi.
  - Mỗi bản là 1 file `.zip`: 9 bảng dữ liệu (người, nhật ký sửa, xác nhận, đề xuất chờ duyệt, ảnh/ký ức, cài đặt, ấn bản in, lần xuất), toàn bộ ảnh trong kho, 1 file CSV theo mẫu Excel đơn giản (mở bằng Excel, nhập lại được), số kiểm. **Không chứa mật khẩu** (bỏ hẳn cột mật khẩu chữ cũ nếu còn).
  - **Khôi phục từ bản sao lưu**: kiểm file trước (sửa một chữ là từ chối), app đang có người thì phải gõ `GHI DE <số người>` và app tự tải bản hiện tại về máy trước khi thay; thay 9 bảng trong một lần, lỗi là hủy hết, dữ liệu cũ giữ nguyên; giữ email nhắc giỗ của app đích; đẩy lại ảnh.
  - Cùng định dạng với script sao lưu của người quản trị (lệnh 041/042), nên hai bên khôi phục được file của nhau.
- Migration mới `supabase/migrations/0004_sao_luu_khoi_phuc.sql` (chỉ thêm 2 hàm, không đổi dữ liệu). `schema.sql` đã gộp sẵn cho cài mới.
- Nâng cấp từ v1.2.4: **sao lưu trước** (bằng cách cũ), lấy code mới, chạy `0004_sao_luu_khoi_phuc.sql` trong SQL Editor, deploy lại. Không chạy 0004 thì nút Sao lưu/Khôi phục báo "Database chưa có hàm sao lưu", phần khác vẫn chạy. Muốn nút Drive thì thêm `VITE_GOOGLE_CLIENT_ID` (README mục "Sao lưu lên Google Drive") rồi Redeploy.

## v1.2.4 — 21/12/2026
- Bảo mật nhắc giỗ: `/api/remind-gio` bắt buộc biến `CRON_SECRET`. Thiếu biến thì link từ chối, không đọc dữ liệu, không gửi email. Phản hồi không còn trả email người nhận.
- Nâng cấp từ v1.2.3: không migration, không đổi dữ liệu. Họ bật nhắc giỗ qua email phải có `CRON_SECRET` trên Vercel (chưa có thì đặt chuỗi ngẫu nhiên dài) rồi Redeploy, nếu không nhắc giỗ sẽ dừng. Họ không dùng nhắc giỗ email không phải làm gì.

## Tài liệu 21/12/2026 (không đổi code, không migration)
- README bước 4: thêm 2 dòng SQL bắt buộc gán vai trò `admin`/`member` và câu kiểm lại; nhắc tích Auto Confirm User. Thiếu bước này thì gõ đúng mật khẩu vẫn báo sai.
- README bước 5–6: thêm biến `VITE_KHUNG_IN_CO_SAN_CHU=1` cho Vercel vì ảnh khung in kèm theo đã có sẵn chữ; thiếu biến thì bản in chữ chồng chữ.
- Họ đã cài v1.0.0–v1.2.3: thêm biến đó trên Vercel rồi Redeploy; không cần chạy SQL.

## v1.2.3 — 19/12/2026
- Màn cover đỏ tươi ánh vàng kim: 100 câu châm ngôn đạo hiếu thư pháp đen đổi mỗi lần mở, tiêu đề 2 dòng như chiếu thư chữ vàng kim viền đen, nút Vào xem gia phả.
- Lịch giỗ đồng bộ điện thoại chọn theo từng người; giỗ sắp tới giữ banner bên trong app.
- Xuất Excel theo chi chọn người đầu chi, xuất tổng đủ người kể cả chi chưa nối; chống file trống.
- Sửa Excel Repairs: thứ tự XML đúng chuẩn Microsoft Excel, mở thẳng sheet dữ liệu.
- Nâng cấp từ v1.2.2: sao lưu trước, không migration mới, deploy lại, dữ liệu/xác nhận/custom giữ nguyên.

## v1.2.2 — 19/12/2026
- Giới tính tự nhảy theo Vai trò và khóa xanh trong Excel/Bảng Excel nhanh: Cụ Tổ/Con trai Nam, Con gái/Vợ/Con dâu Nữ.
- Cột Kiểm tra tự báo trùng thứ tự vợ/con, ID bố/mẹ/chồng sai giới tính/vai trò/đời, khai bố/chồng sau con/vợ, năm mất trước năm sinh, năm tương lai, ngày giỗ âm sai.
- Hướng dẫn khai theo từng nhà chồng → vợ → con; app tự sắp con theo mẹ rồi theo tuổi.
- Dòng trống file mẫu bổ sung công thức Đời tự nhảy.

# Nhật ký cập nhật

## v1.2.1 — 19/12/2026
- Excel chống nhầm theo Vai trò: chọn Cụ Tổ/Vợ/Con trai/Con gái/Con dâu chưa rõ chồng thì ô ID bố/mẹ/chồng không thuộc vai trò tự đỏ và khóa, không bấm chọn/gán được; ô thuộc vai trò mở vàng. Áp dụng file xuất Excel, Bảng Excel nhanh và tab Huong_dan.
- Nâng cấp từ v1.2.0: sao lưu trước, không migration mới, deploy lại, dữ liệu/xác nhận/custom giữ nguyên.

## v1.2.0 — 19/12/2026
- Nối chi đơn giản: đầu chi chưa nối, chọn bố/mẹ, xem trước, hoàn tác, cảnh báo trùng; người xác nhận ngay trong panel nối.
- Nhập Excel mẫu vàng/xanh (Đời bắt đầu nhánh), xuất Excel theo chi/đời và tổng gia phả; màn Xuất nhập file dữ liệu gọn, Excel trên 5MB lưu CSV.
- Xếp con mẹ cả bên trái, mẹ thứ bên phải (online + bản in).
- Màu ô tích hiển thị cam/X → xanh lá/V.
- Chống nhầm quan hệ: vợ/con dâu để trống Bố/Mẹ, con trai/con gái để trống Chồng, Cụ Tổ để trống cả ba; Bảng Excel nhanh khóa trống, công thức Kiểm tra và nhập Excel báo/bỏ qua ô điền nhầm.
- Nâng cấp từ v1.1.0: sao lưu trước, không migration mới, deploy lại, dữ liệu/xác nhận giữ nguyên.

## v1.1.0 — 17/12/2026
- Xếp thứ tự vợ lên/xuống, tự đánh số lại.
- Bỏ tích hiển thị: ẩn cả phả đồ online và bản in, chỉ còn chi tiết quan hệ; danh sách ẩn trong In ấn.
- Tiến độ xác nhận: Hiển thị danh sách Tất cả/Đã/Chưa, XÁC NHẬN một chạm; bỏ Copy link chi.
- Nâng cấp từ v1.0: sao lưu trước, chạy migration còn thiếu theo thứ tự `0001` → `0002` → `0003` trong `supabase/migrations/` (chạy lại không lỗi), deploy lại, dữ liệu/xác nhận giữ nguyên.

## v1.0.0 — 16/12/2026
- Bản chia sẻ đầu tiên: phả đồ online, bản in 120x240, xác nhận họ hàng, Auth Admin/Thành viên.
