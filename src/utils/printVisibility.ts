import type { Member } from '../types/genealogy';
import { normalizeSiblingThuTu } from './genealogyRules';

/** Mặc định mọi người đều hiện; chỉ false mới ẩn khỏi phả đồ online + file in. */
export const isPrintVisible = (m: Pick<Member, 'hien_thi_in'>) => m.hien_thi_in !== false;

/**
 * Tập người đưa vào phả đồ online và 2 bản in (anh Hán 17/12/2026).
 * - Người bỏ tích không xuất hiện trên cây online lẫn file in; dữ liệu gốc
 *   giữ nguyên để còn hiện trong chi tiết quan hệ/danh sách ẩn.
 * - Con/cháu vẫn tích không bị mất: id_bo nối lên tổ tiên gần nhất còn hiện.
 * - Vợ vẫn tích nhưng chồng bị ẩn: thành ô con dâu riêng nối từ đời trước.
 * - Mẹ bị ẩn: chỉ không vẽ ô của mẹ; id_me giữ nguyên và ghi hang_me
 *   (thứ tự vợ của mẹ) vào bản sao hiển thị để con vẫn xếp đúng nhóm mẹ,
 *   đúng thứ tự anh chị em trên cây online lẫn bản in (anh Hán 24/12/2026).
 */
export function membersForDisplay(input: Member[]): Member[] {
  // Nhãn Thứ khớp vị trí hàng con theo quy tắc chung (tính cả người ẩn
  // để không nhảy số), dữ liệu gốc không sửa.
  const members = normalizeSiblingThuTu(input);
  const byId = new Map(members.map((m) => [m.id, m]));
  const visible = new Set(members.filter(isPrintVisible).map((m) => m.id));
  const nearestVisibleAncestor = (startId: string): string => {
    let cur = byId.get(startId);
    const seen = new Set<string>();
    while (cur && !visible.has(cur.id) && !seen.has(cur.id)) {
      seen.add(cur.id);
      cur = cur.id_bo ? byId.get(cur.id_bo) : undefined;
    }
    return cur && visible.has(cur.id) ? cur.id : '';
  };
  return members.filter(isPrintVisible).map((m) => {
    let next = m;
    if (m.id_bo && !visible.has(m.id_bo)) {
      const anchor = nearestVisibleAncestor(m.id_bo);
      if (anchor) {
        next = { ...next, id_bo: anchor };
      } else {
        // Không còn tổ tiên hiển thị: nếu đã biết mẹ và mẹ là vợ của bố,
        // nối theo mẹ trên bản sao hiển thị; nếu chưa rõ mẹ thì đánh dấu
        // chính người con làm gốc hiển thị để nhánh của họ không biến mất.
        const mother = m.id_me ? byId.get(m.id_me) : undefined;
        const visibleWives = members.filter((w) =>
          w.vai_tro === 'vo_dau' &&
          w.id_chong === m.id_bo &&
          visible.has(w.id) &&
          w.id_chong !== ''
        );
        const motherIsWife =
          mother?.vai_tro === 'vo_dau' &&
          String(mother.id_chong || '').trim() === String(m.id_bo || '').trim();
        const onlyVisibleWife = visibleWives.length === 1 ? visibleWives[0] : undefined;
        const parentWoman = motherIsWife && mother && visible.has(mother.id)
          ? mother
          : !m.id_me ? onlyVisibleWife : undefined;
        next = parentWoman
          ? { ...next, id_bo: parentWoman.id }
          : { ...next, id_bo: '', hien_thi_goc: true };
      }
    }
    if (m.id_me && !visible.has(m.id_me)) {
      // Mẹ ẩn: giữ quan hệ id_me; nếu mẹ là vợ của bố thì giữ luôn hạng
      // vợ của mẹ để sắp anh chị em như khi mẹ còn hiện.
      const mother = byId.get(m.id_me);
      if (mother?.vai_tro === 'vo_dau' && String(mother.id_chong || '').trim() === String(m.id_bo || '').trim()) {
        next = { ...next, hang_me: mother.thu_tu || 999 };
      }
    }
    if (m.vai_tro === 'vo_dau') {
      const husband = m.id_chong ? byId.get(m.id_chong) : undefined;
      const husbandIsVisible = Boolean(husband && visible.has(husband.id));
      if (!husbandIsVisible) {
        // Vợ vẫn phải có ô riêng khi chồng bị ẩn, hoặc hồ sơ cũ chưa có
        // id_chong. Ưu tiên nối vào nhánh cha của chồng; nếu không có thì
        // giữ người vợ làm gốc hiển thị tạm thời. Không đổi dữ liệu gốc.
        const parentId = husband?.id_bo || m.id_bo;
        const anchor = parentId ? nearestVisibleAncestor(parentId) : '';
        next = anchor
          ? { ...next, id_chong: '', id_bo: anchor }
          : { ...next, vai_tro: 'con_gai', id_chong: '', id_bo: '', hien_thi_goc: true };
      }
    }
    return next;
  });
}


export interface HiddenPrintRow {
  member: Member;
  relation: string;
  birthYear: string;
  deathYear: string;
  deathAnniversary: string;
}

const yearOf = (value: string) => value.match(/(?:^|\D)((?:1[0-9]|20)\d{2})(?:\D|$)/)?.[1] ?? '';

/** Danh sách người bỏ tích hiển thị in, xếp đời -> thứ tự -> tên. Không suy diễn lý do ẩn. */
export function hiddenPrintRows(members: Member[]): HiddenPrintRow[] {
  const byId = new Map(members.map((m) => [m.id, m]));
  return members
    .filter((m) => m.hien_thi_in === false)
    .sort((a, b) => a.doi - b.doi || a.thu_tu - b.thu_tu || a.ho_ten.localeCompare(b.ho_ten, 'vi'))
    .map((member) => {
      const husband = member.id_chong ? byId.get(member.id_chong) : undefined;
      const father = member.id_bo ? byId.get(member.id_bo) : undefined;
      const mother = member.id_me ? byId.get(member.id_me) : undefined;
      const relation = member.vai_tro === 'vo_dau'
        ? husband ? `Vợ của ${husband.ho_ten}` : 'Con dâu chưa rõ chồng'
        : member.vai_tro === 'con_gai'
          ? father ? `Con gái của ${father.ho_ten}` : mother ? `Con gái của ${mother.ho_ten}` : 'Con gái'
          : father ? `Con của ${father.ho_ten}` : mother ? `Con của ${mother.ho_ten}` : '';
      return {
        member,
        relation,
        birthYear: yearOf(member.nam_sinh),
        deathYear: yearOf(member.ngay_mat),
        deathAnniversary: member.ngay_gio_am.trim(),
      };
    });
}

/** Tên cũ cho bản in; cùng chuẩn ẩn online + in. */
export const membersForPrint = membersForDisplay;
/** Cây online dùng cùng tập hiển thị với bản in. */
export const membersForTree = membersForDisplay;
