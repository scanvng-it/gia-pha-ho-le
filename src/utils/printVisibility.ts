import type { Member } from '../types/genealogy';

/** Mặc định mọi người đều hiện; chỉ false mới ẩn khỏi phả đồ online + file in. */
export const isPrintVisible = (m: Pick<Member, 'hien_thi_in'>) => m.hien_thi_in !== false;

/**
 * Tạo bản sao chỉ phục vụ hiển thị cây/in. Không ghi ngược các liên kết này
 * vào dữ liệu thật.
 *
 * Khi bố bị ẩn, ưu tiên nối con vào người mẹ còn hiện nếu mẹ là vợ của bố.
 * Nếu id_me trống và bố bị ẩn chỉ có đúng một người vợ còn hiện, dùng người
 * vợ đó làm điểm nối hiển thị để con không bị kéo lên hàng của ông nội.
 * Khi chồng bị ẩn, giữ vai trò con dâu và đặt người vợ thành ô độc lập.
 */
export function membersForDisplay(input: Member[]): Member[] {
  const byId = new Map(input.map((m) => [m.id, m]));
  const visible = new Set(input.filter(isPrintVisible).map((m) => m.id));

  const nearestVisibleAncestor = (startId: string): string => {
    let cur = byId.get(startId);
    const seen = new Set<string>();
    while (cur && !visible.has(cur.id) && !seen.has(cur.id)) {
      seen.add(cur.id);
      cur = cur.id_bo ? byId.get(cur.id_bo) : undefined;
    }
    return cur && visible.has(cur.id) ? cur.id : '';
  };

  return input.filter(isPrintVisible).map((member) => {
    let next: Member = { ...member };

    // Chồng bị ẩn: người vợ vẫn là con dâu, đứng riêng ở nhánh cha của chồng.
    if (member.vai_tro === 'vo_dau') {
      const husband = member.id_chong ? byId.get(member.id_chong) : undefined;
      if (!husband || !visible.has(husband.id)) {
        const parentId = husband?.id_bo || member.id_bo;
        const anchor = parentId ? nearestVisibleAncestor(parentId) : '';
        next = {
          ...next,
          id_chong: '',
          id_bo: anchor,
          ...(!anchor ? { hien_thi_goc: true } : {}),
        };
      }
    }

    // Bố bị ẩn: nối con vào mẹ đúng quan hệ; nếu id_me trống và chỉ có
    // duy nhất một vợ còn hiện của bố, dùng người vợ đó làm điểm nối tạm.
    if (member.id_bo && !visible.has(member.id_bo)) {
      const mother = member.id_me ? byId.get(member.id_me) : undefined;
      const visibleWives = input.filter(
        (candidate) =>
          candidate.vai_tro === 'vo_dau' &&
          visible.has(candidate.id) &&
          String(candidate.id_chong || '').trim() === String(member.id_bo).trim(),
      );
      const linkedMother =
        mother &&
        visible.has(mother.id) &&
        mother.vai_tro === 'vo_dau' &&
        String(mother.id_chong || '').trim() === String(member.id_bo).trim()
          ? mother
          : !member.id_me && visibleWives.length === 1
            ? visibleWives[0]
            : undefined;

      if (linkedMother) {
        next = { ...next, id_bo: linkedMother.id, hien_thi_goc: false };
      } else {
        const anchor = nearestVisibleAncestor(member.id_bo);
        if (anchor) {
          next = { ...next, id_bo: anchor, hien_thi_goc: false };
        } else {
          next = { ...next, id_bo: '', hien_thi_goc: true };
        }
      }
    }

    // Mẹ bị ẩn: giữ nguyên id_me và thứ tự theo người mẹ trên bản sao.
    if (member.id_me && !visible.has(member.id_me)) {
      const mother = byId.get(member.id_me);
      if (
        mother?.vai_tro === 'vo_dau' &&
        String(mother.id_chong || '').trim() === String(member.id_bo || '').trim()
      ) {
        next = { ...next, hang_me: mother.thu_tu || 999 };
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

const yearOf = (value: string) => value.match(/(?:^|\\D)((?:1[0-9]|20)\\d{2})(?:\\D|$)/)?.[1] ?? '';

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
