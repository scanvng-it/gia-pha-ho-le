// Thứ tự vợ + hiển thị trong file in (anh Hán 16/12/2026).
import { applyWifeOrderShift, normalizeSiblingThuTu, siblingComparator } from '../src/utils/genealogyRules';
import { membersForPrint, membersForTree } from '../src/utils/printVisibility';
import { decodeWifeOrder, encodeWifeOrder, moveWifeInOrder, wifeOrderRows } from '../src/utils/wifeOrder';
import { buildPosterTree } from '../src/utils/posterLayout';
import { parseCSVToMembers, serializeMembersCsv } from '../src/utils/csv';
import type { Member } from '../src/types/genealogy';

const base = {
  doi: 5, id_bo: '', id_chong: '', thu_tu: 1, trang_thai: 'con_song', nam_sinh: '',
  ngay_mat: '', ngay_gio_am: '', thong_tin_chong: '', nghe_nghiep: '', noi_cong_tac: '',
  hoc_vi: '', hoc_ham: '', giai_thuong: '', so_dien_thoai: '', dia_chi: '', ghi_chu: '',
  chua_xac_minh: false, id_me: '', biet_danh: '', noi_an_tang: '', link_ban_do: '',
  hien_thi_in: true, xac_nhan: 'chua', xac_nhan_boi: '', xac_nhan_luc: null, version: 1,
} as const;
const M = (id: string, ho_ten: string, vai_tro: Member['vai_tro'], thu_tu: number, extra: Partial<Member> = {}): Member => ({
  ...base, id, ho_ten, vai_tro, gioi_tinh: vai_tro === 'xuat_dinh' ? 'Nam' : 'Nu', thu_tu, ...extra,
} as Member);
let pass = 0, fail = 0;
const check = (name: string, got: unknown, want: unknown) => {
  if (String(got) === String(want)) { pass++; console.log(`ĐẠT ${name}: ${got}`); }
  else { fail++; console.log(`SAI ${name}: được ${got}, mong ${want}`); }
};
const wives = () => [
  M('CHONG', 'MẪU VĂN CHỒNG', 'xuat_dinh', 1, { id_bo: 'ONG' }),
  M('CHONG_V1', 'VỢ MỘT', 'vo_dau', 1, { id_chong: 'CHONG' }),
  M('CHONG_V2', 'VỢ HAI', 'vo_dau', 2, { id_chong: 'CHONG' }),
  M('CHONG_V3', 'VỢ BA', 'vo_dau', 3, { id_chong: 'CHONG' }),
  M('CON', 'MẪU VĂN CON', 'xuat_dinh', 1, { doi: 6, id_bo: 'CHONG', id_me: 'CHONG_V3' }),
];
const wifeOrder = (rows: Member[]) => rows.filter((m) => m.id_chong === 'CHONG').sort((a, b) => a.thu_tu - b.thu_tu).map((m) => `${m.id}:${m.thu_tu}`).join(' ');

// Đưa vợ ba lên thứ 1: hai vợ còn lại dịch xuống, ID/id_me con giữ nguyên.
{
  const prev = wives();
  const r = applyWifeOrderShift(prev, [{ ...prev[3], thu_tu: 1 }]);
  check('vợ ba lên thứ 1', wifeOrder(r.members), 'CHONG_V3:1 CHONG_V1:2 CHONG_V2:3');
  check('id_me con giữ nguyên', r.members.find((m) => m.id === 'CON')?.id_me, 'CHONG_V3');
  check('ghi đủ vợ bị dịch', r.changedRows.map((m) => m.id).sort().join(','), 'CHONG_V1,CHONG_V2,CHONG_V3');
}
// Đưa vợ một xuống thứ 3.
{
  const prev = wives();
  const r = applyWifeOrderShift(prev, [{ ...prev[1], thu_tu: 3 }]);
  check('vợ một xuống thứ 3', wifeOrder(r.members), 'CHONG_V2:1 CHONG_V3:2 CHONG_V1:3');
}

// Ca anh Hán 21:00 16/12: nhà 2 vợ, vợ 2 lên vợ cả thì vợ cả cũ xuống thứ 2.
{
  const prev = [
    M('KHAI', 'NGUYỄN VĂN KHAI', 'xuat_dinh', 1, { doi: 4 }),
    M('KHAI_V1', 'TRƯƠNG THỊ CHỨC', 'vo_dau', 1, { doi: 4, id_chong: 'KHAI', ghi_chu: 'vợ của NGUYỄN VĂN KHAI', xac_nhan: 'da_xac_nhan' }),
    M('KHAI_V2', 'NGHIÊM THỊ TẮC', 'vo_dau', 2, { doi: 4, id_chong: 'KHAI', ghi_chu: 'vợ của NGUYỄN VĂN KHAI', xac_nhan: 'da_xac_nhan' }),
    M('CON_KHAI', 'CON KHAI', 'xuat_dinh', 1, { doi: 5, id_bo: 'KHAI', id_me: 'KHAI_V2' }),
  ];
  const draft = moveWifeInOrder(['KHAI_V1', 'KHAI_V2'], 'KHAI_V2', -1);
  check('vợ 2 bấm lên thành vợ cả', draft.join(','), 'KHAI_V2,KHAI_V1');
  check('đề xuất lưu toàn danh sách', decodeWifeOrder(encodeWifeOrder(draft)).join(','), 'KHAI_V2,KHAI_V1');
  const rows = wifeOrderRows(prev, 'KHAI', draft);
  const next = prev.map((m) => rows.find((r) => r.id === m.id) ?? m);
  check('Admin duyệt chuẩn hoá 1..2', next.filter((m) => m.id_chong === 'KHAI').sort((a, b) => a.thu_tu - b.thu_tu).map((m) => `${m.ho_ten}:${m.thu_tu}`).join('|'), 'NGHIÊM THỊ TẮC:1|TRƯƠNG THỊ CHỨC:2');
  check('không đổi id_me/ghi chú/xác nhận', `${next.find((m) => m.id === 'CON_KHAI')?.id_me}|${rows[0].ghi_chu}|${rows[0].xac_nhan}`, 'KHAI_V2|vợ của NGUYỄN VĂN KHAI|da_xac_nhan');
  check('bản in theo thứ tự mới', buildPosterTree(membersForPrint(next)).wivesOf.get('KHAI')?.map((m) => m.ho_ten).join('|'), 'NGHIÊM THỊ TẮC|TRƯƠNG THỊ CHỨC');
  check('vợ cả bấm xuống', moveWifeInOrder(draft, 'KHAI_V2', 1).join(','), 'KHAI_V1,KHAI_V2');
}

// Mặc định in; bỏ tích vợ: chồng/con vẫn in, vợ không in.
{
  const rows = wives().map((m) => m.id === 'CHONG_V2' ? { ...m, hien_thi_in: false } : m);
  const printed = membersForPrint(rows);
  check('vợ bỏ tích không in', printed.some((m) => m.id === 'CHONG_V2'), false);
  check('chồng/con vẫn in', printed.filter((m) => ['CHONG', 'CON'].includes(m.id)).length, 2);
  check('online vẫn còn vợ', rows.some((m) => m.id === 'CHONG_V2'), true);
}
// Con gái bị ẩn in: cháu nối theo mẹ vẫn in, nối lên ông còn in.
{
  const rows = [
    M('ONG', 'ÔNG', 'xuat_dinh', 1, { doi: 4 }),
    M('GAI', 'CON GÁI', 'con_gai', 1, { doi: 5, id_bo: 'ONG', hien_thi_in: false }),
    M('CHAU', 'CHÁU', 'xuat_dinh', 1, { doi: 6, id_bo: 'GAI', id_me: 'GAI' }),
  ];
  const printed = membersForPrint(rows);
  check('con gái ẩn in, cháu còn in', printed.map((m) => m.id).join(','), 'ONG,CHAU');
  check('cháu nối lên ông', printed.find((m) => m.id === 'CHAU')?.id_bo, 'ONG');
  check('cây in có cháu dưới ông', buildPosterTree(printed).childrenOf.get('ONG')?.map((m) => m.id).join(','), 'CHAU');
}
// Chồng ẩn in, vợ còn tích: vợ vẫn in thành ô riêng.
{
  const rows = wives().map((m) => m.id === 'CHONG' ? { ...m, hien_thi_in: false } : m);
  const printed = membersForPrint(rows);
  check('chồng ẩn, vợ vẫn in', printed.filter((m) => ['CHONG_V1','CHONG_V2','CHONG_V3'].includes(m.id)).length, 3);
}
// Anh Hán 24/12/2026: ẩn vợ cả, con của bà vẫn đứng đầu nhà theo tuổi/thứ tự,
// không bị đẩy xuống cuối như "chưa rõ mẹ" — cả cây online lẫn bản in.
{
  const rows = [
    M('BO', 'MẪU VĂN BỐ', 'xuat_dinh', 1, { doi: 5 }),
    M('BO_V1', 'VỢ CẢ ẨN', 'vo_dau', 1, { doi: 5, id_chong: 'BO', hien_thi_in: false }),
    M('BO_V2', 'VỢ HAI', 'vo_dau', 2, { doi: 5, id_chong: 'BO' }),
    M('CON1', 'CON MỘT', 'xuat_dinh', 1, { doi: 6, id_bo: 'BO', id_me: 'BO_V1', nam_sinh: '1984' }),
    M('CON2', 'CON HAI', 'con_gai', 2, { doi: 6, id_bo: 'BO', id_me: 'BO_V2', nam_sinh: '1988' }),
    M('CON3', 'CON BA', 'xuat_dinh', 3, { doi: 6, id_bo: 'BO', id_me: 'BO_V2', nam_sinh: '1990' }),
    M('CON4', 'CON BỐN', 'xuat_dinh', 4, { doi: 6, id_bo: 'BO', id_me: 'BO_V2', nam_sinh: '1992' }),
  ];
  const tree = membersForTree(rows);
  const printed = membersForPrint(rows);
  const kidsOf = (list: Member[]) =>
    list.filter((m) => m.id_bo === 'BO').sort(siblingComparator(list)).map((m) => m.id).join(',');
  check('vợ cả ẩn không hiện trên cây/in', tree.some((m) => m.id === 'BO_V1') || printed.some((m) => m.id === 'BO_V1'), false);
  check('con vợ cả ẩn giữ id_me + hạng mẹ', `${tree.find((m) => m.id === 'CON1')?.id_me}:${tree.find((m) => m.id === 'CON1')?.hang_me}`, 'BO_V1:1');
  check('cây online xếp con đúng thứ tự khi ẩn vợ cả', kidsOf(tree), 'CON1,CON2,CON3,CON4');
  check('bản in xếp con đúng thứ tự khi ẩn vợ cả', buildPosterTree(printed).childrenOf.get('BO')?.map((m) => m.id).join(','), 'CON1,CON2,CON3,CON4');
  check('dữ liệu gốc không bị sửa', rows.find((m) => m.id === 'CON1')?.hang_me, undefined);
}
// Anh Hán 24/12/2026 siết chặt: gán mẹ dở dang không được làm lôm côm
// hàng con. Ca nhà ông Ngọ: 11 con, chỉ con Thứ 8 (1970) được gán mẹ
// vợ hai, 10 người còn lại chưa gán — cả hàng phải theo tuổi, con Thứ 8
// đứng đúng chỗ giữa Thứ 7 (1966) và Thứ 9 (1974), không nhảy lên đầu.
{
  const rows = [
    M('NGO', 'MẪU VĂN NGỌ', 'xuat_dinh', 1, { doi: 5, nam_sinh: '1918' }),
    M('NGO_V1', 'VỢ CẢ', 'vo_dau', 1, { doi: 5, id_chong: 'NGO', nam_sinh: '1914' }),
    M('NGO_V2', 'VỢ HAI', 'vo_dau', 2, { doi: 5, id_chong: 'NGO', nam_sinh: '1932' }),
    M('N1', 'CON 1', 'xuat_dinh', 1, { doi: 6, id_bo: 'NGO', nam_sinh: '1943' }),
    M('N2', 'CON 2', 'xuat_dinh', 2, { doi: 6, id_bo: 'NGO', nam_sinh: '1947' }),
    M('N3', 'CON 3', 'con_gai', 3, { doi: 6, id_bo: 'NGO', nam_sinh: '1952' }),
    M('N4', 'CON 4', 'xuat_dinh', 4, { doi: 6, id_bo: 'NGO', nam_sinh: '1953' }),
    M('N5', 'CON 5', 'con_gai', 5, { doi: 6, id_bo: 'NGO', nam_sinh: '1959' }),
    M('N6', 'CON 6', 'con_gai', 6, { doi: 6, id_bo: 'NGO', nam_sinh: '1962' }),
    M('N7', 'CON 7', 'con_gai', 7, { doi: 6, id_bo: 'NGO', nam_sinh: '1966' }),
    M('N8', 'CON 8', 'xuat_dinh', 8, { doi: 6, id_bo: 'NGO', id_me: 'NGO_V2', nam_sinh: '1970' }),
    M('N9', 'CON 9', 'con_gai', 9, { doi: 6, id_bo: 'NGO', nam_sinh: '1974' }),
    M('N10', 'CON 10', 'con_gai', 10, { doi: 6, id_bo: 'NGO', nam_sinh: '1978' }),
    M('N11', 'CON 11', 'con_gai', 11, { doi: 6, id_bo: 'NGO' }),
  ];
  const want = 'N1,N2,N3,N4,N5,N6,N7,N8,N9,N10,N11';
  const tree = membersForTree(rows);
  check('nhà gán mẹ dở dang xếp theo tuổi (cây)', tree.filter((m) => m.id_bo === 'NGO').sort(siblingComparator(tree)).map((m) => m.id).join(','), want);
  check('nhà gán mẹ dở dang xếp theo tuổi (in)', buildPosterTree(membersForPrint(rows)).childrenOf.get('NGO')?.map((m) => m.id).join(','), want);
}
// Ca nhà ông Huệ trên -three: chị Thứ 2 (1988) chưa gán mẹ, thu_tu đang
// ghi 4 — vẫn đứng đúng tuổi giữa anh 1984 và em 1990/1992.
{
  const rows = [
    M('HUE', 'MẪU VĂN HUỆ', 'xuat_dinh', 5, { doi: 5, nam_sinh: '1961' }),
    M('HUE_V1', 'VỢ CẢ ẨN', 'vo_dau', 1, { doi: 5, id_chong: 'HUE', hien_thi_in: false }),
    M('HUE_V2', 'VỢ HAI', 'vo_dau', 2, { doi: 5, id_chong: 'HUE', nam_sinh: '1964' }),
    M('H1', 'CON 1984', 'xuat_dinh', 1, { doi: 6, id_bo: 'HUE', id_me: 'HUE_V1', nam_sinh: '1984' }),
    M('H2', 'CON 1988', 'con_gai', 4, { doi: 6, id_bo: 'HUE', nam_sinh: '1988' }),
    M('H3', 'CON 1990', 'xuat_dinh', 2, { doi: 6, id_bo: 'HUE', id_me: 'HUE_V2', nam_sinh: '1990' }),
    M('H4', 'CON 1992', 'xuat_dinh', 3, { doi: 6, id_bo: 'HUE', id_me: 'HUE_V2', nam_sinh: '1992' }),
  ];
  const tree = membersForTree(rows);
  check('chưa gán mẹ đứng đúng tuổi trong hàng', tree.filter((m) => m.id_bo === 'HUE').sort(siblingComparator(tree)).map((m) => m.id).join(','), 'H1,H2,H3,H4');
  check('chưa gán mẹ đứng đúng tuổi bản in', buildPosterTree(membersForPrint(rows)).childrenOf.get('HUE')?.map((m) => m.id).join(','), 'H1,H2,H3,H4');
}
// Quy tắc chung mọi nhà: gán đủ mẹ, trong cùng mẹ theo tuổi và nhãn Thứ
// khớp vị trí. Ca chị Hòa 1988 cùng mẹ vợ hai với em 1990/1992, dữ liệu
// ghi Thứ 4 — hiển thị phải là Thứ 2, đứng giữa anh 1984 và em 1990.
{
  const rows = [
    M('BO2', 'MẪU VĂN BỐ', 'xuat_dinh', 5, { doi: 5, nam_sinh: '1961' }),
    M('BO2_V1', 'VỢ CẢ ẨN', 'vo_dau', 1, { doi: 5, id_chong: 'BO2', hien_thi_in: false }),
    M('BO2_V2', 'VỢ HAI', 'vo_dau', 2, { doi: 5, id_chong: 'BO2', nam_sinh: '1964' }),
    M('C1', 'CON 1984', 'xuat_dinh', 1, { doi: 6, id_bo: 'BO2', id_me: 'BO2_V1', nam_sinh: '1984' }),
    M('C2', 'CON 1988', 'con_gai', 4, { doi: 6, id_bo: 'BO2', id_me: 'BO2_V2', nam_sinh: '1988' }),
    M('C3', 'CON 1990', 'xuat_dinh', 2, { doi: 6, id_bo: 'BO2', id_me: 'BO2_V2', nam_sinh: '1990' }),
    M('C4', 'CON 1992', 'xuat_dinh', 3, { doi: 6, id_bo: 'BO2', id_me: 'BO2_V2', nam_sinh: '1992' }),
  ];
  const tree = membersForTree(rows);
  const kids = tree.filter((m) => m.id_bo === 'BO2').sort(siblingComparator(tree));
  check('cùng mẹ xếp theo tuổi', kids.map((m) => m.id).join(','), 'C1,C2,C3,C4');
  check('nhãn Thứ khớp vị trí', kids.map((m) => `${m.id}:${m.thu_tu}`).join(','), 'C1:1,C2:2,C3:3,C4:4');
  check('bản in nhãn Thứ khớp vị trí', buildPosterTree(membersForPrint(rows)).childrenOf.get('BO2')?.map((m) => `${m.id}:${m.thu_tu}`).join(','), 'C1:1,C2:2,C3:3,C4:4');
  check('chuẩn hoá không sửa dữ liệu gốc', rows.find((m) => m.id === 'C2')?.thu_tu, 4);
  check('normalizeSiblingThuTu đánh lại Thứ', normalizeSiblingThuTu(rows).find((m) => m.id === 'C2')?.thu_tu, 2);
}
// Nhà đời đầu chỉ 1 người có năm sinh: giữ thứ tự giấy, không đẩy người
// có năm lên đầu hàng.
{
  const rows = [
    M('ONG', 'ÔNG', 'xuat_dinh', 1, { doi: 2 }),
    M('ONG_V1', 'VỢ ÔNG', 'vo_dau', 1, { doi: 2, id_chong: 'ONG' }),
    M('D1', 'CON THỨ 1', 'con_gai', 1, { doi: 3, id_bo: 'ONG', id_me: 'ONG_V1' }),
    M('D2', 'CON THỨ 2', 'xuat_dinh', 2, { doi: 3, id_bo: 'ONG', id_me: 'ONG_V1' }),
    M('D3', 'CON THỨ 3 CÓ NĂM', 'xuat_dinh', 3, { doi: 3, id_bo: 'ONG', id_me: 'ONG_V1', nam_sinh: '1868' }),
    M('D4', 'CON THỨ 4', 'con_gai', 4, { doi: 3, id_bo: 'ONG', id_me: 'ONG_V1' }),
  ];
  const tree = membersForTree(rows);
  const kids = tree.filter((m) => m.id_bo === 'ONG').sort(siblingComparator(tree));
  check('nhà đời đầu giữ thứ tự giấy', kids.map((m) => `${m.id}:${m.thu_tu}`).join(','), 'D1:1,D2:2,D3:3,D4:4');
}
// CSV cũ thiếu cột = mặc định in; CSV mới giữ 0.
{
  const oldCsv = 'id,ho_ten,vai_tro,gioi_tinh,doi,id_bo,id_chong,thu_tu,trang_thai,nam_sinh,ngay_mat,ngay_gio_am,thong_tin_chong,nghe_nghiep,noi_cong_tac,hoc_vi,hoc_ham,giai_thuong,so_dien_thoai,dia_chi,ghi_chu,chua_xac_minh\nA,AN,xuat_dinh,Nam,1,,,1,con_song,,,,,,,,,,,';
  check('CSV cũ mặc định in', parseCSVToMembers(oldCsv).members[0]?.hien_thi_in, true);
  const round = parseCSVToMembers(serializeMembersCsv([{ ...wives()[1], hien_thi_in: false }])).members[0];
  check('CSV giữ bỏ tích in', round?.hien_thi_in, false);
}
console.log(`\nThứ tự vợ + hiển thị in: ${pass} đạt, ${fail} sai.`);
if (fail) process.exit(1);
