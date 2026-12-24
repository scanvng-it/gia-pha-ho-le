// Lệnh 046: Phả ký theo đời (sách A4). Chạy trên dữ liệu mẫu họ Mẫu.
import { readFileSync } from 'node:fs';
import type { Member } from '../src/types/genealogy';
import { buildPhaKy, conThieuCua, dongNam, nhanVo, tenHoPhaKy } from '../src/features/in-moi/phaKy';

let failed = 0, passed = 0;
function check(name: string, cond: boolean) {
  if (cond) passed += 1; else { failed += 1; console.error(`KHÔNG ĐẠT: ${name}`); }
}

function docCsv(path: string): Member[] {
  const raw = readFileSync(path, 'utf8').replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i], next = raw[i + 1];
    if (q) {
      if (ch === '"' && next === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell.trim()); cell = ''; }
    else if (ch === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  const h = rows[0];
  return rows.slice(1).filter((r) => r.some((c) => c)).map((c) => {
    const o: Record<string, string> = {};
    h.forEach((k, i) => (o[k] = c[i] ?? ''));
    return {
      ...(o as unknown as Member),
      doi: Number(o.doi) || 0,
      thu_tu: Number(o.thu_tu) || 0,
      chua_xac_minh: o.chua_xac_minh === '1',
      hien_thi_in: o.hien_thi_in !== '0',
      biet_danh: o.biet_danh ?? '',
      noi_an_tang: o.noi_an_tang ?? '',
      link_ban_do: o.link_ban_do ?? '',
      id_me: o.id_me ?? '',
      xac_nhan: 'chua',
      xac_nhan_boi: '',
      xac_nhan_luc: null,
      version: 1,
    } as Member;
  });
}

const mau = docCsv('data/gia-pha-mau.csv');
const sach = buildPhaKy(mau);

// 1. Đủ đời, đánh số liền trong từng đời.
const doiCo = [...new Set(mau.map((m) => m.doi))].sort((a, b) => a - b);
check('đủ các đời của dữ liệu mẫu', sach.cacDoi.map((d) => d.doi).join(',') === doiCo.join(','));
check('đánh số 1..n trong mỗi đời', sach.cacDoi.every((d) => d.muc.every((m, i) => m.stt === i + 1)));
check('tổng người = số người dữ liệu mẫu', sach.tong === mau.length);
check('cộng số người các đời = tổng', sach.cacDoi.reduce((s, d) => s + d.soNguoi, 0) === sach.tong);
check('còn sống + đã mất = tổng', sach.conSong + sach.daMat === sach.tong);

// 2. Vợ nằm trong mục chồng, không có mục riêng.
const idMuc = new Set(sach.cacDoi.flatMap((d) => d.muc.map((m) => m.id)));
const voCoChong = mau.filter((m) => m.vai_tro === 'vo_dau' && mau.some((x) => x.id === m.id_chong));
check('vợ có chồng không có mục riêng', voCoChong.every((v) => !idMuc.has(v.id)));
check('vợ hiện trong mục chồng', voCoChong.every((v) =>
  sach.cacDoi.some((d) => d.muc.some((m) => m.id === v.id_chong && m.vo.some((w) => w.id === v.id)))));

// 3. Con cùng một bố đứng liền nhau trong đời sau (xếp theo cành).
let lienNhau = true;
for (const d of sach.cacDoi) {
  const thuTuBo = d.muc.map((m) => m.bo?.id ?? '');
  const daQua = new Set<string>();
  for (let i = 0; i < thuTuBo.length; i++) {
    const b = thuTuBo[i];
    if (!b) continue;
    if (daQua.has(b) && thuTuBo[i - 1] !== b) lienNhau = false;
    daQua.add(b);
  }
}
check('con cùng bố đứng liền nhau', lienNhau);
check('Cụ Tổ là mục 1 đời đầu', sach.cacDoi[0].muc[0].bo === null && sach.cacDoi[0].muc[0].stt === 1);
check('con có liên kết tới mục của con', sach.cacDoi.every((d) => d.muc.every((m) =>
  [...m.conTrai, ...m.conGai].every((c) => !c.coMuc || idMuc.has(c.id)))));

// 4. Chỉ năm, không ngày tháng dương; không in thông tin riêng tư.
const mau2 = mau.map((m) => (m.id === mau[2].id
  ? { ...m, so_dien_thoai: '0909123456', dia_chi: 'SO NHA 12 PHO TEST', nghe_nghiep: 'NGHE TEST', ngay_mat: '7/8/1877' }
  : m));
const json = JSON.stringify(buildPhaKy(mau2));
check('không in số điện thoại', !json.includes('0909123456'));
check('không in địa chỉ, nghề nghiệp', !json.includes('SO NHA 12 PHO TEST') && !json.includes('NGHE TEST'));
check('ngày mất chỉ còn năm', !json.includes('7/8/1877') && json.includes('"namMat":"1877"'));

// 5. Còn thiếu.
const thieu = { ...mau[2], nam_sinh: '', ngay_mat: '', ngay_gio_am: '', trang_thai: 'da_mat' } as Member;
check('đã mất thiếu đủ 3 mục', conThieuCua(thieu).join('|') === 'năm sinh|năm mất|ngày giỗ');
check('còn sống chỉ xét năm sinh', conThieuCua({ ...thieu, trang_thai: 'con_song' } as Member).join('|') === 'năm sinh');
check('đủ thông tin thì không thiếu', conThieuCua({ ...thieu, nam_sinh: '1950', ngay_mat: '2001', ngay_gio_am: '12/3' } as Member).length === 0);

// 6. Người bỏ tích hiển thị in không có trong sách.
const an = mau.find((m) => m.vai_tro === 'xuat_dinh' && m.doi === 9) ?? mau[mau.length - 1];
const sachAn = buildPhaKy(mau.map((m) => (m.id === an.id ? { ...m, hien_thi_in: false } : m)));
check('người ẩn không có mục', !sachAn.cacDoi.some((d) => d.muc.some((m) => m.id === an.id)));
check('tổng giảm 1 khi ẩn 1 người', sachAn.tong === mau.length - 1);

// 7. Nhãn, dòng năm, tên họ.
check('1 vợ = "Vợ"', nhanVo(1, 1) === 'Vợ');
check('nhiều vợ = Vợ cả / Vợ hai', nhanVo(1, 2) === 'Vợ cả' && nhanVo(2, 2) === 'Vợ hai' && nhanVo(11, 11) === 'Vợ thứ 11');
check('dòng năm', dongNam({ namSinh: '1937', namMat: '2005', daMat: true }) === '1937 – 2005'
  && dongNam({ namSinh: '1937', namMat: '', daMat: false }) === 'Sinh 1937'
  && dongNam({ namSinh: '1937', namMat: '', daMat: true }) === '1937 – ?'
  && dongNam({ namSinh: '', namMat: '', daMat: false }) === '');
check('tên họ từ cài đặt', tenHoPhaKy(mau, 'Nguyễn') === 'NGUYỄN');
check('không có cài đặt thì lấy họ Cụ Tổ', tenHoPhaKy(mau) === 'MẪU');

// 8. Vòng bố con không làm treo.
const vong = mau.map((m) => (m.id === mau[0].id ? { ...m, id_bo: mau[2].id } : m));
const sachVong = buildPhaKy(vong);
check('nối vòng vẫn dựng được sách', sachVong.tong === mau.length);

// 9. Mã nguồn dùng đúng chỗ.
const modal = readFileSync('src/components/print/PrintModal.tsx', 'utf8');
const kieuMoi = readFileSync('src/features/in-moi/CacKieuInMoi.tsx', 'utf8');
check('Hộp In ấn chỉ gắn module Kiểu in mới (lựa chọn thêm)', modal.includes('<CacKieuInMoi') && !modal.includes('PhaKyBook'));
check('Kiểu in mới có Phả ký', kieuMoi.includes('Phả ký theo đời (sách A4)') && kieuMoi.includes('Xem và in Phả ký') && kieuMoi.includes('<PhaKyBook'));
const css = readFileSync('src/features/in-moi/PhaKyBook.css', 'utf8');
check('in chỉ phần sách', css.includes('body.pha-ky-mo > *:not(.pha-ky)'));
check('khổ A4, mỗi đời trang mới', css.includes('size: A4 portrait') && css.includes('.pha-ky-doi { break-before: page; }'));
const book = readFileSync('src/features/in-moi/PhaKyBook.tsx', 'utf8');
check('nút In gọi window.print', book.includes('window.print()'));
check('PhaKyBook nạp file kiểu riêng', book.includes("import './PhaKyBook.css';"));

console.log(`test-pha-ky-046: ${passed} đạt, ${failed} không đạt`);
if (failed) process.exit(1);
