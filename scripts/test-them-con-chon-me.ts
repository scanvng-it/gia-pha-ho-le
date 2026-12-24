import { readFileSync } from 'node:fs';
import {
  CHUA_RO_ME,
  defaultMotherForNewChild,
  motherChoiceError,
  motherIdToSave,
  wivesOfFather,
} from '../src/utils/motherForNewChild.ts';

let pass = 0;
const ok = (c: unknown, m: string) => {
  if (!c) throw new Error(m);
  pass++;
};
const mk = (id: string, vai_tro: string, extra: Record<string, unknown> = {}) =>
  ({ id, ho_ten: id, vai_tro, doi: 5, thu_tu: 1, id_chong: '', ...extra }) as never;

const bo1Vo = mk('BO1', 'xuat_dinh');
const vo1 = mk('BO1_V1', 'vo_dau', { id_chong: 'BO1' });
const boNhieuVo = mk('BO2', 'xuat_dinh');
const voCa = mk('BO2_V1', 'vo_dau', { id_chong: 'BO2', thu_tu: 1 });
const voHai = mk('BO2_V2', 'vo_dau', { id_chong: 'BO2', thu_tu: 2 });
const boChuaVo = mk('BO3', 'xuat_dinh');
const meConGai = mk('ME1', 'con_gai');
const all = [bo1Vo, vo1, boNhieuVo, voHai, voCa, boChuaVo, meConGai] as never[];

// Bố 1 vợ: tự chọn sẵn.
ok(defaultMotherForNewChild(all, bo1Vo, 'xuat_dinh') === 'BO1_V1', '1 vo tu chon');
// Bố nhiều vợ: để trống bắt chọn; danh sách vợ đúng thứ tự vợ cả -> vợ hai.
ok(defaultMotherForNewChild(all, boNhieuVo, 'con_gai') === '', 'nhieu vo de trong');
ok(wivesOfFather(all, boNhieuVo).map((w) => w.id).join(',') === 'BO2_V1,BO2_V2', 'thu tu vo');
// Bố chưa có vợ: để trống, không tự bịa mẹ.
ok(defaultMotherForNewChild(all, boChuaVo, 'xuat_dinh') === '', 'chua vo de trong');
// Nối theo mẹ: mẹ là chính người con gái đời trước.
ok(defaultMotherForNewChild(all, meConGai, 'xuat_dinh') === 'ME1', 'noi theo me');
// Con dâu chưa rõ chồng: không ghi mẹ, không bắt chọn.
ok(defaultMotherForNewChild(all, boNhieuVo, 'vo_dau') === '', 'con dau khong me');
ok(motherChoiceError(all, boNhieuVo, 'vo_dau', '') === '', 'con dau khong bat chon');

// Chưa chọn mẹ thì chặn gửi; chọn đúng vợ của bố thì qua.
ok(motherChoiceError(all, boNhieuVo, 'xuat_dinh', '') !== '', 'chua chon chan gui');
ok(motherChoiceError(all, boNhieuVo, 'xuat_dinh', 'BO2_V2') === '', 'chon vo hai qua');
ok(motherChoiceError(all, boNhieuVo, 'xuat_dinh', 'BO1_V1') !== '', 'me khong phai vo cua bo chan');
// Chọn rõ Chưa rõ mẹ: qua, nhưng lưu trống để vào cảnh báo chưa gán mẹ.
ok(motherChoiceError(all, boChuaVo, 'xuat_dinh', CHUA_RO_ME) === '', 'chua ro qua');
ok(motherIdToSave(CHUA_RO_ME) === '' && motherIdToSave('BO2_V1') === 'BO2_V1', 'luu me dung');

// Form thật có ô chọn mẹ + gửi id_me kèm đề xuất thêm con; duyệt tạo người áp id_me.
const form = readFileSync('src/components/modals/ProposalModal.tsx', 'utf8');
ok(form.includes('Mẹ của con') && form.includes('wivesOfFather(allMembers, activeMember)'), 'form co o chon me');
ok(form.includes("if (col === 'id_me' && mode !== 'add_child') continue;"), 'gui id_me khi them con');
ok(form.includes('motherChoiceError('), 'form chan chua chon me');
const store = readFileSync('src/hooks/useGenealogyStore.ts', 'utf8');
ok(store.includes('draft[col] = req.changes[col].new;'), 'duyet tao nguoi ap id_me');

console.log(`test-them-con-chon-me: ${pass}/${pass} PASS`);
