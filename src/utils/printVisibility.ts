import type { Member } from '../types/genealogy';

/** Họ Lê hiện chưa bật cơ chế ẩn người khỏi bản in; giữ nguyên toàn bộ thành viên. */
export const isPrintVisible = (_member: Member): boolean => true;
export function membersForPrint(members: Member[]): Member[] { return members; }
export const membersForDisplay = membersForPrint;
export const membersForTree = membersForPrint;
