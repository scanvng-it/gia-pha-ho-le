// Test mục 3: quy tắc R1–R8 trên CSV chuẩn 12/12 + ca chặn R3/R5a.
// Chạy: node scripts/test-data-rules.mjs [đường dẫn CSV]
import fs from 'node:fs';
import path from 'node:path';
import { checkDataRules, newBlockingIssues, bypassNoteFor } from '../src/utils/dataRules.mjs';

const csvPath =
  process.argv[2] ??
  path.resolve(process.cwd(), 'data/gia-pha-mau.csv');

function parseCSV(text) {
  const clean = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], cell = '', inQuotes = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i], next = clean[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') { cell += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') { row.push(cell.trim()); cell = ''; }
    else if (ch === '\r' && next === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; i++; }
    else if (ch === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell.length > 0 || row.length > 0) { row.push(cell.trim()); rows.push(row); }
  return rows.filter((r) => r.some((c) => c !== ''));
}

const rows = parseCSV(fs.readFileSync(csvPath, 'utf8'));
const headers = rows[0];
const members = rows.slice(1).map((r) => {
  const o = {};
  headers.forEach((h, i) => (o[h] = (r[i] ?? '').trim()));
  o.doi = Number(o.doi);
  o.thu_tu = Number(o.thu_tu);
  o.chua_xac_minh = o.chua_xac_minh === '1';
  return o;
});

let failures = 0;
const assert = (cond, label) => {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${label}`);
  if (!cond) failures++;
};

const { issues, counts, stats } = checkDataRules(members, { nowYear: 2026 });
console.log('CSV:', csvPath);
console.log('Counts:', counts, 'Stats:', stats);
assert(members.length === 44, 'seed mẫu 44 người');
assert(counts.R1 === 0 && counts.R2 === 0 && counts.R3 === 0, 'R1/R2/R3 = 0');
assert(counts.R5a === 0 && counts.R7 === 0, 'R5a/R7 = 0');
assert(counts.R4 === 0, `R4 = 0 (thực tế ${counts.R4})`);
assert(counts.R5b === 0, `R5b = 0 (thực tế ${counts.R5b})`);
const r5bIds = issues.filter((i) => i.rule === 'R5b').map((i) => i.memberId).sort();
assert(r5bIds.length === 0, 'R5b không có người');
console.log('R6 issues:', issues.filter((i) => i.rule === 'R6').map((i) => `${i.memberId} ${i.message}`));
assert(stats.total === 44 && stats.alive === 10 && stats.dead === 34, 'R8 stats seed 44/10/34');

// Ca chặn: sửa đời một người con thành sai -> R3 mới phát sinh.
const child = members.find((m) => m.id === 'D6_059') ?? members.find((m) => m.doi === 6 && m.id_bo);
const wrongDoi = members.map((m) => (m.id === child.id ? { ...m, doi: m.doi + 1 } : m));
const r3 = newBlockingIssues(members, wrongDoi, { nowYear: 2026 });
assert(r3.some((i) => i.rule === 'R3' && i.memberId === child.id), `Sửa đời ${child.id} sai -> chặn R3`);

// Ca chặn: đời 3 còn sống -> R5a.
const gen3 = members.find((m) => m.doi === 3);
const aliveGen3 = members.map((m) =>
  m.id === gen3.id ? { ...m, trang_thai: 'con_song', ngay_mat: '' } : m,
);
const r5a = newBlockingIssues(members, aliveGen3, { nowYear: 2026 });
assert(r5a.some((i) => i.rule === 'R5a' && i.memberId === gen3.id), `Đời 3 ${gen3.id} còn sống -> chặn R5a`);

// Bỏ qua có lý do: tiền tố máy chủ nhận diện.
assert(
  bypassNoteFor(r3[0], 'phả giấy ghi vậy').startsWith('[Bỏ qua R3 '),
  'bypassNoteFor tiền tố [Bỏ qua R3 ...]',
);

// R4 danh sách cảnh báo chưa gán đủ bố mẹ (trừ Cụ Tổ, chốt 24/12/2026).
{
  const base = { doi: 2, thu_tu: 1, trang_thai: 'da_mat', nam_sinh: '1900', ngay_mat: '1950', id_bo: '', id_me: '', id_chong: '', ghi_chu: '' };
  const fam = [
    { ...base, id: 'TO', ho_ten: 'CỤ TỔ', vai_tro: 'xuat_dinh', doi: 1 },
    { ...base, id: 'TO_V1', ho_ten: 'VỢ CỤ TỔ', vai_tro: 'vo_dau', doi: 1, id_chong: 'TO' },
    { ...base, id: 'DU', ho_ten: 'ĐỦ BỐ MẸ', vai_tro: 'xuat_dinh', id_bo: 'TO', id_me: 'TO_V1' },
    { ...base, id: 'THIEU_ME', ho_ten: 'THIẾU MẸ', vai_tro: 'con_gai', id_bo: 'TO' },
    { ...base, id: 'THIEU_BO', ho_ten: 'THIẾU BỐ', vai_tro: 'xuat_dinh', id_me: 'TO_V1' },
    { ...base, id: 'THIEU_CA', ho_ten: 'THIẾU CẢ', vai_tro: 'con_gai', doi: 3 },
    { ...base, id: 'ME_GAI', ho_ten: 'MẸ CON GÁI', vai_tro: 'con_gai', id_bo: 'TO', id_me: 'TO_V1' },
    { ...base, id: 'NOI_ME', ho_ten: 'NỐI THEO MẸ', vai_tro: 'xuat_dinh', doi: 3, id_bo: 'ME_GAI', id_me: 'ME_GAI' },
    { ...base, id: 'VO', ho_ten: 'VỢ KHÔNG XÉT BỐ MẸ', vai_tro: 'vo_dau', id_chong: 'DU' },
  ];
  const r4 = checkDataRules(fam, { nowYear: 2026 }).issues.filter((i) => i.rule === 'R4');
  assert(
    r4.map((i) => i.memberId).sort().join(',') === 'THIEU_BO,THIEU_CA,THIEU_ME',
    `R4 chỉ báo thiếu bố/mẹ, trừ Cụ Tổ/vợ/nối theo mẹ (thực tế ${r4.map((i) => i.memberId).join(',')})`,
  );
  assert(r4.every((i) => i.level === 'warn'), 'R4 mức cảnh báo, không chặn lưu');
  const thieuMe = r4.find((i) => i.memberId === 'THIEU_ME');
  assert(Boolean(thieuMe?.suggestion?.includes('VỢ CỤ TỔ')), 'R4 thiếu mẹ kèm gợi ý vợ duy nhất của bố');
}

if (failures) {
  console.error(`❌ ${failures} test FAIL`);
  process.exit(1);
}
console.log('✅ Tất cả test quy tắc R1–R8 PASS');
