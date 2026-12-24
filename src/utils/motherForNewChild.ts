import type { Member } from '../types/genealogy';

/**
 * 24/12/2026 (anh Hán): thêm con cho bố phải có mục chọn mẹ.
 * - Bố 1 vợ: tự chọn sẵn vợ đó.
 * - Bố nhiều vợ: để trống, người thêm phải chọn đúng mẹ.
 * - Bố chưa có vợ / chưa rõ mẹ: phải chọn rõ "Chưa rõ mẹ" (giá trị tạm
 *   CHUA_RO_ME, không lưu vào dữ liệu) mới gửi được, tránh quên gán mẹ.
 * - Nối theo mẹ (người đời trước là con gái): mẹ chính là người đó.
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

/** Lỗi chặn gửi khi chưa chọn mẹ; '' = hợp lệ. */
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

/** Giá trị lưu thật: "chưa rõ" -> trống (vào danh sách cảnh báo chưa gán mẹ). */
export function motherIdToSave(motherChoice: string): string {
  return motherChoice === CHUA_RO_ME ? '' : motherChoice;
}
