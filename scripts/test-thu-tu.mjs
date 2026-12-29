// Kiểm thử quy tắc số thứ tự con do gia đình tự nhập.
import { applySiblingOrderShift, compareSiblings, normalizeSiblingThuTu, reassignThuTuByAge } from '../src/utils/genealogyRules.ts';

const base = {
  doi: 6, id_bo: 'CHA', id_chong: '', trang_thai: 'con_song', nam_sinh: '',
  ngay_mat: '', ngay_gio_am: '', thong_tin_chong: '', nghe_nghiep: '', noi_cong_tac: '',
  hoc_vi: '', hoc_ham: '', giai_thuong: '', so_dien_thoai: '', dia_chi: '', ghi_chu: '',
  chua_xac_minh: false, id_me: '', version: 1,
};
const M = (id, ho_ten, vai_tro, thu_tu, extra = {}) => ({
  ...base, id, ho_ten, vai_tro, gioi_tinh: vai_tro === 'xuat_dinh' ? 'Nam' : 'Nu', thu_tu, ...extra,
});
const family = () => [
  M('MUI', 'MẪU VĂN MÙI', 'xuat_dinh', 1, { nam_sinh: '1940' }),
  M('LAN', 'MẪU NGỌC LAN', 'con_gai', 2, { nam_sinh: '1960' }),
  M('HUE', 'MẪU THỊ HUỆ', 'con_gai', 3, { nam_sinh: '1950' }),
];
const order = (rows) => rows.filter((m) => m.id_bo === 'CHA')
  .sort((a, b) => a.thu_tu - b.thu_tu)
  .map((m) => `${m.id}:${m.thu_tu}`).join(' ');

let pass = 0, fail = 0;
const check = (name, got, want) => {
  if (got === want) { pass++; console.log(`ĐẠT ${name}: ${got}`); }
  else { fail++; console.log(`SAI ${name}: được ${got}, mong ${want}`); }
};

// Sửa con thứ 3 thành thứ 6: giữ đúng số nhập và không đổi anh chị em.
{
  const prev = family();
  const r = applySiblingOrderShift(prev, [{ ...prev[2], thu_tu: 6 }]);
  check('sửa 3 thành 6 giữ nguyên số', order(r.members), 'MUI:1 LAN:2 HUE:6');
  check('chỉ ghi người được sửa', r.changedRows.map((m) => m.id).join(','), 'HUE');
}
// Thêm người với số đã nhập, không dịch số người cũ.
{
  const r = applySiblingOrderShift(family(), [M('X', 'X', 'con_gai', 7)]);
  check('thêm con thứ 7 giữ số khuyết', order(r.members), 'MUI:1 LAN:2 HUE:3 X:7');
  check('chỉ ghi người mới', r.changedRows.map((m) => m.id).join(','), 'X');
}
// Xóa một người không tự đóng khoảng trống.
{
  const r = applySiblingOrderShift(family(), [], ['LAN']);
  check('xóa không đánh lại số', order(r.members), 'MUI:1 HUE:3');
  check('xóa không sửa anh chị em', r.changedRows.length, 0);
}
// Đổi bố không tự dịch số các con ở hai nhà.
{
  const prev = [...family(), M('K1', 'K1', 'xuat_dinh', 1, { id_bo: 'CHA2' })];
  const r = applySiblingOrderShift(prev, [{ ...prev[1], id_bo: 'CHA2', thu_tu: 8 }]);
  check('đổi bố giữ số nhà cũ', order(r.members), 'MUI:1 HUE:3');
  check('đổi bố giữ số người chuyển', String(r.members.find((m) => m.id === 'LAN').thu_tu), '8');
  check('đổi bố không đổi người khác', String(r.members.find((m) => m.id === 'K1').thu_tu), '1');
}
// Năm sinh không được tự thay số thứ tự đã nhập.
{
  const prev = family();
  const changedYear = prev.map((m) => ({ ...m, nam_sinh: m.id === 'HUE' ? '1930' : m.nam_sinh }));
  check('đổi năm sinh không đánh lại số', order(reassignThuTuByAge(changedYear)), 'MUI:1 LAN:2 HUE:3');
}
// Cây hiển thị theo số gia đình nhập, không theo năm sinh.
{
  const [m, l, h] = family();
  check('xếp cây theo số nhập', [h, l, m].sort(compareSiblings).map((x) => x.id).join(','), 'MUI,LAN,HUE');
}
// Chuẩn hóa hiển thị không được lấp các số khuyết.
{
  const rows = [family()[0], { ...family()[2], thu_tu: 6 }];
  check('không chuẩn hóa lấp số khuyết', order(normalizeSiblingThuTu(rows)), 'MUI:1 HUE:6');
}

console.log(`\nKết quả: Đúng ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
