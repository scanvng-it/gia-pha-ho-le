import type { Member } from '../types/genealogy';

/**
 * Theo luồng của tác giả: thêm con cho bố phải xác định mẹ.
 * - Bố một vợ: tự chọn vợ đó.
 * - Bố nhiều vợ hoặc chưa có vợ: bắt chọn mẹ hoặc "Chưa rõ mẹ".
 * - Nối theo mẹ: người đời trước là mẹ.
 * - Con dâu chưa rõ chồng: không ghi mẹ.
 */
export const CHUA_RO_ME = '__chua_ro_me__';

export function wivesOfFather(allMembers: Member[], father: Member): Member[] {
  if (father.vai_tro !== 'xuat_dinh') return [];
  return allMembers
    .filter((m) => m.vai_tro === 'vo_dau' && m.id_chong === father.id)
    .sort((a, b) => a.thu_tu - b.thu_tu);
}

export function defaultMotherForNewChild(
  allMembers: Member[],
  father: Member,
  childRole: Member['vai_tro'],
): string {
  if (childRole === 'vo_dau') return '';
  if (father.vai_tro === 'con_gai') return father.id;
  const wives = wivesOfFather(allMembers, father);
  return wives.length === 1 ? wives[0].id : '';
}

/** Lỗi chặn gửi khi chưa chọn mẹ; chuỗi rỗng nghĩa là hợp lệ. */
export function motherChoiceError(
  allMembers: Member[],
  father: Member,
  childRole: Member['vai_tro'],
  motherChoice: string,
): string {
  if (childRole === 'vo_dau') return '';
  if (!motherChoice) {
    return 'Vui lòng chọn mẹ của con (trong các vợ của bố), hoặc chọn "Chưa rõ mẹ" nếu chưa biết.';
  }
  if (motherChoice === CHUA_RO_ME) return '';
  if (father.vai_tro === 'con_gai') {
    return motherChoice === father.id ? '' : 'Mẹ phải là người đời trước đang chọn.';
  }
  return wivesOfFather(allMembers, father).some((w) => w.id === motherChoice)
    ? ''
    : 'Mẹ đã chọn không phải vợ của bố. Vui lòng chọn lại.';
}

/** "Chưa rõ mẹ" là lựa chọn giao diện, khi lưu phải để trống id_me. */
export function motherIdToSave(motherChoice: string): string {
  return motherChoice === CHUA_RO_ME ? '' : motherChoice;
}
