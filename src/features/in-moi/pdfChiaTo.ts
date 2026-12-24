// Lệnh 046 — PDF chia tờ A4/A3 để in thử bản 120×240 ở nhà, soát chữ trước
// khi ra tiệm in khổ lớn. Mỗi tờ có lề máy in, phần dán chồng 10mm và nhãn
// "Hàng r, cột c". Ý tưởng học từ giapha-os (homielab, MIT); mã viết lại.
//
// Không thêm gói npm: file PDF tự ghi (mỗi tờ một ảnh JPEG). Phần tính toán
// và ghi PDF không phụ thuộc trình duyệt để test chạy thẳng bằng Node.

/** Khổ bản in thật (mm): 240 × 120 cm. */
export const POSTER_W_MM = 2400;
export const POSTER_H_MM = 1200;
/** Dán chồng giữa hai tờ cạnh nhau. */
export const DAN_CHONG_MM = 10;
/** Lề máy in mỗi phía (đa số máy in gia đình không in sát mép). */
export const LE_MAY_IN_MM = 6;

export type KhoGiay = 'A4' | 'A3';
/** Kích thước tờ nằm ngang (mm). */
export const KHO_GIAY_MM: Record<KhoGiay, { w: number; h: number }> = {
  A4: { w: 297, h: 210 },
  A3: { w: 420, h: 297 },
};
/** Tỉ lệ in so với bản thật: 1 = đúng 120×240, 0,5 = 60×120, 0,25 = 30×60. */
export const TI_LE_IN = [0.25, 0.5, 1] as const;
export type TiLeIn = (typeof TI_LE_IN)[number];

export interface To {
  hang: number;
  cot: number;
  /** Vùng trên bản thật (mm) mà tờ này in. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface KeHoachChiaTo {
  kho: KhoGiay;
  tiLe: TiLeIn;
  huong: 'ngang' | 'doc';
  /** Kích thước tờ (mm) theo hướng đã chọn. */
  toW: number;
  toH: number;
  soHang: number;
  soCot: number;
  to: To[];
}

/** Điểm bắt đầu các tờ trên một chiều, chia đều để phần chồng ≥ danChong. */
function chiaTruc(dai: number, vung: number, danChong: number): { kich: number; batDau: number[] } {
  if (dai <= vung) return { kich: dai, batDau: [0] };
  const buoc = Math.max(vung - danChong, 1);
  const so = Math.ceil((dai - danChong) / buoc);
  const khoang = (dai - vung) / (so - 1);
  return { kich: vung, batDau: Array.from({ length: so }, (_, i) => i * khoang) };
}

function keHoachTheoHuong(kho: KhoGiay, tiLe: TiLeIn, huong: 'ngang' | 'doc'): KeHoachChiaTo {
  const g = KHO_GIAY_MM[kho];
  const toW = huong === 'ngang' ? g.w : g.h;
  const toH = huong === 'ngang' ? g.h : g.w;
  // Vùng in được trên tờ, quy về mm của bản thật.
  const vungW = (toW - 2 * LE_MAY_IN_MM) / tiLe;
  const vungH = (toH - 2 * LE_MAY_IN_MM) / tiLe;
  const chong = DAN_CHONG_MM / tiLe;
  const xs = chiaTruc(POSTER_W_MM, vungW, chong);
  const ys = chiaTruc(POSTER_H_MM, vungH, chong);
  const to: To[] = [];
  ys.batDau.forEach((y, hang) =>
    xs.batDau.forEach((x, cot) => to.push({ hang: hang + 1, cot: cot + 1, x, y, w: xs.kich, h: ys.kich })),
  );
  return { kho, tiLe, huong, toW, toH, soHang: ys.batDau.length, soCot: xs.batDau.length, to };
}

/** Chọn hướng tờ (ngang/dọc) tốn ít tờ hơn; bằng nhau thì để ngang. */
export function keHoachChiaTo(kho: KhoGiay, tiLe: TiLeIn): KeHoachChiaTo {
  const ngang = keHoachTheoHuong(kho, tiLe, 'ngang');
  const doc = keHoachTheoHuong(kho, tiLe, 'doc');
  return doc.to.length < ngang.to.length ? doc : ngang;
}

/** Nhãn ghi trên tờ, vd "Hàng 2, cột 3 · tờ 8/15 · A4 · 50%". */
export function nhanTo(t: To, k: KeHoachChiaTo, thuTu: number): string {
  return `Hàng ${t.hang}, cột ${t.cot} · tờ ${thuTu}/${k.to.length} · ${k.kho} · ${Math.round(k.tiLe * 100)}%`;
}

// --- Ghi PDF tối giản: mỗi trang một ảnh JPEG phủ đúng vùng in --------------

export interface TrangPdf {
  /** Byte JPEG của ảnh trang. */
  jpeg: Uint8Array;
  /** Kích thước ảnh (điểm ảnh). */
  pxW: number;
  pxH: number;
  /** Kích thước trang (mm). */
  trangW: number;
  trangH: number;
  /** Vị trí đặt ảnh trên trang (mm, tính từ góc trên trái) và cỡ ảnh khi in. */
  x: number;
  y: number;
  w: number;
  h: number;
}

const MM_TO_PT = 72 / 25.4;
const enc = new TextEncoder();
const so = (n: number) => (Math.round(n * 100) / 100).toString();

/** Ghép các trang thành file PDF (chuẩn PDF 1.4, ảnh nén DCT = JPEG gốc). */
export function ghiPdf(trang: TrangPdf[]): Uint8Array {
  const phan: Uint8Array[] = [];
  const viTri: number[] = [];
  let dai = 0;
  const them = (b: Uint8Array | string) => {
    const u = typeof b === 'string' ? enc.encode(b) : b;
    phan.push(u);
    dai += u.length;
  };
  const batDauObj = (so: number) => {
    viTri[so] = dai;
    them(`${so} 0 obj\n`);
  };
  them('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  // 1: Catalog, 2: Pages, rồi mỗi trang 3 đối tượng: Page, nội dung, ảnh.
  const soTrang = trang.length;
  const kids = trang.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  batDauObj(1);
  them('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  batDauObj(2);
  them(`<< /Type /Pages /Kids [${kids}] /Count ${soTrang} >>\nendobj\n`);
  trang.forEach((t, i) => {
    const page = 3 + i * 3;
    const noiDung = page + 1;
    const anh = page + 2;
    const pw = t.trangW * MM_TO_PT;
    const ph = t.trangH * MM_TO_PT;
    const lenh = `q ${so(t.w * MM_TO_PT)} 0 0 ${so(t.h * MM_TO_PT)} ${so(t.x * MM_TO_PT)} ${so(ph - (t.y + t.h) * MM_TO_PT)} cm /Im0 Do Q\n`;
    batDauObj(page);
    them(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${so(pw)} ${so(ph)}] ` +
        `/Resources << /XObject << /Im0 ${anh} 0 R >> >> /Contents ${noiDung} 0 R >>\nendobj\n`,
    );
    batDauObj(noiDung);
    them(`<< /Length ${enc.encode(lenh).length} >>\nstream\n${lenh}endstream\nendobj\n`);
    batDauObj(anh);
    them(
      `<< /Type /XObject /Subtype /Image /Width ${t.pxW} /Height ${t.pxH} /ColorSpace /DeviceRGB ` +
        `/BitsPerComponent 8 /Filter /DCTDecode /Length ${t.jpeg.length} >>\nstream\n`,
    );
    them(t.jpeg);
    them('\nendstream\nendobj\n');
  });
  const tongObj = 3 + soTrang * 3;
  const xref = dai;
  let bang = `xref\n0 ${tongObj}\n0000000000 65535 f \n`;
  for (let k = 1; k < tongObj; k++) bang += `${String(viTri[k]).padStart(10, '0')} 00000 n \n`;
  them(bang);
  them(`trailer\n<< /Size ${tongObj} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(dai);
  let o = 0;
  for (const p of phan) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/**
 * Cắt ảnh bản in 120×240 (canvas đã vẽ) thành các tờ và ghi PDF. Mỗi tờ:
 * nền trắng, ảnh nằm trong lề máy in, nét đứt ở mép dán chồng, nhãn hàng/cột.
 * Chạy trong trình duyệt.
 */
export async function taoPdfChiaTo(
  nguon: HTMLCanvasElement,
  k: KeHoachChiaTo,
  onTienDo?: (xong: number, tong: number) => void,
): Promise<Blob> {
  const pxMoiMm = nguon.width / POSTER_W_MM;
  const trang: TrangPdf[] = [];
  const toCanvas = document.createElement('canvas');
  try {
    for (let i = 0; i < k.to.length; i++) {
      const t = k.to[i];
      const sw = Math.max(1, Math.round(t.w * pxMoiMm));
      const sh = Math.max(1, Math.round(t.h * pxMoiMm));
      toCanvas.width = sw;
      toCanvas.height = sh;
      const ctx = toCanvas.getContext('2d');
      if (!ctx) throw new Error('Máy này không tạo được ảnh cho tờ PDF.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, sw, sh);
      ctx.drawImage(nguon, Math.round(t.x * pxMoiMm), Math.round(t.y * pxMoiMm), sw, sh, 0, 0, sw, sh);
      // Nét đứt: mép phải / dưới là chỗ tờ kế tiếp dán chồng lên (đo đúng
      // phần chồng thật với tờ bên phải / bên dưới).
      const phai = k.to.find((o) => o.hang === t.hang && o.cot === t.cot + 1);
      const duoi = k.to.find((o) => o.hang === t.hang + 1 && o.cot === t.cot);
      const chongX = phai ? (t.x + t.w - phai.x) * pxMoiMm : 0;
      const chongY = duoi ? (t.y + t.h - duoi.y) * pxMoiMm : 0;
      ctx.save();
      ctx.strokeStyle = 'rgba(120,113,108,0.8)';
      ctx.lineWidth = Math.max(1, pxMoiMm * 0.6);
      ctx.setLineDash([pxMoiMm * 6, pxMoiMm * 4]);
      if (chongX > 0) {
        ctx.beginPath();
        ctx.moveTo(sw - chongX, 0);
        ctx.lineTo(sw - chongX, sh);
        ctx.stroke();
      }
      if (chongY > 0) {
        ctx.beginPath();
        ctx.moveTo(0, sh - chongY);
        ctx.lineTo(sw, sh - chongY);
        ctx.stroke();
      }
      ctx.restore();
      // Nhãn hàng/cột ở góc trên trái (phần không bị dán chồng che).
      const coChu = Math.max(10, Math.round((3.2 / k.tiLe) * pxMoiMm));
      const nhan = nhanTo(t, k, i + 1);
      ctx.font = `600 ${coChu}px "Be Vietnam Pro", "Segoe UI", sans-serif`;
      const nw = ctx.measureText(nhan).width;
      const pad = coChu * 0.4;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillRect(pad, pad, nw + pad * 2, coChu + pad * 2);
      ctx.fillStyle = '#44403c';
      ctx.textBaseline = 'top';
      ctx.fillText(nhan, pad * 2, pad * 2);
      const blob = await new Promise<Blob | null>((r) => toCanvas.toBlob(r, 'image/jpeg', 0.92));
      if (!blob || blob.size === 0) throw new Error('Trình duyệt không tạo được ảnh cho tờ PDF.');
      trang.push({
        jpeg: new Uint8Array(await blob.arrayBuffer()),
        pxW: sw,
        pxH: sh,
        trangW: k.toW,
        trangH: k.toH,
        x: LE_MAY_IN_MM,
        y: LE_MAY_IN_MM,
        w: t.w * k.tiLe,
        h: t.h * k.tiLe,
      });
      onTienDo?.(i + 1, k.to.length);
    }
  } finally {
    toCanvas.width = 0;
    toCanvas.height = 0;
  }
  // Bộ đệm mới tạo trong ghiPdf, đúng bằng số byte của file.
  return new Blob([ghiPdf(trang).buffer as ArrayBuffer], { type: 'application/pdf' });
}
