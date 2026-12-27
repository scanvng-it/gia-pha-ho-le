-- Gia Phả Họ Lê: ẩn/hiện một thành viên trên phả đồ và bản in.
-- CHỈ là file chuẩn bị; không tự chạy migration này.
-- NULL/cột chưa tồn tại không làm thay đổi dữ liệu người hiện có.
ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS hien_thi_in boolean NOT NULL DEFAULT true;

UPDATE public.members
SET hien_thi_in = true
WHERE hien_thi_in IS NULL;

COMMENT ON COLUMN public.members.hien_thi_in IS
  'true (mặc định): hiển thị trên phả đồ và bản in; false: ẩn khỏi phả đồ/bản in nhưng giữ hồ sơ và quan hệ.';
