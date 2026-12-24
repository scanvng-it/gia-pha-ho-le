// Lệnh 047 — đường nối giữa hai người trên cây màn hình (hàm thuần).
// Đi từ mỗi người lên tới ô tổ chung gần nhất; cây tô sáng các ô và đoạn nối đó.

import { duongToLines, type DuongToCard, type DuongToLine } from '../../utils/duongTo';

export function duongNoiHaiNguoi(
  cardById: Map<string, DuongToCard>,
  aId: string | null | undefined,
  bId: string | null | undefined,
): { ids: string[]; chuoiA: string[]; chuoiB: string[]; toChungId: string | null } {
  const rong = { ids: [], chuoiA: [], chuoiB: [], toChungId: null };
  if (!aId || !bId) return rong;
  const leTo = (id: string): string[] => {
    const chain: string[] = [];
    const seen = new Set<string>();
    let card: DuongToCard | undefined = cardById.get(id);
    while (card && !seen.has(card.member.id)) {
      seen.add(card.member.id);
      chain.push(card.member.id);
      card = card.parentCardId ? cardById.get(card.parentCardId) : undefined;
    }
    return chain.reverse(); // từ gốc xuống
  };
  const a = leTo(aId);
  const b = leTo(bId);
  if (a.length === 0 || b.length === 0 || a[0] !== b[0]) return rong;
  let i = 0;
  while (i + 1 < a.length && i + 1 < b.length && a[i + 1] === b[i + 1]) i++;
  const chuoiA = a.slice(i);
  const chuoiB = b.slice(i);
  return { ids: [...new Set([...chuoiA, ...chuoiB])], chuoiA, chuoiB, toChungId: a[i] };
}

/** Ô và đoạn nối cần tô cho cặp người; không nối được thì null. */
export function duongNoiChoCay(
  cardById: Map<string, DuongToCard>,
  connectorById: Map<string, DuongToLine>,
  pathPair: { a: string; b: string } | null | undefined,
): { ids: Set<string>; lines: DuongToLine[] } | null {
  if (!pathPair) return null;
  const noi = duongNoiHaiNguoi(cardById, pathPair.a, pathPair.b);
  if (noi.ids.length === 0) return null;
  return {
    ids: new Set(noi.ids),
    lines: [...duongToLines(noi.chuoiA, connectorById), ...duongToLines(noi.chuoiB, connectorById)],
  };
}
