// Kiểm thử sách Phả ký A4: quan hệ bố/mẹ và nhánh chỉ nối theo mẹ.
import { readFileSync } from 'node:fs';
import type { Member } from '../src/types/genealogy';
import { buildPhaKy } from '../src/utils/phaKy';

function loadCsv(path: string): Member[] {
  const raw = readFileSync(path, 'utf8').replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i], next = raw[i + 1];
    if (quoted) {
      if (c === '"' && next === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell.trim()); cell = ''; }
    else if (c === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  const headers = rows[0] ?? [];
  return rows.slice(1).filter((r) => r.some(Boolean)).map((r) => {
    const o: Record<string, unknown> = {};
    headers.forEach((h, i) => { o[h] = r[i] ?? ''; });
    o.doi = Number(o.doi); o.thu_tu = Number(o.thu_tu); o.version = 1;
    o.chua_xac_minh = o.chua_xac_minh === '1';
    return o as unknown as Member;
  });
}
let failed = 0;
function check(name: string, ok: boolean) {
  if (!ok) { failed++; console.error('KHÔNG ĐẠT:', name); }
}
const base = loadCsv('data/gia-pha-mau.csv');
check('đọc được dữ liệu mẫu gia phả', base.length > 0);
if (base.length) {
  const seed = base[0];
  const mother = { ...seed, id: 'PK_MOTHER', ho_ten: 'MẸ NHÁNH THỬ', vai_tro: 'con_gai', doi: 1, id_bo: '', id_me: '', id_chong: '' } as Member;
  const child = { ...seed, id: 'PK_CHILD', ho_ten: 'CON NHÁNH MẸ', vai_tro: 'xuat_dinh', doi: 2, id_bo: '', id_me: 'PK_MOTHER', id_chong: '' } as Member;
  const book = buildPhaKy([...base, mother, child], { tenHo: 'LÊ' });
  const motherEntry = book.cacDoi.flatMap((d) => d.muc).find((m) => m.id === 'PK_MOTHER');
  const childEntry = book.cacDoi.flatMap((d) => d.muc).find((m) => m.id === 'PK_CHILD');
  check('bìa lấy tên họ LÊ từ cài đặt', book.tenHo === 'LÊ');
  check('con nối theo mẹ vẫn xuất hiện trong nhánh mẹ', motherEntry?.conTrai.some((c) => c.id === 'PK_CHILD') === true);
  check('hồ sơ con ghi đúng mẹ', childEntry?.me?.id === 'PK_MOTHER');
}
if (failed) process.exit(1);
console.log('Phả ký A4: tất cả kiểm thử đạt.');
