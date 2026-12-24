// Lệnh 047: module Xem cây — link tới một người, Xem theo nhánh (một người ở
// trên cùng, thay Xem trực hệ), tô đường nối hai người, Tôi là ai.
// Kiểm cả quy tắc của anh: code thêm nằm ở module riêng, file tổng chỉ có vài dòng nối.
import { readFileSync } from 'node:fs';
import type { Member } from '../src/types/genealogy';
import { buildOrgTreeLayout, groupChildrenForMerge } from '../src/utils/treeLayout';
import { duongToLines, type DuongToLine } from '../src/utils/duongTo';
import { duongNoiChoCay, duongNoiHaiNguoi } from '../src/features/xem-cay/duongNoi';
import {
  CON_GAI_MOT_O_ONLINE,
  KHOA_TOI_LA_AI,
  conCua,
  docNguoiTuHash,
  docToiLaAi,
  dongTrucHe,
  hashChoNguoi,
  linkToiNguoi,
  luuToiLaAi,
  nguoiDungO,
  soConChau,
  voCua,
} from '../src/features/xem-cay/xemCay';
import { calculateVietnameseKinship } from '../src/utils/genealogyRules';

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
      doi: Number(o.doi) || 0, thu_tu: Number(o.thu_tu) || 0,
      chua_xac_minh: o.chua_xac_minh === '1', hien_thi_in: true,
      biet_danh: '', noi_an_tang: '', link_ban_do: '', id_me: o.id_me ?? '',
      xac_nhan: 'chua', xac_nhan_boi: '', xac_nhan_luc: null, version: 1,
    } as Member;
  });
}
const mau = docCsv('data/gia-pha-mau.csv');
const byId = new Map(mau.map((m) => [m.id, m]));

// 1. Link tới một người.
check('link đúng dạng #nguoi=', linkToiNguoi('https://app.vn', '/', 'D4_004') === 'https://app.vn/#nguoi=D4_004');
check('đọc lại mã từ link', docNguoiTuHash('#nguoi=D4_004') === 'D4_004');
check('mã có ký tự lạ vẫn đọc đúng', docNguoiTuHash(new URL(linkToiNguoi('https://a.vn', '/', 'A B/Đ&1')).hash) === 'A B/Đ&1');
check('không có # thì null', docNguoiTuHash('') === null && docNguoiTuHash('#khac=1') === null && docNguoiTuHash('#nguoi=') === null);
check('hash rỗng khi bỏ chọn', hashChoNguoi(null) === '' && hashChoNguoi('X1') === '#nguoi=X1');

// 2. Xem theo nhánh: dòng trực hệ, con xếp lớn → bé, vợ cùng ô, số con cháu.
const sau = mau.filter((m) => m.vai_tro === 'xuat_dinh' && m.doi >= 4 && mau.filter((c) => c.id_bo === m.id).length >= 2)[0];
const dong = dongTrucHe(mau, sau.id);
check('dòng trực hệ bắt đầu ở Cụ Tổ, kết thúc ở người đó', dong[0].doi === 1 && !dong[0].id_bo && dong[dong.length - 1].id === sau.id);
check('dòng trực hệ đi đúng theo bố', dong.every((m, i) => i === 0 || m.id_bo === dong[i - 1].id));
const anhEm = mau.filter((m) => m.id_bo === sau.id_bo && m.id !== sau.id);
check('dòng trực hệ không có anh chị em', anhEm.every((m) => !dong.some((d) => d.id === m.id)));
const con = conCua(mau, sau.id);
check('hàng con đủ người, không có vợ', con.length === mau.filter((m) => m.id_bo === sau.id && m.vai_tro !== 'vo_dau').length && con.every((c) => c.vai_tro !== 'vo_dau'));
check('hàng con xếp từ lớn đến bé (thứ tự)', con.every((c, i) => i === 0 || (con[i - 1].thu_tu || 0) <= (c.thu_tu || 0)));
const tron = [...mau].reverse();
check('đảo dữ liệu vẫn ra cùng thứ tự con', conCua(tron, sau.id).map((c) => c.id).join() === con.map((c) => c.id).join());
const coVo = mau.find((m) => m.vai_tro === 'xuat_dinh' && voCua(mau, m.id).length > 0)!;
check('vợ của nam lấy đúng (cùng ô)', voCua(mau, coVo.id).every((w) => w.id_chong === coVo.id && w.vai_tro === 'vo_dau'));
const voX = voCua(mau, coVo.id)[0];
check('bấm vào vợ thì người đứng ô là chồng', nguoiDungO(mau, voX.id)?.id === coVo.id);
check('dòng trực hệ của vợ lấy theo chồng', dongTrucHe(mau, voX.id).map((m) => m.id).join() === dongTrucHe(mau, coVo.id).map((m) => m.id).join());
const cuTo = mau.find((m) => m.doi === 1 && m.vai_tro === 'xuat_dinh')!;
check('số con cháu của Cụ Tổ = mọi người con cháu, không tính vợ', soConChau(mau, cuTo.id) === mau.filter((m) => m.vai_tro !== 'vo_dau').length - 1);
check('người chưa có con thì số con cháu 0', soConChau(mau, mau.find((m) => m.vai_tro === 'xuat_dinh' && conCua(mau, m.id).length === 0)!.id) === 0);
check('mã lạ thì rỗng', dongTrucHe(mau, 'KHONG_CO').length === 0 && nguoiDungO(mau, 'KHONG_CO') === null);
const vong = mau.map((m) => (m.id === dong[0].id ? { ...m, id_bo: sau.id } : m));
check('nối vòng không treo', dongTrucHe(vong, sau.id).length > 0);

// 3. Đường nối hai người trên cây (bố cục thật, mở hết nhánh).
const layout = buildOrgTreeLayout(mau, new Set(), null, false);
const connectorById = new Map<string, DuongToLine>(layout.connectors.map((l) => [l.id, l]));
const laCon = (m: Member) => m.vai_tro === 'xuat_dinh' && m.doi >= 3;
const capKhacBo = mau.filter((m) => laCon(m) && layout.cardById.has(m.id)).flatMap((x) => mau.filter((y) => laCon(y) && y.doi === x.doi && y.id_bo && x.id_bo && y.id_bo !== x.id_bo && layout.cardById.has(y.id)).map((y) => [x, y] as const));
const [a, b] = capKhacBo[0]; // anh em họ, khác bố
const noi = duongNoiHaiNguoi(layout.cardById, a.id, b.id);
check('có đường nối hai người khác nhánh', noi.ids.length >= 3 && noi.toChungId !== null);
check('đường nối bắt đầu ở tổ chung, kết thúc ở hai người',
  noi.chuoiA[0] === noi.toChungId && noi.chuoiB[0] === noi.toChungId
  && noi.chuoiA[noi.chuoiA.length - 1] === layout.cardById.get(a.id)!.member.id
  && noi.chuoiB[noi.chuoiB.length - 1] === layout.cardById.get(b.id)!.member.id);
const lines = [...duongToLines(noi.chuoiA, connectorById), ...duongToLines(noi.chuoiB, connectorById)];
check('có đoạn đường nối để tô', lines.length >= 2);
const boA = byId.get(a.id_bo)!;
const noiBo = duongNoiHaiNguoi(layout.cardById, boA.id, a.id);
check('bố – con: tổ chung là bố, 2 ô', noiBo.toChungId === boA.id && noiBo.ids.length === 2);
const voA = mau.find((m) => m.vai_tro === 'vo_dau' && m.id_chong === a.id);
if (voA) check('vợ lấy ô của chồng', duongNoiHaiNguoi(layout.cardById, voA.id, b.id).ids.join() === noi.ids.join());
check('thiếu người thì rỗng', duongNoiHaiNguoi(layout.cardById, a.id, null).ids.length === 0 && duongNoiHaiNguoi(layout.cardById, 'X', b.id).ids.length === 0);
check('xưng hô tính được cho cặp này', calculateVietnameseKinship(a, b, mau) !== null);
const choCay = duongNoiChoCay(layout.cardById, connectorById, { a: a.id, b: b.id });
check('cây nhận ô + đoạn nối để tô', choCay !== null && choCay.ids.size === noi.ids.length && choCay.lines.length === lines.length);
check('không có cặp thì cây không tô', duongNoiChoCay(layout.cardById, connectorById, null) === null);

// 4. Tôi là ai: lưu trên máy (giả lập bộ nhớ), không lỗi khi máy chặn.
const nho = new Map<string, string>();
const khoGia = { getItem: (k: string) => nho.get(k) ?? null, setItem: (k: string, v: string) => void nho.set(k, v), removeItem: (k: string) => void nho.delete(k) };
check('chưa chọn thì null', docToiLaAi(khoGia) === null);
luuToiLaAi('D4_004', khoGia);
check('lưu đúng khoá', nho.get(KHOA_TOI_LA_AI) === 'D4_004' && docToiLaAi(khoGia) === 'D4_004');
luuToiLaAi(null, khoGia);
check('bỏ chọn thì xoá', docToiLaAi(khoGia) === null && !nho.has(KHOA_TOI_LA_AI));
const khoHong = { getItem: () => { throw new Error('chặn'); }, setItem: () => { throw new Error('chặn'); }, removeItem: () => { throw new Error('chặn'); } };
let khongLoi = true;
try { luuToiLaAi('X', khoHong); check('máy chặn bộ nhớ thì coi như chưa chọn', docToiLaAi(khoHong) === null); } catch { khongLoi = false; }
check('máy chặn bộ nhớ không làm hỏng app', khongLoi);

// 4b. Con gái liên tiếp gộp HẾT vào 1 ô (lời anh 24/12), cả cây lẫn Xem theo nhánh.
const boMau = sau;
const conThem: Member[] = [1, 2, 3, 4, 5].map((k) => ({
  ...mau.find((m) => m.id_bo === boMau.id)!,
  id: `TEST_G${k}`, ho_ten: `CON GÁI THỬ ${k}`, vai_tro: 'con_gai', gioi_tinh: 'Nu', thu_tu: 50 + k,
} as Member));
const conTrai = { ...conThem[0], id: 'TEST_T6', ho_ten: 'CON TRAI THỬ 6', vai_tro: 'xuat_dinh', gioi_tinh: 'Nam', thu_tu: 56 } as Member;
const conGai7 = { ...conThem[0], id: 'TEST_G7', ho_ten: 'CON GÁI THỬ 7', thu_tu: 57 } as Member;
const mauGai = [...mau, ...conThem, conTrai, conGai7];
const nhom = groupChildrenForMerge(conCua(mauGai, boMau.id), (id) => conCua(mauGai, id).length > 0, CON_GAI_MOT_O_ONLINE);
const nhomIn = groupChildrenForMerge(conCua(mauGai, boMau.id), (id) => conCua(mauGai, id).length > 0);
const nhom5 = nhom.find((g) => g.some((m) => m.id === 'TEST_G1'))!;
check('5 con gái liên tiếp gộp hết 1 nhóm (trước đây tối đa 3)', nhom5.length >= 5 && conThem.every((g) => nhom5.some((m) => m.id === g.id)) && nhom5.every((m) => m.vai_tro === 'con_gai'));
check('mặc định (bản in) vẫn tối đa 3 một ô, không đổi', nhomIn.every((g) => g.length <= 3) && nhomIn.some((g) => g.some((m) => m.id === conThem[0].id)));
check('con trai chen giữa thì tách nhóm', nhom.some((g) => g.length === 1 && g[0].id === 'TEST_T6') && nhom.some((g) => g.length === 1 && g[0].id === 'TEST_G7'));
const conGaiCoCon = mau.find((m) => m.vai_tro === 'con_gai' && conCua(mau, m.id).length > 0);
if (conGaiCoCon) check('con gái có con nối theo vẫn ô riêng', groupChildrenForMerge([conGaiCoCon, ...conThem], (id) => conCua(mau, id).length > 0, CON_GAI_MOT_O_ONLINE)[0].length === 1);
const layoutGai = buildOrgTreeLayout(mauGai, new Set(), null, false, undefined, undefined, null, CON_GAI_MOT_O_ONLINE);
const layoutIn = buildOrgTreeLayout(mauGai, new Set(), null, false);
const oGai = layoutGai.cardById.get('TEST_G1')!;
check('trên cây: 1 ô chứa đủ 5 con gái', conThem.every((g) => layoutGai.cardById.get(g.id) === oGai) && 1 + (oGai.mergedDaughters ?? []).length === nhom5.length);
check('bố cục bản in (mặc định) vẫn tối đa 3 người một ô', layoutIn.cards.every((c) => (c.mergedDaughters ?? []).length <= 2) && layoutIn.cardById.get('TEST_G5') !== layoutIn.cardById.get('TEST_G1'));
const oGai1 = buildOrgTreeLayout(mau, new Set(), null, false);
check('ô gộp cao theo số người', oGai.height > (oGai1.cards.find((c) => (c.mergedDaughters ?? []).length === 0 && c.member.vai_tro === 'con_gai')?.height ?? Infinity));
const xemSrc = readFileSync('src/features/xem-cay/XemTheoNguoi.tsx', 'utf8');
check('Xem theo nhánh dùng cùng luật gộp với cây', xemSrc.includes('groupChildrenForMerge(con, coCon, CON_GAI_MOT_O_ONLINE)') && xemSrc.includes('groupChildrenForMerge(chau.slice(0, SO_CHAU_HIEN), coCon, CON_GAI_MOT_O_ONLINE)') && xemSrc.includes('onClick={() => chon(d.id)}'));

// 5. Quy tắc module: code thêm nằm ở src/features/xem-cay, file tổng chỉ có điểm nối.
const docF = (f: string) => readFileSync(f, 'utf8');
const app = docF('src/App.tsx');
const drawer = docF('src/components/common/MemberDetailDrawer.tsx');
const canvas = docF('src/components/tree/OrgChartCanvas.tsx');
const kin = docF('src/components/modals/KinshipModal.tsx');
check('App nối module một lần', (app.match(/useXemCay\(/g) ?? []).length === 1 && app.includes('{xemCay.hienThiThem}'));
check('App cắm vào cây, bảng thông tin, hộp xưng hô', ['pathPair={xemCay.pathPair}', 'phanThem={xemCay.phanThemChiTiet}', 'phanThem={xemCay.phanThemXungHo}'].every((x) => app.includes(x)));
check('Bảng thông tin chỉ có chỗ gắn', drawer.includes('phanThem?.(member).giua') && drawer.includes('phanThem?.(member).nut') && !drawer.includes('Đây là tôi'));
check('Hộp xưng hô chỉ có chỗ gắn', kin.includes('phanThem?.(memberA, memberB)') && !kin.includes('Xem đường nối'));
check('Cây gọi module đường nối', canvas.includes('duongNoiChoCay(layout.cardById, connectorById, pathPair)') && canvas.includes('useMoNhanhChoDuongNoi(pathPair'));
check('Cây online gộp hết con gái, bản in không truyền tham số (giữ 3)', canvas.includes('CON_GAI_MOT_O_ONLINE,') && !readFileSync('src/utils/printExport.ts', 'utf8').includes('CON_GAI_MOT_O_ONLINE'));
check('Cây làm mờ ô ngoài đường nối', canvas.includes('duongTo.noi && !duongTo.ids.has(card.member.id)'));
const xem = docF('src/features/xem-cay/XemTheoNguoi.tsx');
check('Xem theo nhánh: có độ sâu 2/3/4 đời, mặc định 4', xem.includes('([2, 3, 4] as const)') && xem.includes('DO_SAU_TOI_DA = 4') && xem.includes('useState<2 | 3 | 4>(DO_SAU_TOI_DA)'));
check('Xem theo nhánh: bấm ai người đó lên trên cùng, có quay lại, về cây đầy đủ', ['onClick={() => chon(c.id)}', 'onClick={() => chon(g.id)}', 'onClick={() => chon(t.id)}', 'Quay lại người vừa xem', 'Về cây đầy đủ'].every((x) => xem.includes(x)));
check('Xem theo nhánh: lăn lên / vuốt / phím lên thì đẩy bố lên', xem.includes('onWheel={onWheel}') && xem.includes('onTouchEnd={onTouchEnd}') && xem.includes("e.key === 'ArrowUp'"));
check('Xem theo nhánh: nam có vợ cùng ô', xem.includes("top.gioi_tinh !== 'Nu' ? voCua(members, top.id)"));
const hook = docF('src/features/xem-cay/useXemCay.tsx');
check('Link mở thẳng Xem theo nhánh', hook.includes('docNguoiTuHash(window.location.hash)') && hook.includes("addEventListener('hashchange'") && hook.includes('moTheoNhanh(id)'));
check('Tôi là ai chỉ lưu trên máy (không gọi máy chủ)', !/supabase/i.test(hook) && !/supabase/i.test(docF('src/features/xem-cay/PhanThemXemCay.tsx')));
const giaoDien = docF('src/features/xem-cay/PhanThemXemCay.tsx');
check('Có Đây là tôi, Đổi tôi là ai, xưng hô hai chiều', ['Đây là tôi', 'Đổi tôi là ai', 'Bạn gọi người này là', 'Người này gọi bạn là', 'Xem đường nối với tôi', 'Xem theo nhánh', 'Sao chép link', 'Xem đường nối trên cây'].every((x) => giaoDien.includes(x)));

console.log(`test-xem-cay-047: ${passed} đạt, ${failed} không đạt`);
if (failed) process.exit(1);
