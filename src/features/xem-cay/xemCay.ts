// Lệnh 047 — module Xem cây, chuyển thể từ tác giả v1.5.1.
// Chỉ đổi cách xem; mọi trạng thái cá nhân lưu trên thiết bị, không ghi Supabase.
import type { Member } from '../../types/genealogy';
import { descendantIds } from '../../utils/confirmation';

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

// Giữ đúng quy tắc tác giả: đủ mẹ thì gom theo thứ tự vợ; trong từng mẹ
// xếp tuổi; nếu còn người chưa rõ mẹ thì cả hàng xếp theo tuổi, không gom mẹ.
type MotherOrder = Map<string, { husbandId: string; thuTu: number }>;
function birthYear(m: Member): number | null {
  const match = /(\d{4})/.exec(m.nam_sinh ?? '');
  return match ? Number(match[1]) : null;
}
function isStandaloneDaughterInLaw(m: Member): boolean {
  return m.vai_tro === 'vo_dau' && !String(m.id_chong || '').trim();
}
function motherOrder(members: Member[]): MotherOrder {
  const out: MotherOrder = new Map();
  for (const m of members) if (m.vai_tro === 'vo_dau' && String(m.id_chong || '').trim()) {
    out.set(m.id, { husbandId: String(m.id_chong).trim(), thuTu: m.thu_tu || 999 });
  }
  return out;
}
function motherRank(m: Member, order: MotherOrder): number {
  if (!m.id_me) return Number.MAX_SAFE_INTEGER;
  const wife = order.get(m.id_me);
  if (!wife || wife.husbandId !== String(m.id_bo || '').trim()) return Number.MAX_SAFE_INTEGER;
  return wife.thuTu;
}
function compareAge(a: Member, b: Member): number {
  const ya = birthYear(a), yb = birthYear(b);
  if (ya !== null && yb !== null && ya !== yb) return ya - yb;
  if (ya !== null && yb === null) return -1;
  if (ya === null && yb !== null) return 1;
  return (a.thu_tu || 999) - (b.thu_tu || 999) || a.id.localeCompare(b.id);
}
function byPaperOrder(a: Member, b: Member): number {
  return (a.thu_tu || 999) - (b.thu_tu || 999) || a.id.localeCompare(b.id);
}
function sortByAgeIfDated(kids: Member[]): Member[] {
  const dated = kids.filter((k) => birthYear(k) !== null).length;
  return [...kids].sort(dated >= 2 ? compareAge : byPaperOrder);
}
function orderedKids(kids: Member[], order: MotherOrder): Member[] {
  const numbered = kids.filter((m) => m.vai_tro === 'xuat_dinh' || m.vai_tro === 'con_gai');
  const standalone = kids.filter(isStandaloneDaughterInLaw).sort(byPaperOrder);
  const unknownMother = numbered.some((m) => motherRank(m, order) === Number.MAX_SAFE_INTEGER);
  if (unknownMother) return [...sortByAgeIfDated(numbered), ...standalone];
  const groups = new Map<string, Member[]>();
  for (const k of numbered) {
    const key = `${motherRank(k, order)}|${k.id_me}`;
    const list = groups.get(key) ?? []; list.push(k); groups.set(key, list);
  }
  const sorted = [...groups.entries()]
    .sort((a, b) => Number(a[0].split('|')[0]) - Number(b[0].split('|')[0]) || a[0].localeCompare(b[0]))
    .flatMap(([, group]) => sortByAgeIfDated(group));
  return [...sorted, ...standalone];
}
function kidsByFather(members: Member[]): Map<string, Member[]> {
  const out = new Map<string, Member[]>();
  for (const m of members) if (String(m.id_bo || '').trim()) {
    const key = String(m.id_bo).trim(), list = out.get(key) ?? [];
    list.push(m); out.set(key, list);
  }
  return out;
}
function orderedSiblingPositions(members: Member[]): Map<string, number> {
  const order = motherOrder(members), pos = new Map<string, number>();
  for (const kids of kidsByFather(members).values()) orderedKids(kids, order).forEach((m, i) => pos.set(m.id, i));
  return pos;
}
function siblingCompare(members: Member[]): (a: Member, b: Member) => number {
  const order = motherOrder(members), positions = orderedSiblingPositions(members);
  return (a, b) => {
    const fa = String(a.id_bo || '').trim();
    if (fa && fa === String(b.id_bo || '').trim()) {
      const pa = positions.get(a.id), pb = positions.get(b.id);
      if (pa !== undefined && pb !== undefined && pa !== pb) return pa - pb;
    }
    const da = isStandaloneDaughterInLaw(a) ? 1 : 0, db = isStandaloneDaughterInLaw(b) ? 1 : 0;
    if (da !== db) return da - db;
    const ma = motherRank(a, order), mb = motherRank(b, order);
    if (ma !== mb) return ma - mb;
    return byPaperOrder(a, b);
  };
}
function normalizeSiblingThuTu(members: Member[]): Member[] {
  const pos = orderedSiblingPositions(members), nextOrder = new Map<string, number>();
  for (const kids of kidsByFather(members).values()) orderedKids(kids, motherOrder(members)).forEach((m, i) => nextOrder.set(m.id, i + 1));
  if (!nextOrder.size) return members;
  return members.map((m) => nextOrder.has(m.id) && m.thu_tu !== nextOrder.get(m.id) ? { ...m, thu_tu: nextOrder.get(m.id)! } : m);
}
export function conCua(members: Member[], memberId: string, allMembers: Member[] = members): Member[] {
  const normalizedAll = normalizeSiblingThuTu(allMembers);
  const positions = orderedSiblingPositions(normalizedAll);
  const displayById = new Map(normalizedAll.map((m) => [m.id, m]));
  return members.filter((m) => m.id_bo === memberId && m.vai_tro !== 'vo_dau')
    .sort((a, b) => (positions.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (positions.get(b.id) ?? Number.MAX_SAFE_INTEGER)
      || (displayById.get(a.id)?.thu_tu ?? 999) - (displayById.get(b.id)?.thu_tu ?? 999)
      || a.id.localeCompare(b.id));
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
