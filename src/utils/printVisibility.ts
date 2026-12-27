import type { Member } from '../types/genealogy';

/** Ẩn khỏi sơ đồ/bản in nhưng không xóa hồ sơ hoặc quan hệ. */
export const isPrintVisible = (member: Member): boolean => member.hien_thi_in !== false;
export function membersForPrint(members: Member[]): Member[] { return members.filter(isPrintVisible); }
export const membersForDisplay = membersForPrint;
export const membersForTree = membersForPrint;
