// Lệnh 046 — vẽ an toàn cho PDF in thử (module Kiểu in mới).
// Safari trên iPhone/iPad chỉ cho một canvas tối đa khoảng 16,7 triệu điểm
// ảnh: 9600×4800 và 7200×3600 vượt mức, canvas có thể ra trắng mà không báo
// lỗi. PDF in thử tự thử khổ nhỏ dần và kiểm ảnh có nét. Chỉ dùng trong
// module này; nút tải ảnh JPEG của 2 bản in cũ không đổi.
// File không phụ thuộc gói nào để test chạy thẳng bằng Node.

/** Diện tích canvas lớn nhất Safari iOS cho phép (4096 × 4096). */
export const SAFARI_MAX_CANVAS_AREA = 16_777_216;
/** Khổ ngang thử lần lượt: đầy đủ, rồi nhỏ dần; 5600×2800 vừa giới hạn Safari. */
export const KHO_VE_THU = [9600, 7200, 5600] as const;

/** Canvas đã có nét vẽ thật chưa (nền in tô kín, nên điểm nào cũng phải đục). */
export function canvasCoNet(canvas: HTMLCanvasElement): boolean {
  const w = canvas.width;
  const h = canvas.height;
  if (!w || !h) return false;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const diem: Array<[number, number]> = [
    [1, 1],
    [w - 2, 1],
    [Math.floor(w / 2), Math.floor(h / 2)],
    [1, h - 2],
    [w - 2, h - 2],
  ];
  try {
    for (const [x, y] of diem) {
      if (ctx.getImageData(Math.max(0, x), Math.max(0, y), 1, 1).data[3] > 0) return true;
    }
    return false;
  } catch {
    return true; // không đọc được điểm ảnh thì coi như có nét, không chặn nhầm
  }
}

/** Trả bộ nhớ canvas lớn ngay (iPhone giới hạn tổng bộ nhớ canvas). */
export function giaiPhongCanvas(canvas: HTMLCanvasElement | null | undefined): void {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}
