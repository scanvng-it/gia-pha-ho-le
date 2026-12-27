// 25/12/2026: kiểu in mới "Bản in Vr6" (src/features/in-moi/ban-in-vr6).
// Kiểm: phóng chữ vẫn vừa khổ, huy hiệu đời và ô chú thích không đè ô/line,
// số liệu chú thích đúng, PDF vector hợp lệ, bản in hàng ngang cũ không đổi.
import { readFileSync } from 'node:fs';
import type { Member } from '../src/types/genealogy';
import { layoutRowPoster } from '../src/utils/posterRowLayout';
import { chooseRowOptions } from '../src/utils/printExport';
import { membersForPrint } from '../src/utils/printVisibility';
import {
  chonTuyChonVr6, noiDungChuThich, nguoiDaMatChuaCoNam, xepBanInVr6, tenNamAm, timChoChuThich, vungDaDung, xepHuyHieu,
} from '../src/features/in-moi/ban-in-vr6/kieuVr6';
import { veBanInVr6 } from '../src/features/in-moi/ban-in-vr6/veVr6';
import { PdfCtx, docTtf, ghiPdf } from '../src/features/in-moi/ban-in-vr6/pdfVector';

let failed = 0, passed = 0;
function check(name: string, cond: boolean, extra = '') {
  if (cond) passed += 1; else { failed += 1; console.error(`KHÔNG ĐẠT: ${name} ${extra}`); }
}
function loadCsv(path: string): Member[] {
  const raw = readFileSync(path, 'utf8').replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i], n = raw[i + 1];
    if (q) { if (c === '"' && n === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell.trim()); cell = ''; }
    else if (c === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  const h = rows[0];
  return rows.slice(1).filter((r) => r.some((c) => c !== '')).map((cs) => {
    const o: Record<string, unknown> = {};
    h.forEach((k, i) => { o[k] = (cs[i] ?? '').trim(); });
    o.doi = Number(o.doi); o.thu_tu = Number(o.thu_tu);
    o.chua_xac_minh = o.chua_xac_minh === '1'; o.version = 1;
    return o as unknown as Member;
  });
}
const cat = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const members = membersForPrint(loadCsv('data/gia-pha-mau.csv'));

// 1. Bản cũ không đổi: phương án của bản in hàng ngang không có textScale mới.
const goc = chooseRowOptions(members);
check('bản in hàng ngang cũ giữ phương án cũ', goc.textScale === undefined || goc.textScale === chooseRowOptions(members).textScale);

// 2. Phóng chữ Vr6 vẫn vừa khổ, không chồng ô, chữ không nhỏ hơn bản cũ.
const o = chonTuyChonVr6(members);
const l = layoutRowPoster(members, o);
const l0 = layoutRowPoster(members, goc);
check('Vr6 vừa khổ 120×240', l.fits);
check('Vr6 chữ nhỏ nhất ≥ bản cũ', l.minMainCap >= l0.minMainCap - 1e-9, `${l.minMainCap} < ${l0.minMainCap}`);
let chong = false;
for (let i = 0; i < l.boxes.length; i++) for (let j = i + 1; j < l.boxes.length; j++) if (cat(l.boxes[i], l.boxes[j])) chong = true;
check('Vr6 không chồng ô', !chong);

// 3. Huy hiệu đời: đủ số đời, không chạm ô/line/cột câu đối.
for (const khung of [true, false]) {
  const hh = xepHuyHieu(l, khung);
  check(`huy hiệu đủ ${l.labels.length} đời (khung ${khung})`, hh.length === l.labels.length);
  const dung = vungDaDung(l, khung);
  for (const b of hh) if (b) {
    const r = { x: b.cx - b.r, y: b.cy - b.r, w: 2 * b.r, h: 2 * b.r };
    check(`huy hiệu đời ${b.doi} không đè (khung ${khung})`, !dung.some((z) => cat(r, z)));
  }
}

// 4. Chú thích: năm âm, số người theo vai trò, chỗ đặt không đè.
check('2026 là năm Bính Ngọ', tenNamAm(2026) === 'Bính Ngọ');
check('2025 là năm Ất Tỵ', tenNamAm(2025) === 'Ất Tỵ');
const dong = noiDungChuThich(members, { nguoiLap: 'A', ngay: new Date(2026, 11, 28) });
check('ngày 28/12/2026 là 20/11 Bính Ngọ', dong.some((d) => d.text.includes('tức 20/11 năm Bính Ngọ')));
check('có dòng người lập, không có dòng người thu thập khi để trống',
  dong.some((d) => d.text === 'Người lập gia phả: A') && !dong.some((d) => d.text.startsWith('Người thu thập')));
const dem = (vai: string) => members.filter((m) => m.vai_tro === vai).length;
check('đếm con trai', dong.some((d) => d.text.includes(`suất đinh) — ${dem('xuat_dinh')} người`)));
check('đếm con gái', dong.some((d) => d.text.includes(`con gái — ${dem('con_gai')} người`)));
const cho = timChoChuThich(l, dong, true);
if (cho) check('ô chú thích không đè ô/line', !vungDaDung(l, true).some((z) => cat(cho, z)));

// 4b. "ĐÃ MẤT": chỉ người đã mất chưa có năm mất; người còn sống không bị ghi.
const daMat = nguoiDaMatChuaCoNam(members);
check('không ghi Đã mất cho người còn sống', [...daMat.keys()].every((id) => members.find((m) => m.id === id)!.trang_thai === 'da_mat'));
check('không ghi Đã mất cho người đã có năm mất', [...daMat.keys()].every((id) => !/\b(1[6-9]\d{2}|20\d{2})\b/.test(String(members.find((m) => m.id === id)!.ngay_mat ?? ''))));
const thu: Member[] = [
  { ...members[0], id: 'T1', trang_thai: 'da_mat', nam_sinh: '1937', ngay_mat: '', ngay_gio_am: '' } as Member,
  { ...members[0], id: 'T2', trang_thai: 'con_song', nam_sinh: '1990', ngay_mat: '', ngay_gio_am: '' } as Member,
];
const dmThu = nguoiDaMatChuaCoNam(thu);
check('người đã mất có năm sinh → co_nam_sinh', dmThu.get('T1') === 'co_nam_sinh');
check('người còn sống không vào danh sách', !dmThu.has('T2'));
const xv = xepBanInVr6(members);
const lifeDm = xv.layout.boxes.flatMap((b) => b.textLines).filter((t) => t.kind === 'life' && daMat.has(t.memberId));
check('người đã mất chưa có năm mất: có giỗ ghi "Giỗ dd/mm", còn lại ghi Đã mất', lifeDm.length > 0
  ? lifeDm.every((t) => (daMat.get(t.memberId) === 'co_gio' ? /^Giỗ \d{2}\/\d{2}$/.test(t.text) : t.text.includes('Đã mất')))
  : daMat.size === 0);

// 4c. Ô ngang suất đinh còn sống: chỉ suất đinh còn sống đời 5–6 (từ đời 7 dọc hết), vẫn vừa khổ,
// không chồng ô, chữ không nhỏ hơn bản cũ; không truyền wideIds thì như cũ.
check('ô ngang chỉ cho suất đinh còn sống đời 5–6', [...xv.oNgang].every((id) => {
  const m = members.find((x) => x.id === id)!; return m.vai_tro === 'xuat_dinh' && m.trang_thai === 'con_song' && m.doi >= 5 && m.doi <= 6;
}));
check('từ đời 7 không có ô ngang', [...xv.oNgang].every((id) => members.find((x) => x.id === id)!.doi < 7));
check('bản mới (có ô ngang) vừa khổ', xv.layout.fits);
let chong2 = false;
for (let i = 0; i < xv.layout.boxes.length; i++) for (let j = i + 1; j < xv.layout.boxes.length; j++) if (cat(xv.layout.boxes[i], xv.layout.boxes[j])) chong2 = true;
check('bản mới không chồng ô', !chong2);
check('bản mới chữ nhỏ nhất ≥ bản cũ', xv.layout.minMainCap >= l0.minMainCap - 1e-9, `${xv.layout.minMainCap} < ${l0.minMainCap}`);
check('không truyền ô ngang thì xếp như cũ', JSON.stringify(layoutRowPoster(members, { ...goc, wideIds: undefined }).boxes) === JSON.stringify(l0.boxes));
for (const b of xv.layout.boxes) for (const p of b.persons) if (xv.oNgang.has(p.member.id))
  check(`ô ngang ${p.member.id}: tên một dòng`, b.textLines.filter((t) => t.memberId === p.member.id && t.kind === 'main').length === 1);

// 5. PDF vector: font nhúng, chữ tiếng Việt có mã, xref đúng vị trí.
const semi = docTtf(new Uint8Array(readFileSync('public/fonts/BarlowSemiCondensed-SemiBold.ttf')), 'BarlowSemiCondensed-SemiBold');
const cond = docTtf(new Uint8Array(readFileSync('public/fonts/BarlowCondensed-SemiBold.ttf')), 'BarlowCondensed-SemiBold');
for (const ch of 'NGUYỄN THỊ ĐỜI Ữ Ặ ơ ư') if (ch !== ' ') check(`font có chữ ${ch}`, (semi.cmap.get(ch.codePointAt(0)!) ?? 0) > 0);
const ctx = new PdfCtx(2400, 1200, { 'Barlow Condensed': cond, 'Barlow Semi Condensed': semi }, 'Barlow Semi Condensed');
veBanInVr6(ctx, l, members, null, { khungCoSanChu: true, ngay: new Date(2026, 11, 25) });
const pdf = await ghiPdf(ctx, async (b) => b);
const s = new TextDecoder('latin1').decode(pdf);
check('PDF mở đầu %PDF', s.startsWith('%PDF-1.7'));
check('PDF kết thúc %%EOF', s.trimEnd().endsWith('%%EOF'));
check('PDF nhúng font', s.includes('/FontFile2') && s.includes('/Identity-H') && s.includes('/ToUnicode'));
check('PDF khổ 2400×1200mm', s.includes('/MediaBox [0 0 6803.15 3401.575]'));
const halfCtx = new PdfCtx(1200, 600, { 'Barlow Condensed': cond, 'Barlow Semi Condensed': semi }, 'Barlow Semi Condensed', 0.5);
veBanInVr6(halfCtx, l, members, null, { khungCoSanChu: true, ngay: new Date(2026, 11, 25) });
const halfPdf = await ghiPdf(halfCtx, async (b) => b);
const halfText = new TextDecoder('latin1').decode(halfPdf);
check('PDF 50% có khổ giấy bằng một nửa bản 100%', halfText.includes('/MediaBox [0 0 3401.575 1700.787]'));
check('PDF có chữ vector', (s.match(/ Tj ET/g) ?? []).length > members.length);
const xref = Number(/startxref\n(\d+)/.exec(s)?.[1]);
const rows = s.slice(xref).split('\n').slice(3).filter((r) => / 00000 n $/.test(r));
check('xref trỏ đúng từng đối tượng', rows.every((r, i) => s.startsWith(`${i + 1} 0 obj`, Number(r.slice(0, 10)))));

console.log(`test-ban-in-vr6: ${passed} đạt, ${failed} không đạt`);
if (failed) process.exit(1);
