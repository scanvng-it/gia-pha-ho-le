// Lệnh 047 — module "Xem cây" (chỉ đổi cách xem, không đổi dữ liệu):
// link thẳng tới một người, chế độ "Xem theo nhánh" (một người ở trên cùng,
// hàng con ở dưới), "Tôi là ai" lưu trên máy.
// Hàm thuần để test chạy thẳng bằng Node. Giao diện nằm cùng thư mục này;
// file tổng (App, OrgChartCanvas, MemberDetailDrawer, KinshipModal) chỉ có
// vài dòng nối.
// Ý tưởng học từ giapha-os (homielab, MIT) và kiểu sơ đồ tổ chức; mã viết lại.

import type { Member } from '../../types/genealogy';
import { descendantIds } from '../../utils/confirmation';
import { normalizeSiblingThuTu, siblingComparator } from '../../utils/genealogyRules';

// --- Link thẳng tới một người -------------------------------------------------
// Dùng phần sau dấu # (không gửi lên máy chủ, Vercel không cần cấu hình thêm).

const KHOA_LINK = 'nguoi';

/** Link tới một người: <địa chỉ app>#nguoi=<mã>. */
export function linkToiNguoi(origin: string, pathname: string, memberId: string): string {
  return `${origin}${pathname}#${KHOA_LINK}=${encodeURIComponent(memberId)}`;
}

/** Đọc mã người từ phần # của địa chỉ ("#nguoi=D4_004"); không có thì null. */
export function docNguoiTuHash(hash: string): string | null {
  const h = String(hash || '').replace(/^#/, '');
  if (!h) return null;
  for (const part of h.split('&')) {
    const [k, v] = part.split('=');
    if (k === KHOA_LINK && v) {
      try {
        const id = decodeURIComponent(v).trim();
        return id || null;
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** Phần # cho một người, hoặc '' để bỏ. */
export function hashChoNguoi(memberId: string | null): string {
  return memberId ? `#${KHOA_LINK}=${encodeURIComponent(memberId)}` : '';
}

// --- Con gái liên tiếp gộp 1 ô (chỉ phả đồ online) -----------------------------
/** Phả đồ online gộp HẾT con gái liên tiếp vào 1 ô (lời anh 24/12); bản in giữ 3. */
export const CON_GAI_MOT_O_ONLINE = Number.POSITIVE_INFINITY;

// --- Xem theo nhánh (một người ở trên cùng) ----------------------------------

/** Người đứng ô: vợ (vo_dau) thì lấy chồng, vì vợ hiện trong ô chồng. */
export function nguoiDungO(members: Member[], memberId: string | null | undefined): Member | null {
  if (!memberId) return null;
  const byId = new Map(members.map((m) => [m.id, m]));
  const m = byId.get(memberId);
  if (!m) return null;
  if (m.vai_tro === 'vo_dau' && m.id_chong && byId.has(m.id_chong)) return byId.get(m.id_chong)!;
  return m;
}

/**
 * Dòng trực hệ từ Cụ Tổ xuống tới người đó (theo id_bo), người đó đứng cuối.
 * Không có bố trên cây thì chỉ một người. Nối vòng thì dừng, không treo.
 */
export function dongTrucHe(members: Member[], memberId: string): Member[] {
  const byId = new Map(members.map((m) => [m.id, m]));
  const start = nguoiDungO(members, memberId);
  if (!start) return [];
  const chain: Member[] = [];
  const seen = new Set<string>();
  let cur: Member | undefined = start;
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    chain.push(cur);
    cur = cur.id_bo ? byId.get(cur.id_bo) : undefined;
  }
  return chain.reverse();
}

/**
 * Con của một người (theo id_bo), xếp cùng luật phả đồ: gán đủ mẹ thì
 * gom theo mẹ, còn người chưa gán mẹ thì cả hàng theo tuổi. Vợ không tính.
 */
export function conCua(members: Member[], memberId: string): Member[] {
  const display = normalizeSiblingThuTu(members);
  return display
    .filter((m) => m.id_bo === memberId && m.vai_tro !== 'vo_dau')
    .sort(siblingComparator(display));
}

/** Vợ của một người, theo thứ tự. */
export function voCua(members: Member[], memberId: string): Member[] {
  return members
    .filter((m) => m.vai_tro === 'vo_dau' && m.id_chong === memberId)
    .sort((a, b) => (a.thu_tu || 0) - (b.thu_tu || 0));
}

/** Số con cháu (không tính vợ, không tính chính người đó) — số trên huy hiệu. */
export function soConChau(members: Member[], memberId: string): number {
  return Math.max(0, descendantIds(members, memberId, false).size - 1);
}

// --- Tôi là ai (lưu trên máy, không lưu máy chủ) -------------------------------

export const KHOA_TOI_LA_AI = 'gia_pha_toi_la_ai';
export const KHOA_AN_LOI_NHAC_TOI_LA_AI = 'gia_pha_an_nhac_toi_la_ai';

type KhoNho = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function kho(): KhoNho | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function docToiLaAi(store: KhoNho | null = kho()): string | null {
  try {
    const v = store?.getItem(KHOA_TOI_LA_AI);
    return v && v.trim() ? v.trim() : null;
  } catch {
    return null;
  }
}

export function luuToiLaAi(id: string | null, store: KhoNho | null = kho()): void {
  try {
    if (id) store?.setItem(KHOA_TOI_LA_AI, id);
    else store?.removeItem(KHOA_TOI_LA_AI);
  } catch {
    /* máy chặn bộ nhớ: bỏ qua, chỉ không nhớ được */
  }
}
