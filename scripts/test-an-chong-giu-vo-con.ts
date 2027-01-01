import type { Member } from '../src/types/genealogy';
import { membersForTree } from '../src/utils/printVisibility';
import { isStandaloneDaughterInLaw } from '../src/utils/genealogyRules';

const base = {
  gioi_tinh: 'nam', trang_thai: 'da_mat', nam_sinh: '', ngay_mat: '',
  ngay_gio_am: '', thong_tin_chong: '', nghe_nghiep: '', noi_cong_tac: '',
  hoc_vi: '', hoc_ham: '', giai_thuong: '', so_dien_thoai: '', dia_chi: '',
  ghi_chu: '', chua_xac_minh: false, biet_danh: '', noi_an_tang: '',
  link_ban_do: '', xac_nhan: 'chua_xac_nhan', xac_nhan_boi: '',
  xac_nhan_luc: null, version: 1,
} as const;

const husband = {
  ...base, id: 'D2_001', ho_ten: 'MẪU VĂN AN KHANG', vai_tro: 'xuat_dinh',
  doi: 2, id_bo: 'D1_001', id_me: 'D1_001_V1', id_chong: '', thu_tu: 1,
  hien_thi_in: false,
} as unknown as Member;
const wife = {
  ...base, id: 'D2_001_V1', ho_ten: 'NGOÀI THỊ ĐÀO', vai_tro: 'vo_dau',
  gioi_tinh: 'nu', doi: 2, id_bo: '', id_me: '', id_chong: 'D2_001', thu_tu: 1,
  hien_thi_in: true,
} as unknown as Member;
const son = {
  ...base, id: 'D3_001', ho_ten: 'MẪU VĂN DŨNG', vai_tro: 'xuat_dinh',
  doi: 3, id_bo: 'D2_001', id_me: 'D2_001_V1', id_chong: '', thu_tu: 3,
  hien_thi_in: true,
} as unknown as Member;
const daughter = {
  ...base, id: 'D3_003', ho_ten: 'MẪU THỊ HOA', vai_tro: 'con_gai',
  gioi_tinh: 'nu', doi: 3, id_bo: 'D2_001', id_me: 'D2_001_V1', id_chong: '', thu_tu: 1,
  hien_thi_in: true,
} as unknown as Member;
const root = {
  ...base, id: 'D1_001', ho_ten: 'ĐỜI TRÊN', vai_tro: 'xuat_dinh',
  doi: 1, id_bo: '', id_me: '', id_chong: '', thu_tu: 1,
  hien_thi_in: true,
} as unknown as Member;

const visible = membersForTree([root, husband, wife, son, daughter]);
const byId = new Map(visible.map((m) => [m.id, m]));
const shownWife = byId.get('D2_001_V1');
const shownSon = byId.get('D3_001');
const shownDaughter = byId.get('D3_003');
let failed = 0;
function check(name: string, ok: boolean) {
  if (!ok) { failed += 1; console.error('KHÔNG ĐẠT:', name); }
}
check('chồng ẩn không xuất hiện trên cây', !byId.has('D2_001'));
check('vợ vẫn xuất hiện', Boolean(shownWife));
check('vợ được chuyển thành ô con dâu độc lập', Boolean(shownWife && isStandaloneDaughterInLaw(shownWife)));
check('ô vợ nối về cha của người chồng bị ẩn', shownWife?.id_bo === 'D1_001');
check('không còn liên kết chồng ẩn trên bản sao', shownWife?.id_chong === '');
check('con trai nối dưới mẹ đang hiện', shownSon?.id_bo === 'D2_001_V1');
check('con gái nối dưới mẹ đang hiện', shownDaughter?.id_bo === 'D2_001_V1');
check('quan hệ mẹ gốc vẫn giữ', shownSon?.id_me === 'D2_001_V1' && shownDaughter?.id_me === 'D2_001_V1');
if (failed) process.exit(1);
console.log('ĐẠT: 8 kiểm tra ẩn chồng – giữ vợ – giữ hai người con.');
