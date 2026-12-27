// Lệnh 032: các tùy chọn riêng cho bản họ Nguyễn Ô Cách khi port từ -three.
// - Khung in có sẵn chữ: chỉ bổ sung tên họ trong lòng cuộn thư, không vẽ đè tiêu đề/câu đối.
// - Huy hiệu giao diện chính dùng logo nhà thờ họ; nút ghim mở Google Maps.
// - Bảng "Tiến độ xác nhận" có nút cho Admin.
// Mặc định (không đặt biến) app chạy y như trước 032.
import { readFileSync } from 'node:fs';
import { drawPosterTitle } from '../src/utils/posterDraw';
import { genLabelCx, KHUNG_IN_CO_SAN_CHU, POSTER_KHUNG_GEMINI_CAM } from '../src/utils/posterLayout';
import type { Member } from '../src/types/genealogy';

let failed = 0;
let passed = 0;
function check(name: string, cond: boolean, extra = '') {
  if (cond) passed += 1;
  else {
    failed += 1;
    console.error(`KHÔNG ĐẠT: ${name} ${extra}`);
  }
}

function fakeCtx() {
  const texts: string[] = [];
  const ctx = {
    font: '', textAlign: '', textBaseline: '', fillStyle: '', shadowColor: '', shadowBlur: 0,
    save: () => {}, restore: () => {},
    measureText: (t: string) => ({ width: t.length * 5 }),
    fillText: (t: string) => { texts.push(t); },
  };
  return { ctx, texts };
}
const members = [{ id: 'D1', ho_ten: 'Nguyễn Văn A', doi: 1 } as unknown as Member];

const a = fakeCtx();
drawPosterTitle(a.ctx, members, { ten_ho: 'Nguyễn', khungCoSanChu: KHUNG_IN_CO_SAN_CHU });
check('khung có sẵn chữ: mặc định không vẽ đè tiêu đề', KHUNG_IN_CO_SAN_CHU
  ? !a.texts.includes('GIA PHẢ DÒNG TỘC')
  : a.texts.includes('GIA PHẢ DÒNG TỘC'));
check('tên họ Admin nhập được dùng trên cuộn thư', a.texts.includes('HỌ NGUYỄN'));

const a2 = fakeCtx();
drawPosterTitle(a2.ctx, members, { khungCoSanChu: KHUNG_IN_CO_SAN_CHU });
check('để trống tên họ thì lấy họ từ Cụ Tổ', a2.texts.includes('HỌ NGUYỄN'));
check('câu đối chỉ vẽ khi dùng khung nền trống chữ', KHUNG_IN_CO_SAN_CHU
  ? a.texts.length === 1
  : a.texts.length > 10, `số chữ ${a.texts.length}`);

const le = fakeCtx();
drawPosterTitle(le.ctx, members, { ten_ho: 'Họ Lê', khungCoSanChu: true });
check('tên họ đã có tiền tố Họ không bị lặp chữ', le.texts.length === 1 && le.texts[0] === 'HỌ LÊ', `nội dung ${le.texts.join('|')}`);

const b = fakeCtx();
drawPosterTitle(b.ctx, members, { ten_ho: 'Nguyễn', khungCoSanChu: true });
check('khung có sẵn chữ: chỉ bổ sung tên họ, không vẽ lại tiêu đề/câu đối', b.texts.length === 1 && b.texts[0] === 'HỌ NGUYỄN', `nội dung ${b.texts.join('|')}`);

// Khung Gemini: nhãn Đời ở tầm chữ câu đối in sẵn dời sang phải chữ (kiểm
// đầy đủ bằng VITE_KHUNG_IN_CO_SAN_CHU=1 node scripts/kiem-*.mjs).
check('biến khung có sẵn chữ đọc đúng boolean', typeof KHUNG_IN_CO_SAN_CHU === 'boolean');
check('nhãn Đời dời phải khi khung có sẵn chữ, ngoài vùng câu đối về x 120',
  KHUNG_IN_CO_SAN_CHU
    ? genLabelCx(280) === 138 && genLabelCx(900) === 120
    : genLabelCx(280) === 120 && genLabelCx(900) === 120);
check('vùng chữ in sẵn khung Gemini đủ 2 cột, đáy y 373',
  POSTER_KHUNG_GEMINI_CAM.length === 2 && POSTER_KHUNG_GEMINI_CAM.every((c) => c.y1 === 373 && c.x1 > c.x0));

const pe = readFileSync('src/utils/printExport.ts', 'utf8');
check('printExport đọc VITE_KHUNG_IN_CO_SAN_CHU', pe.includes('VITE_KHUNG_IN_CO_SAN_CHU'));
check('bản phả đồ truyền khungCoSanChu', /drawPoster\([^;]*khungCoSanChu/.test(pe));
const vr6 = readFileSync('src/features/in-moi/ban-in-vr6/xuatAnhVr6.ts', 'utf8');
const veVr6 = readFileSync('src/features/in-moi/ban-in-vr6/veVr6.ts', 'utf8');
check('bản in nhà thờ Vr6 truyền khungCoSanChu', vr6.includes('khungCoSanChu: KHUNG_IN_CO_SAN_CHU') && veVr6.includes('drawPosterTitle(ctx, members, text)'));

const app = readFileSync('src/App.tsx', 'utf8');
check('huy hiệu giao diện chính dùng logo nhà thờ họ', app.includes('/images/logo-nha-tho-ho-le.png'));
check('nút vị trí mở Google Maps nơi an nghỉ dòng tộc', app.includes('https://maps.app.goo.gl/gfdBZ8srh4DEGXsA8'));
// Lệnh 037: nút khiên trên thanh trên cùng đã bỏ; nút Tiến độ nằm trong hộp
// Xác nhận, cho cả Admin và Thành viên (Thành viên chỉ xem; kiểm ở test 037).
check('có lối mở Tiến độ xác nhận', app.includes('setConfirmationProgressOpen(true)'));
check('có hộp ConfirmationProgressModal', app.includes('<ConfirmationProgressModal'));
check('phần duyệt trong bảng Tiến độ chỉ dành cho Admin', app.includes("isAdmin={store.role === 'admin'}"));

const env = readFileSync('.env.example', 'utf8');
check('.env.example có VITE_CHU_HUY_HIEU', env.includes('VITE_CHU_HUY_HIEU='));
check('.env.example có VITE_KHUNG_IN_CO_SAN_CHU', env.includes('VITE_KHUNG_IN_CO_SAN_CHU='));

console.log(`test-port-ocach-032: ${passed} đạt, ${failed} không đạt`);
if (failed > 0) process.exit(1);
