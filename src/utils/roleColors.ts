import type { Member } from '../types/genealogy';

/**
 * Một nguồn màu vai trò duy nhất, khớp phả đồ bên ngoài:
 * - Suất đinh / Cụ Tổ: đỏ
 * - Vợ / Con dâu: đen
 * - Con gái: xanh
 * Dùng chung cho thẻ phả đồ và khung chi tiết người (đầu khung, tên bố/mẹ/
 * vợ/chồng, ô con và anh chị em) để hai chỗ không bao giờ lệch màu nhau.
 */
export interface RoleColors {
  /** Màu nền đặc (đầu khung chi tiết) — đúng màu thanh trên thẻ phả đồ. */
  headerHex: string;
  /** Thanh trên thẻ phả đồ. */
  topBarClass: string;
  /** Viền thẻ phả đồ / ô tên trong chi tiết. */
  borderClass: string;
  /** Nền thẻ phả đồ / ô tên trong chi tiết. */
  bgClass: string;
  /** Màu chữ tên người. */
  nameTextClass: string;
  /** Màu chữ khi tên là liên kết (bố/mẹ/vợ/chồng trong chi tiết). */
  linkTextClass: string;
  /** Ô tên bấm được (con, anh chị em) trong chi tiết. */
  chipClass: string;
}

const ROLE_COLORS: Record<Member['vai_tro'], RoleColors> = {
  xuat_dinh: {
    headerHex: '#991b1b', // red-800
    topBarClass: 'bg-red-800 text-red-50',
    borderClass: 'border-red-700',
    bgClass: 'bg-gradient-to-b from-red-50 to-white',
    nameTextClass: 'text-red-950',
    linkTextClass: 'text-red-800',
    chipClass: 'border-red-700 bg-red-50 hover:bg-red-100 text-red-950',
  },
  vo_dau: {
    headerHex: '#292524', // stone-800
    topBarClass: 'bg-stone-800 text-stone-50',
    borderClass: 'border-stone-800',
    bgClass: 'bg-gradient-to-b from-stone-100 to-white',
    nameTextClass: 'text-stone-900',
    linkTextClass: 'text-stone-900',
    chipClass: 'border-stone-800 bg-stone-100 hover:bg-stone-200 text-stone-900',
  },
  con_gai: {
    headerHex: '#0369a1', // sky-700
    topBarClass: 'bg-sky-700 text-sky-50',
    borderClass: 'border-sky-700',
    bgClass: 'bg-gradient-to-b from-sky-50 to-white',
    nameTextClass: 'text-sky-950',
    linkTextClass: 'text-sky-800',
    chipClass: 'border-sky-700 bg-sky-50 hover:bg-sky-100 text-sky-950',
  },
};

export function roleColors(vaiTro: Member['vai_tro']): RoleColors {
  return ROLE_COLORS[vaiTro];
}
