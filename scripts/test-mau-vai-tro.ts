// Màu vai trò khớp phả đồ bên ngoài: suất đinh đỏ, vợ/con dâu đen, con gái xanh.
// Một nguồn roleColors dùng chung cho thẻ phả đồ, khung chi tiết, xem theo nhánh.
import { readFileSync } from 'node:fs';
import { roleColors } from '../src/utils/roleColors';

let dat = 0;
let hong = 0;
const kiem = (ten: string, ok: boolean) => {
  if (ok) dat += 1;
  else {
    hong += 1;
    console.error(`KHONG DAT: ${ten}`);
  }
};

const dinh = roleColors('xuat_dinh');
const dau = roleColors('vo_dau');
const gai = roleColors('con_gai');

kiem('suất đinh đỏ', dinh.headerHex === '#991b1b' && dinh.topBarClass.includes('bg-red-800') && dinh.linkTextClass === 'text-red-800' && dinh.chipClass.includes('border-red-700'));
kiem('vợ/con dâu đen', dau.headerHex === '#292524' && dau.topBarClass.includes('bg-stone-800') && dau.linkTextClass === 'text-stone-900' && dau.chipClass.includes('border-stone-800'));
kiem('con gái xanh', gai.headerHex === '#0369a1' && gai.topBarClass.includes('bg-sky-700') && gai.linkTextClass === 'text-sky-800' && gai.chipClass.includes('border-sky-700'));
kiem('ba màu khác nhau', new Set([dinh.headerHex, dau.headerHex, gai.headerHex]).size === 3);

for (const file of [
  'src/components/tree/OrgChartCanvas.tsx',
  'src/components/common/MemberDetailDrawer.tsx',
  'src/features/xem-cay/XemTheoNguoi.tsx',
]) {
  const src = readFileSync(file, 'utf8');
  kiem(`${file} dùng roleColors`, src.includes("from '../utils/roleColors'") || src.includes("from '../../utils/roleColors'"));
}
const drawer = readFileSync('src/components/common/MemberDetailDrawer.tsx', 'utf8');
kiem('chi tiết: mẹ/vợ không còn tô đỏ cứng', !drawer.includes('text-red-800 hover:underline'));
const xem = readFileSync('src/features/xem-cay/XemTheoNguoi.tsx', 'utf8');
kiem('xem theo nhánh: con gái không còn hồng rose', !xem.includes('rose'));

console.log(`test-mau-vai-tro: ${dat} đạt, ${hong} không đạt`);
if (hong > 0) process.exit(1);
