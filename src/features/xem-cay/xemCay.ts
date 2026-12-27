// Lệnh 047 — module Xem cây, chuyển thể từ tác giả v1.5.1.
// Chỉ đổi cách xem; mọi trạng thái cá nhân lưu trên thiết bị, không ghi Supabase.
import type { Member } from '../../types/genealogy';
import { descendantIds } from '../../utils/confirmation';
import { normalizeSiblingThuTu, siblingComparator } from '../../utils/genealogyRules';

// Link trực tiếp tới một người qua phần hash, không gửi mã người lên máy chủ.
const KHOA_LINK = 'nguoi';
export function linkToiNguoi(origin: string, pathname: string, memberId: string): string {
  return `${origin}${pathname}#${KHOA_LINK}=${encodeURIComponent(memberId)}`;
}
export function docNguoiTuHash(hash: string): string | null {
  const h = String(hash || '').replace(/^#/, '');
  if (!h) return null;
  for (const part of h.split('&')) {
    const [k, v] = part.split('=');
    if (k === KHOA_LINK && v) {
      try { const id = decodeURIComponent(v).trim(); return id || null; } catch { return null; }
    }
  }
  return null;
}
export function hashChoNguoi(memberId: string | null): string {
  return memberId ? `#${KHOA_LINK}=${encodeURIComponent(memberId)}` : '';
}

// Bản online gộp toàn bộ con gái liên tiếp không có con nối theo vào một ô.
export const CON_GAI_MOT_O_ONLINE = Number.POSITIVE_INFINITY;

// Người đứng ô: vợ/con dâu có chồng thì đưa chồng lên làm gốc.
export function nguoiDungO(members: Member[], memberId: string | null | undefined): Member | null {
  if (!memberId) return null;
  const byId = new Map(members.map((m) => [m.id, m]));
  const m = byId.get(memberId);
  if (!m) return null;
  if (m.vai_tro === 'vo_dau' && m.id_chong && byId.has(m.id_chong)) return byId.get(m.id_chong)!;
  return m;
}
export function dongTrucHe(members: Member[], memberId: string): Member[] {
  const byId = new Map(members.map((m) => [m.id, m]));
  const start = nguoiDungO(members, memberId);
  if (!start) return [];
  const chain: Member[] = [];
  const seen = new Set<string>();
  let cur: Member | undefined = start;
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id); chain.push(cur);
    cur = cur.id_bo ? byId.get(cur.id_bo) : undefined;
  }
  return chain.reverse();
}

// Dùng đúng bộ quy tắc sắp xếp chung của tác giả.
// allMembers giữ cả người đang ẩn khỏi cây để thứ tự anh chị em không bị đổi.
export function conCua(members: Member[], memberId: string, allMembers: Member[] = members): Member[] {
  const normalizedAll = normalizeSiblingThuTu(allMembers);
  const byId = new Map(normalizedAll.map((m) => [m.id, m]));
  const compare = siblingComparator(normalizedAll);
  return members
    .filter((m) => m.id_bo === memberId && m.vai_tro !== 'vo_dau')
    .sort((a, b) => compare(byId.get(a.id) ?? a, byId.get(b.id) ?? b));
}
export function voCua(members: Member[], memberId: string): Member[] {
  return members.filter((m) => m.vai_tro === 'vo_dau' && m.id_chong === memberId)
    .sort((a, b) => (a.thu_tu || 0) - (b.thu_tu || 0));
}
export function soConChau(members: Member[], memberId: string): number {
  return Math.max(0, descendantIds(members, memberId, false).size - 1);
}

// "Tôi là ai" chỉ lưu cục bộ trên thiết bị, không lưu máy chủ.
export const KHOA_TOI_LA_AI = 'gia_pha_toi_la_ai';
export const KHOA_AN_LOI_NHAC_TOI_LA_AI = 'gia_pha_an_nhac_toi_la_ai';
type KhoNho = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
function kho(): KhoNho | null { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } }
export function docToiLaAi(store: KhoNho | null = kho()): string | null {
  try { const v = store?.getItem(KHOA_TOI_LA_AI); return v && v.trim() ? v.trim() : null; } catch { return null; }
}
export function luuToiLaAi(id: string | null, store: KhoNho | null = kho()): void {
  try { if (id) store?.setItem(KHOA_TOI_LA_AI, id); else store?.removeItem(KHOA_TOI_LA_AI); } catch { /* storage disabled */ }
}
