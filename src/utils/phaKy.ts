// Lệnh 046 — Phả ký theo đời: cả gia phả thành sách A4, mỗi đời một trang.
//
// Quy tắc anh Hán (15/12/2026): "gia phả chỉ quan tâm năm sinh, năm mất và
// ngày giỗ thôi" — sách chỉ ghi năm (không ngày tháng dương), ngày giỗ âm,
// quan hệ bố mẹ / vợ / con. Không in nghề nghiệp, địa chỉ, số điện thoại.
// Người thiếu thông tin có dòng "Còn thiếu: …" để con cháu bổ sung.
// Ý tưởng học từ giapha-os (homielab, MIT); mã viết lại cho app này.
//
// File này chỉ tính toán (không React), test chạy thẳng bằng Node.

import type { Member } from '../types/genealogy';
import { chiNam, siblingComparator } from '../utils/genealogyRules';
import { membersForPrint } from './printVisibility';

export interface PhaKyNguoi {
  id: string;
  hoTen: string;
  bietDanh: string;
  /** "1937", "Khoảng 1950" hoặc '' (chỉ năm, theo chiNam). */
  namSinh: string;
  namMat: string;
  /** Ngày giỗ âm lịch như đã nhập ("12/3"), '' nếu chưa có. */
  gio: string;
  daMat: boolean;
  lietSy: boolean;
  /** Các mục còn thiếu, vd ["năm sinh", "ngày giỗ"]. */
  conThieu: string[];
}

export interface PhaKyLienKet {
  id: string;
  hoTen: string;
  /** Có mục riêng trong sách (bấm để nhảy tới). */
  coMuc: boolean;
}

export interface PhaKyVo extends PhaKyNguoi {
  /** "Vợ", hoặc "Vợ cả", "Vợ hai"… khi có nhiều vợ. */
  nhan: string;
}

export interface PhaKyMuc extends PhaKyNguoi {
  /** Số thứ tự trong đời, bắt đầu từ 1. */
  stt: number;
  doi: number;
  /** "Con trai", "Con gái", "Con dâu" (dâu chưa rõ chồng). */
  vaiTroNhan: string;
  bo: PhaKyLienKet | null;
  me: PhaKyLienKet | null;
  vo: PhaKyVo[];
  conTrai: PhaKyLienKet[];
  conGai: PhaKyLienKet[];
  /** Chưa nối được bố (không phải Cụ Tổ). */
  chuaNoiBo: boolean;
}

export interface PhaKyDoi {
  doi: number;
  muc: PhaKyMuc[];
  /** Số người trong đời, tính cả vợ ghi trong mục chồng. */
  soNguoi: number;
}

export interface PhaKy {
  tenHo: string;
  cacDoi: PhaKyDoi[];
  tong: number;
  conSong: number;
  daMat: number;
  soDoi: number;
}

const THU_VO = ['cả', 'hai', 'ba', 'tư', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười'];

/** Nhãn vợ theo thứ tự: 1 vợ → "Vợ"; nhiều vợ → "Vợ cả", "Vợ hai"… */
export function nhanVo(thuTu: number, tongSoVo: number): string {
  if (tongSoVo <= 1) return 'Vợ';
  return `Vợ ${THU_VO[thuTu - 1] ?? `thứ ${thuTu}`}`;
}

const coNam = (v: string) => /\d{4}/.test(v);

/** Các mục còn thiếu của một người (chỉ năm sinh, năm mất, ngày giỗ). */
export function conThieuCua(m: Member): string[] {
  const thieu: string[] = [];
  const daMat = m.trang_thai === 'da_mat';
  if (!coNam(chiNam(m.nam_sinh))) thieu.push('năm sinh');
  if (daMat && !coNam(chiNam(m.ngay_mat))) thieu.push('năm mất');
  if (daMat && !String(m.ngay_gio_am || '').trim()) thieu.push('ngày giỗ');
  return thieu;
}

const isMartyr = (m: Member) => String(m.ghi_chu || '').toUpperCase().includes('LIỆT SỸ');

function nguoi(m: Member): PhaKyNguoi {
  return {
    id: m.id,
    hoTen: String(m.ho_ten || '').trim(),
    bietDanh: String(m.biet_danh || '').trim(),
    namSinh: chiNam(m.nam_sinh),
    namMat: chiNam(m.ngay_mat),
    gio: String(m.ngay_gio_am || '').trim(),
    daMat: m.trang_thai === 'da_mat',
    lietSy: isMartyr(m),
    conThieu: conThieuCua(m),
  };
}

/** Người có mục riêng: con trai, con gái, và dâu chưa rõ chồng (nối theo nhà). */
function coMucRieng(m: Member, byId: Map<string, Member>): boolean {
  if (m.vai_tro !== 'vo_dau') return true;
  return !(m.id_chong && byId.has(m.id_chong));
}

/** Họ in trên bìa: tên họ trong cài đặt, không có thì lấy chữ đầu tên Cụ Tổ. */
export function tenHoPhaKy(members: Member[], tenHoCaiDat?: string): string {
  const t = String(tenHoCaiDat || '').trim();
  if (t) return t.toUpperCase();
  const goc = [...members]
    .filter((m) => m.vai_tro === 'xuat_dinh')
    .sort((a, b) => (a.doi || 99) - (b.doi || 99) || (a.thu_tu || 999) - (b.thu_tu || 999))[0];
  return goc ? String(goc.ho_ten || '').trim().split(/\s+/)[0].toUpperCase() : '';
}

/**
 * Dựng sách Phả ký từ toàn bộ danh sách. Chỉ lấy người hiện trên bản in
 * (membersForPrint: bỏ tích "hiển thị in" thì không có trong sách). Trong mỗi
 * đời, người xếp theo cành (duyệt cây từ Cụ Tổ, anh chị em theo thứ tự cây)
 * để con cùng một nhà đứng liền nhau; người chưa nối bố xếp cuối đời.
 */
export function buildPhaKy(allMembers: Member[], opts?: { tenHo?: string }): PhaKy {
  const members = membersForPrint(allMembers);
  const byId = new Map(members.map((m) => [m.id, m]));
  const bySibling = siblingComparator(members);

  const conCua = new Map<string, Member[]>();
  const voCua = new Map<string, Member[]>();
  for (const m of members) {
    if (m.vai_tro === 'vo_dau' && m.id_chong && byId.has(m.id_chong)) {
      const list = voCua.get(m.id_chong) ?? [];
      list.push(m);
      voCua.set(m.id_chong, list);
      continue;
    }
    // Ưu tiên nối con theo bố như trước; nếu hồ sơ chỉ có mã mẹ thì
    // vẫn đưa con vào đúng nhánh của mẹ (không làm mất nhánh ngoại).
    const parentId = m.id_bo && byId.has(m.id_bo)
      ? m.id_bo
      : m.id_me && byId.has(m.id_me)
        ? m.id_me
        : '';
    if (parentId) {
      const list = conCua.get(parentId) ?? [];
      if (!list.some((child) => child.id === m.id)) list.push(m);
      conCua.set(parentId, list);
    }
  }
  for (const list of conCua.values()) list.sort(bySibling);
  for (const list of voCua.values()) list.sort((a, b) => (a.thu_tu || 999) - (b.thu_tu || 999) || a.id.localeCompare(b.id));

  const coMuc = members.filter((m) => coMucRieng(m, byId));
  const goc = coMuc
    .filter((m) => !(m.id_bo && byId.has(m.id_bo)))
    .sort((a, b) => (a.doi || 99) - (b.doi || 99) || bySibling(a, b));

  // Duyệt cây theo chiều sâu để lấy thứ tự cành; chống vòng lặp bằng tập đã thăm.
  const thuTuCanh = new Map<string, number>();
  const daTham = new Set<string>();
  const duyet = (m: Member) => {
    if (daTham.has(m.id)) return;
    daTham.add(m.id);
    thuTuCanh.set(m.id, thuTuCanh.size);
    for (const c of conCua.get(m.id) ?? []) duyet(c);
  };
  for (const g of goc) duyet(g);
  // Người còn lại (nối vòng) xếp cuối theo thứ tự anh chị em.
  for (const m of [...coMuc].sort(bySibling)) if (!thuTuCanh.has(m.id)) thuTuCanh.set(m.id, thuTuCanh.size);

  const lienKet = (m: Member | undefined | null): PhaKyLienKet | null =>
    m ? { id: m.id, hoTen: String(m.ho_ten || '').trim(), coMuc: coMucRieng(m, byId) } : null;

  const theoDoi = new Map<number, Member[]>();
  for (const m of coMuc) {
    const d = Number(m.doi) || 0;
    const list = theoDoi.get(d) ?? [];
    list.push(m);
    theoDoi.set(d, list);
  }

  const cacDoi: PhaKyDoi[] = [...theoDoi.keys()]
    .sort((a, b) => (a || 9999) - (b || 9999))
    .map((doi) => {
      const ds = theoDoi.get(doi)!;
      const chuaNoi = (m: Member) => Boolean(m.id_bo) && !byId.has(m.id_bo);
      ds.sort((a, b) => {
        const na = chuaNoi(a) || (!a.id_bo && doi !== (goc[0]?.doi ?? doi)) ? 1 : 0;
        const nb = chuaNoi(b) || (!b.id_bo && doi !== (goc[0]?.doi ?? doi)) ? 1 : 0;
        return na - nb || thuTuCanh.get(a.id)! - thuTuCanh.get(b.id)!;
      });
      let soNguoi = 0;
      const muc = ds.map((m, i): PhaKyMuc => {
        const parent = m.id_bo ? byId.get(m.id_bo) : undefined;
        const bo = parent && parent.vai_tro === 'xuat_dinh' ? parent : undefined;
        const me =
          (m.id_me ? byId.get(m.id_me) : undefined) ??
          (parent && parent.vai_tro !== 'xuat_dinh' ? parent : undefined);
        const vo = voCua.get(m.id) ?? [];
        const con = conCua.get(m.id) ?? [];
        soNguoi += 1 + vo.length;
        return {
          ...nguoi(m),
          stt: i + 1,
          doi,
          vaiTroNhan: m.vai_tro === 'con_gai' ? 'Con gái' : m.vai_tro === 'vo_dau' ? 'Con dâu' : 'Con trai',
          bo: lienKet(bo),
          me: lienKet(me),
          vo: vo.map((w, k) => ({ ...nguoi(w), nhan: nhanVo(k + 1, vo.length) })),
          conTrai: con.filter((c) => c.vai_tro === 'xuat_dinh').map((c) => lienKet(c)!),
          conGai: con.filter((c) => c.vai_tro !== 'xuat_dinh').map((c) => lienKet(c)!),
          chuaNoiBo: !parent && doi !== (goc[0]?.doi ?? doi),
        };
      });
      return { doi, muc, soNguoi };
    });

  const tong = members.length;
  const daMat = members.filter((m) => m.trang_thai === 'da_mat').length;
  return {
    tenHo: tenHoPhaKy(members, opts?.tenHo),
    cacDoi,
    tong,
    conSong: members.filter((m) => m.trang_thai === 'con_song').length,
    daMat,
    soDoi: cacDoi.filter((d) => d.doi > 0).length,
  };
}

/** Dòng năm: "1937 – 2005", "Sinh 1937", "1937 – ?", "Mất 2005" hoặc ''. */
export function dongNam(n: Pick<PhaKyNguoi, 'namSinh' | 'namMat' | 'daMat'>): string {
  if (n.namSinh && n.namMat) return `${n.namSinh} – ${n.namMat}`;
  if (n.namSinh) return n.daMat ? `${n.namSinh} – ?` : `Sinh ${n.namSinh}`;
  if (n.namMat) return `Mất ${n.namMat}`;
  return '';
}
