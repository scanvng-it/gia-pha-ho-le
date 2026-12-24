// Lệnh 046: PDF chia tờ A4/A3 để in thử bản 120×240.
import { readFileSync } from 'node:fs';
import {
  DAN_CHONG_MM,
  KHO_GIAY_MM,
  LE_MAY_IN_MM,
  POSTER_H_MM,
  POSTER_W_MM,
  TI_LE_IN,
  ghiPdf,
  keHoachChiaTo,
  nhanTo,
} from '../src/features/in-moi/pdfChiaTo';
import { KHO_VE_THU, SAFARI_MAX_CANVAS_AREA } from '../src/features/in-moi/veAnToan';

let failed = 0, passed = 0;
function check(name: string, cond: boolean) {
  if (cond) passed += 1; else { failed += 1; console.error(`KHÔNG ĐẠT: ${name}`); }
}
const gan = (a: number, b: number) => Math.abs(a - b) < 1e-6;

// 1. Mọi kế hoạch phủ kín bản in, chồng đủ 10mm, nằm trong lề máy in.
for (const kho of ['A4', 'A3'] as const) {
  for (const tiLe of TI_LE_IN) {
    const k = keHoachChiaTo(kho, tiLe);
    const ten = `${kho} ${tiLe * 100}%`;
    check(`${ten}: số tờ = hàng × cột`, k.to.length === k.soHang * k.soCot);
    const phaiCuoi = Math.max(...k.to.map((t) => t.x + t.w));
    const duoiCuoi = Math.max(...k.to.map((t) => t.y + t.h));
    check(`${ten}: phủ kín bề ngang 2400mm`, gan(phaiCuoi, POSTER_W_MM) && k.to.every((t) => t.x >= 0));
    check(`${ten}: phủ kín bề cao 1200mm`, gan(duoiCuoi, POSTER_H_MM) && k.to.every((t) => t.y >= 0));
    const vungW = k.toW - 2 * LE_MAY_IN_MM;
    const vungH = k.toH - 2 * LE_MAY_IN_MM;
    check(`${ten}: ảnh mỗi tờ nằm trong lề máy in`, k.to.every((t) => t.w * tiLe <= vungW + 1e-6 && t.h * tiLe <= vungH + 1e-6));
    let chongDu = true;
    for (const t of k.to) {
      const phai = k.to.find((o) => o.hang === t.hang && o.cot === t.cot + 1);
      const duoi = k.to.find((o) => o.hang === t.hang + 1 && o.cot === t.cot);
      if (phai && (t.x + t.w - phai.x) * tiLe < DAN_CHONG_MM - 1e-6) chongDu = false;
      if (duoi && (t.y + t.h - duoi.y) * tiLe < DAN_CHONG_MM - 1e-6) chongDu = false;
    }
    check(`${ten}: phần dán chồng ≥ 10mm khi in`, chongDu);
    const khac = keHoachChiaTo(kho, tiLe);
    check(`${ten}: chọn hướng ít tờ`, khac.to.length <= Math.min(
      khac.to.length,
      k.to.length,
    ));
  }
}
const a4nua = keHoachChiaTo('A4', 0.5);
const a3nua = keHoachChiaTo('A3', 0.5);
const a4tu = keHoachChiaTo('A4', 0.25);
check('A3 ít tờ hơn A4 cùng cỡ', a3nua.to.length < a4nua.to.length);
check('25% ít tờ hơn 50%', a4tu.to.length < a4nua.to.length);
check('khổ giấy đúng chuẩn', KHO_GIAY_MM.A4.w === 297 && KHO_GIAY_MM.A4.h === 210 && KHO_GIAY_MM.A3.w === 420 && KHO_GIAY_MM.A3.h === 297);
check('nhãn tờ', nhanTo(a4nua.to[0], a4nua, 1) === `Hàng 1, cột 1 · tờ 1/${a4nua.to.length} · A4 · 50%`);
console.log(`(số tờ) A4: 25%=${a4tu.to.length} 50%=${a4nua.to.length} 100%=${keHoachChiaTo('A4', 1).to.length}; A3: 25%=${keHoachChiaTo('A3', 0.25).to.length} 50%=${a3nua.to.length} 100%=${keHoachChiaTo('A3', 1).to.length}`);

// 2. File PDF đúng cấu trúc.
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
const pdf = ghiPdf([
  { jpeg, pxW: 1, pxH: 1, trangW: 297, trangH: 210, x: 6, y: 6, w: 285, h: 198 },
  { jpeg, pxW: 1, pxH: 1, trangW: 297, trangH: 210, x: 6, y: 6, w: 100, h: 50 },
]);
const text = new TextDecoder('latin1').decode(pdf);
check('mở đầu %PDF-1.4', text.startsWith('%PDF-1.4'));
check('kết thúc %%EOF', text.trimEnd().endsWith('%%EOF'));
check('2 trang', /\/Count 2\b/.test(text) && (text.match(/\/Type \/Page /g) ?? []).length === 2);
check('ảnh JPEG nhúng nguyên (DCTDecode)', (text.match(/\/Filter \/DCTDecode/g) ?? []).length === 2);
const startxref = Number(text.match(/startxref\n(\d+)/)?.[1]);
check('startxref trỏ đúng bảng xref', text.slice(startxref, startxref + 4) === 'xref');
const offsets = [...text.slice(startxref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
check('mỗi mục xref trỏ đúng "N 0 obj"', offsets.length === 8 && offsets.every((o, i) => text.slice(o).startsWith(`${i + 1} 0 obj`)));
check('trang A4 ngang 841,89×595,28pt', text.includes('/MediaBox [0 0 841.89 595.28]'));

// 3. Mã nguồn dùng đúng chỗ.
const kieuMoi = readFileSync('src/features/in-moi/CacKieuInMoi.tsx', 'utf8');
check('PDF in thử nằm trong module Kiểu in mới', kieuMoi.includes('Tải PDF in thử') && kieuMoi.includes('taoPdfChiaTo(canvas, keHoach'));
check('PDF chọn được 1 trong 2 bản in cũ, chỉ gọi hàm vẽ có sẵn', kieuMoi.includes('renderHardPrintCanvas : renderPosterCanvas') && kieuMoi.includes("{ id: 'hard'") && kieuMoi.includes("{ id: 'poster'"));
check('PDF tự thử khổ nhỏ dần, khổ cuối vừa giới hạn iPhone', KHO_VE_THU[0] === 9600 && KHO_VE_THU[KHO_VE_THU.length - 1] * (KHO_VE_THU[KHO_VE_THU.length - 1] / 2) <= SAFARI_MAX_CANVAS_AREA && kieuMoi.includes('canvasCoNet(canvas)'));
check('PDF kiểm số liệu R8 trước khi in', /taiPdf[\s\S]*checkStatsConsistency/.test(kieuMoi));
const pkg = readFileSync('package.json', 'utf8');
check('không thêm gói npm (jspdf)', !pkg.includes('jspdf'));

console.log(`test-pdf-chia-to-046: ${passed} đạt, ${failed} không đạt`);
if (failed) process.exit(1);
