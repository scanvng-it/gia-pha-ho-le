// Lệnh 047 — nối "đường nối hai người" vào cây màn hình (OrgChartCanvas chỉ
// gọi hook này một dòng). Bật đường nối thì mở các nhánh tổ tiên của cả hai
// người để thấy đủ ô.
import { useEffect } from 'react';
import type { Member } from '../../types/genealogy';
import { expandAncestorsOf } from '../../utils/treeLayout';

export function useMoNhanhChoDuongNoi(
  pathPair: { a: string; b: string } | null | undefined,
  members: Member[],
  setCollapsedIds: (fn: (prev: Set<string>) => Set<string>) => void,
  setSingleDoi: (v: null) => void,
): void {
  useEffect(() => {
    if (!pathPair) return;
    setSingleDoi(null);
    setCollapsedIds((prev) => expandAncestorsOf(pathPair.b, members, expandAncestorsOf(pathPair.a, members, prev)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathPair, members]);
}
