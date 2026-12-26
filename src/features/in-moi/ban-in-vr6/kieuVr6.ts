// Kiểu in mới "Bản in Vr6" — học bố cục bản in mẫu 120×240 anh Hán gửi
// 25/12/2026 (chỉ học nguyên tắc, không lấy ảnh/khung/watermark của bên kia).
// Module riêng, chỉ GỌI hàm xếp chỗ của bản in hàng ngang; không sửa
// posterRowLayout/posterRowDraw/printExport (2 kiểu in cũ giữ nguyên).
//
// Khác bản in hàng ngang cũ:
//  1. Phóng chữ mọi đời tới khi vừa khổ (bản cũ họ đông không phóng): chữ
//     nhỏ nhất to hơn, ô cao hơn, bớt khoảng trống giữa các đời.
//  2. Nhãn đời thành huy hiệu tròn đỏ viền vàng, to, đặt ở lề trái.
//  3. Ô chú thích thống kê tự tìm chỗ trống (ưu tiên góc dưới phải).
//  4. Line dày hơn, ô nền trắng, viền đỏ rõ hơn.
//  5. Xuất PDF vector khổ thật (pdfVector.ts) + ảnh xem trước nhỏ.
// File không phụ thuộc trình duyệt để test chạy thẳng bằng Node.
import type { Member } from '../../../types/genealogy';
import { layoutRowPoster, type RowLayout, type RowLayoutOptions } from '../../../utils/posterRowLayout';
import { POSTER_MM, POSTER_ZONES, POSTER_COUPLET_ZONE, POSTER_KHUNG_GEMINI_CAM } from '../../../utils/posterLayout';
import { chooseRowOptions } from '../../../utils/printExport';
import { computeDataStats } from '../../../utils/dataRules.mjs';
import { solarToLunar } from '../../../utils/lunar';

/** Màu và nét của kiểu Vr6 (đơn vị mm). Màu chữ theo vai trò giữ như app. */
export const VR6 = {
  lineWidth: 1.3,
  boxFill: '#ffffff',
  boxStroke: '#c62828',
  boxStrokeEarly: 0.8, // đời 1–4
  boxStrokeLate: 0.6, // đời 5+
  divider: '#d6c7ad',
  badgeFill: '#c8102e',
  badgeRing: '#e8b923',
  badgeText: '#ffe08a',
  badgeMaxR: 17,
  badgeMinR: 9,
  legendFill: '#fff8e1',
  legendStroke: '#c62828',
  legendRing: '#e8b923',
  legendText: '#7f1d1d',
  textSon: '#e60000',
  textWife: '#1c1917',
  textDaughter: '#0000cc',
  /** Chữ badge/chú thích dùng font có sẵn trong app (public/fonts). */
  uiFamily: 'Barlow Semi Condensed',
} as const;

const boxesOverlap = (l: RowLayout) => {
  const b = l.boxes;
  for (let i = 0; i < b.length; i++)
    for (let j = i + 1; j < b.length; j++) {
      const p = b[i], q = b[j];
      if (p.x < q.x + q.w - 0.01 && q.x < p.x + p.w - 0.01 && p.y < q.y + q.h - 0.01 && q.y < p.y + p.h - 0.01) return true;
    }
  return false;
};

/**
 * Phương án xếp chỗ Vr6: lấy đúng phương án bản in hàng ngang đang chọn,
 * rồi phóng chữ (textScale) lớn nhất còn vừa khổ, không chồng ô. Không
 * phóng được thì giữ như bản cũ.
 */
export function chonTuyChonVr6(members: Member[]): RowLayoutOptions {
  const base = chooseRowOptions(members);
  const { stretch: _s, ...o } = base;
  // Bản cũ phóng chữ đời 1–4 tới ×1,35 nhưng giữ khoảng dòng, nên dấu nặng
  // dòng tên chạm dấu dòng dưới. Vr6 hạ còn ×1,15 (dòng thoáng hơn); phần
  // phóng chung textScale bên dưới bù lại cỡ chữ.
  if ((o.earlyTextScale ?? 1) > 1.15) o.earlyTextScale = 1.15;
  const ok = (t: number) => {
    const l = layoutRowPoster(members, { ...o, textScale: t });
    return l.fits && !boxesOverlap(l);
  };
  // Họ ít người bản cũ đã tự phóng (textScale); chỉ phóng thêm, không thu lại.
  const t0 = (o.textScale ?? 1) * 1.02;
  if (!ok(t0)) return base;
  let lo = t0, hi = 2.5;
  if (ok(hi)) lo = hi;
  else for (let i = 0; i < 10; i++) { const mid = (lo + hi) / 2; if (ok(mid)) lo = mid; else hi = mid; }
  return { ...o, textScale: Math.floor(lo * 100) / 100, stretch: true };
}

export interface Rect { x: number; y: number; w: number; h: number }
const cat = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Hình chữ nhật cấm đặt chữ: ô người, line (nở 2mm), cột câu đối/khung. */
export function vungDaDung(layout: RowLayout, khungCoSanChu: boolean): Rect[] {
  const out: Rect[] = layout.boxes.map((b) => ({ x: b.x, y: b.y, w: b.w, h: b.h }));
  for (const line of layout.lines)
    for (const s of line.segments)
      out.push({ x: Math.min(s.x1, s.x2) - 2, y: Math.min(s.y1, s.y2) - 2, w: Math.abs(s.x2 - s.x1) + 4, h: Math.abs(s.y2 - s.y1) + 4 });
  if (khungCoSanChu) for (const c of POSTER_KHUNG_GEMINI_CAM) out.push({ x: c.x0, y: c.y0, w: c.x1 - c.x0, h: c.y1 - c.y0 });
  else {
    // Câu đối app tự vẽ: cột trái/phải, y 270–930mm (posterDraw).
    out.push({ x: POSTER_COUPLET_ZONE.leftTextX0 - 3, y: 270, w: POSTER_COUPLET_ZONE.leftTextX1 - POSTER_COUPLET_ZONE.leftTextX0 + 6, h: 660 });
    out.push({ x: POSTER_COUPLET_ZONE.rightTextX0 - 3, y: 270, w: POSTER_COUPLET_ZONE.rightTextX1 - POSTER_COUPLET_ZONE.rightTextX0 + 6, h: 660 });
  }
  return out;
}

/** Mép trong viền hoa văn của ảnh khung (đo trên print-frame.webp). */
export const VIEN_HOA_VAN_MM = 44;

export interface HuyHieuDoi { doi: number; cx: number; cy: number; r: number }

/**
 * Huy hiệu đời: mỗi nhãn đời của layout thành vòng tròn to nhất đặt vừa
 * khoảng lề trái (từ viền hoa văn/cột câu đối tới ô hay line đầu tiên của
 * dải đó). Chỗ quá hẹp (dưới 2×badgeMinR) thì trả null để vẽ nhãn cũ.
 */
export function xepHuyHieu(layout: RowLayout, khungCoSanChu: boolean): (HuyHieuDoi | null)[] {
  const dung = vungDaDung(layout, khungCoSanChu);
  const left0 = VIEN_HOA_VAN_MM + 3;
  // Cột cố định ngay trong viền hoa văn trái (viền ảnh khung đo được x 19–43mm):
  // mọi huy hiệu thẳng một cột như bản mẫu. Dải nào vướng cột chữ câu đối
  // in sẵn trên khung thì đặt sát bên phải cột chữ; vẫn vướng thì tìm chỗ
  // trống gần nhãn cũ.
  const r0 = VR6.badgeMaxR;
  const cot = [VIEN_HOA_VAN_MM + 3 + r0, ...(khungCoSanChu ? POSTER_KHUNG_GEMINI_CAM.slice(0, 1).map((c) => c.x1 + 3 + r0) : [])];
  return layout.labels.map((lb) => {
    for (const cx of cot) {
      const o = { x: cx - r0 - 2, y: lb.cy - r0 - 2, w: 2 * r0 + 4, h: 2 * r0 + 4 };
      if (!dung.some((z) => cat(o, z))) return { doi: lb.doi, cx, cy: lb.cy, r: r0 };
    }
    const band = { x: 0, y: lb.cy - r0 - 2, w: POSTER_MM.w / 2, h: 2 * r0 + 4 };
    let left = left0;
    let right = POSTER_MM.w / 2;
    for (const z of dung) {
      if (!cat(band, z)) continue;
      // Vật cản nằm bên trái tâm nhãn cũ thì đẩy biên trái, bên phải thì kéo biên phải.
      if (z.x + z.w <= lb.cx + 1) left = Math.max(left, z.x + z.w + 2);
      else right = Math.min(right, z.x - 2);
    }
    const r = Math.min(VR6.badgeMaxR, (right - left) / 2);
    if (r < VR6.badgeMinR) return null;
    return { doi: lb.doi, cx: (left + right) / 2, cy: lb.cy, r };
  });
}

const CAN = ['Canh', 'Tân', 'Nhâm', 'Quý', 'Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ'];
const CHI = ['Thân', 'Dậu', 'Tuất', 'Hợi', 'Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi'];
/** Tên năm âm lịch (vd 2026 → Bính Ngọ). */
export const tenNamAm = (y: number) => `${CAN[y % 10]} ${CHI[y % 12]}`;

export interface ThongTinChuThich { nguoiLap?: string; nguoiThuThap?: string; ngay?: Date }
export interface DongChuThich { text: string; color: string; swatch?: string; title?: boolean }

/** Nội dung ô chú thích: ngày dương + âm, người lập, số liệu, chú giải màu. */
export function noiDungChuThich(members: Member[], info: ThongTinChuThich = {}): DongChuThich[] {
  const d = info.ngay ?? new Date();
  const am = solarToLunar(d.getDate(), d.getMonth() + 1, d.getFullYear());
  const st = computeDataStats(members);
  const dinh = members.filter((m) => m.vai_tro === 'xuat_dinh').length;
  const dau = members.filter((m) => m.vai_tro === 'vo_dau').length;
  const gai = members.filter((m) => m.vai_tro === 'con_gai').length;
  const c = VR6.legendText;
  const out: DongChuThich[] = [{ text: 'CHÚ THÍCH', color: '#b71c1c', title: true }];
  out.push({
    text: `In ngày ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}, tức ${am.day}/${am.month}${am.leap ? ' nhuận' : ''} năm ${tenNamAm(am.year)}`,
    color: c,
  });
  const lap = info.nguoiLap?.trim(), thu = info.nguoiThuThap?.trim();
  if (lap) out.push({ text: `Người lập gia phả: ${lap}`, color: c });
  if (thu) out.push({ text: `Người thu thập thông tin: ${thu}`, color: c });
  out.push({ text: `Tổng số người: ${st.total} · Đã mất: ${st.dead}${st.martyrs ? ` · Liệt sỹ: ${st.martyrs}` : ''}`, color: c });
  out.push({ text: 'Năm sinh, năm mất ghi theo dương lịch; ngày giỗ ghi theo âm lịch', color: c });
  out.push({ text: `Chữ đỏ: con trai (suất đinh) — ${dinh} người`, color: VR6.textSon, swatch: VR6.textSon });
  out.push({ text: `Chữ đen: con dâu — ${dau} người`, color: VR6.textWife, swatch: VR6.textWife });
  out.push({ text: `Chữ xanh: con gái — ${gai} người`, color: VR6.textDaughter, swatch: VR6.textDaughter });
  return out;
}

export interface ChoChuThich extends Rect { scale: number }
/** Cỡ ô chú thích ở tỉ lệ 1 (mm). */
export const CHU_THICH = { w: 330, pad: 10, title: 9, line: 6.2, step: 1.7 } as const;
export const chieuCaoChuThich = (lines: DongChuThich[], s: number) =>
  (CHU_THICH.pad * 2 + lines.reduce((h, l, i) => h + (l.title ? CHU_THICH.title : CHU_THICH.line) * (i === lines.length - 1 ? 1.1 : CHU_THICH.step), 0)) * s;

/**
 * Tìm chỗ trống cho ô chú thích, quét từ góc dưới phải sang trái rồi lên
 * trên, sau đó góc dưới trái. Không có chỗ ở tỉ lệ 1 thì thử 0,85 và 0,7.
 * Không có chỗ nào thì trả null (vẽ dòng chân trang như bản cũ).
 */
export function timChoChuThich(layout: RowLayout, lines: DongChuThich[], khungCoSanChu: boolean, cam: Rect[] = []): ChoChuThich | null {
  const dung = [...vungDaDung(layout, khungCoSanChu), ...cam].map((z) => ({ x: z.x - 6, y: z.y - 6, w: z.w + 12, h: z.h + 12 }));
  // Trong mép viền hoa văn (ảnh khung) 6mm; đáy chừa thêm cho dòng chân trang giữa khổ.
  const x0 = VIEN_HOA_VAN_MM + 6, x1 = POSTER_MM.w - VIEN_HOA_VAN_MM - 6;
  const yMax = POSTER_MM.h - VIEN_HOA_VAN_MM - 6;
  const yMin = POSTER_ZONES.titleH;
  // Ưu tiên nửa dưới khổ (như bản mẫu: góc dưới phải), thu nhỏ dần trước khi
  // chịu đặt lên cao; nửa dưới không có chỗ mới quét cả khổ.
  const thu = (s: number, yTop: number, phai: boolean, tuTren = false): ChoChuThich | null => {
    const w = CHU_THICH.w * s, h = chieuCaoChuThich(lines, s);
    const ys: number[] = [];
    for (let y = yMax - h; y >= yTop; y -= 10) ys.push(y);
    if (tuTren) ys.reverse();
    for (const y of ys) {
      if (phai) {
        for (let x = x1 - w; x >= POSTER_MM.w / 2; x -= 10) {
          const r = { x, y, w, h };
          if (!dung.some((z) => cat(r, z))) return { ...r, scale: s };
        }
      } else {
        for (let x = x0; x + w <= POSTER_MM.w / 2; x += 10) {
          const r = { x, y, w, h };
          if (!dung.some((z) => cat(r, z))) return { ...r, scale: s };
        }
      }
    }
    return null;
  };
  // Nửa dưới không có chỗ thì quét từ trên xuống (góc trên phải, dưới rồng).
  for (const [yTop, tuTren] of [[POSTER_MM.h * 0.6, false], [yMin, true]] as const)
    for (const s of [1, 0.85, 0.7])
      for (const phai of [true, false]) {
        const r = thu(s, yTop, phai, tuTren);
        if (r) return r;
      }
  return null;
}

// ---------- "ĐÃ MẤT" cho người đã mất chưa có năm mất (anh Hán 25/12) ----------
// Chỉ người trang_thai = 'da_mat' và ngày mất không có năm. Người còn sống
// hoặc chưa rõ (trang_thai khác 'da_mat') giữ nguyên. Không sửa dữ liệu gốc;
// chỉ đổi chữ trên kiểu in Vr6. Hai kiểu in cũ và cây online không đổi.
const namCua = (v: unknown) => String(v ?? '').match(/\b(1[6-9]\d{2}|20\d{2})\b/)?.[1] ?? '';
/** Mốc giữ chỗ một dòng cho người không có năm sinh, năm mất lẫn ngày giỗ. */
const MOC_GIU_CHO = '01/01';
export type KieuDaMat = 'co_nam_sinh' | 'co_gio' | 'khong_co_gi';

export function nguoiDaMatChuaCoNam(members: Member[]): Map<string, KieuDaMat> {
  const out = new Map<string, KieuDaMat>();
  for (const m of members) {
    if (m.trang_thai !== 'da_mat' || namCua(m.ngay_mat)) continue;
    const gio = /(\d{1,2})\s*[/.-]\s*(\d{1,2})/.test(String(m.ngay_gio_am ?? ''));
    out.set(m.id, namCua(m.nam_sinh) ? 'co_nam_sinh' : gio ? 'co_gio' : 'khong_co_gi');
  }
  return out;
}

/** Bản sao để xếp chỗ: người không có gì được giữ chỗ một dòng (để in "Đã mất"). */
export function thanhVienDeXep(members: Member[], daMat: Map<string, KieuDaMat>): Member[] {
  return members.map((m) => (daMat.get(m.id) === 'khong_co_gi' ? { ...m, ngay_gio_am: MOC_GIU_CHO } : m));
}

/** Đổi chữ dòng năm trong layout: "1937 –" → "1937 – Đã mất", "24/01" → "Giỗ 24/01" (chữ thường để dấu không chạm dòng trên). */
export function apDungDaMat(layout: RowLayout, daMat: Map<string, KieuDaMat>): void {
  for (const box of layout.boxes)
    for (const l of box.textLines) {
      if (l.kind !== 'life') continue;
      const k = daMat.get(l.memberId);
      if (!k) continue;
      if (k === 'co_nam_sinh' && /–\s*$/.test(l.text)) l.text = `${l.text} Đã mất`;
      // Anh Hán 25/12 "mất thì Giỗ + ngày mất. ko cần chữ Đã mất".
      else if (k === 'co_gio' && /^\d{2}\/\d{2}$/.test(l.text)) l.text = `Giỗ ${l.text}`;
      else if (k === 'khong_co_gi' && l.text === MOC_GIU_CHO) l.text = "Đã mất";
    }
}

// ---------- Ô ngang cho suất đinh còn sống (anh Hán 25/12: "ưu tiên theo chỗ trống") ----------
// Khổ 240cm không đủ ô ngang cho mọi suất đinh còn sống, nên mỗi đời (đời
// 5–6, đời 1–4 vốn đã ô ngang, từ đời 7 để dọc hết) cho ô ngang lần lượt theo thứ tự ưu tiên:
// người có con → người có vợ → người sinh trước → thứ tự anh em; thêm tới
// khi hàng hết chỗ (vẫn vừa khổ, không chồng ô). Còn lại giữ ô dọc.
// Anh Hán 25/12 "từ đời 7 để dọc hết em nhé": ô ngang chỉ cho đời 5–6.
export const DOI_NGANG = { tu: 5, den: 6 } as const;

export function thuTuUuTienNgang(members: Member[]): Member[] {
  const coCon = new Set(members.map((m) => m.id_bo).filter(Boolean) as string[]);
  const coVo = new Set(members.filter((m) => m.vai_tro === 'vo_dau' && m.id_chong).map((m) => m.id_chong as string));
  const nam = (m: Member) => Number(namCua(m.nam_sinh)) || 9999;
  return members
    .filter((m) => m.vai_tro === 'xuat_dinh' && m.trang_thai === 'con_song' && m.doi >= DOI_NGANG.tu && m.doi <= DOI_NGANG.den)
    .sort((a, b) =>
      a.doi - b.doi
      || Number(coCon.has(b.id)) - Number(coCon.has(a.id))
      || Number(coVo.has(b.id)) - Number(coVo.has(a.id))
      || nam(a) - nam(b)
      || a.thu_tu - b.thu_tu);
}

// themLan 3 (anh Hán 25/12: "đời 5 khoảng trống rộng vậy lại để dọc"): với 2,
// ô ngang đời 5 làm khe đời 6–7 thêm 3 làn nên bị loại dù hàng còn chỗ.
export const LINE_GON = { themLan: 3, themLech: 25 } as const;

export function chonONgang(members: Member[], o: RowLayoutOptions): Set<string> {
  const uuTien = thuTuUuTienNgang(members);
  const chon = new Set<string>();
  // Ô ngang làm hàng rộng ra, con bị đẩy xa cha thì line phải đi vòng, nhiều
  // làn và rối (anh Hán: line phải gọn như mẫu). Chỉ nhận ô ngang khi mỗi
  // khe đời thêm tối đa LINE_GON.themLan làn và con lệch cha thêm tối đa
  // LINE_GON.themLech mm (trung bình) so với khi chưa có ô ngang.
  const goc = layoutRowPoster(members, { ...o, stretch: false });
  const ok = (ids: Set<string>) => {
    const l = layoutRowPoster(members, { ...o, stretch: false, wideIds: ids });
    if (!l.fits || boxesOverlap(l)) return false;
    for (const [g, n] of Object.entries(l.tiersByGap)) if (n > (goc.tiersByGap[+g] ?? 0) + LINE_GON.themLan) return false;
    for (const [d, v] of Object.entries(l.deviation)) if (v.avg > (goc.deviation[+d]?.avg ?? 0) + LINE_GON.themLech) return false;
    return true;
  };
  for (const doi of [...new Set(uuTien.map((m) => m.doi))]) {
    const ds = uuTien.filter((m) => m.doi === doi).map((m) => m.id);
    const thu = (k: number) => new Set([...chon, ...ds.slice(0, k)]);
    let lo = 0, hi = ds.length;
    if (ok(thu(hi))) lo = hi;
    else while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (ok(thu(mid))) lo = mid; else hi = mid; }
    ds.slice(0, lo).forEach((id) => chon.add(id));
    // Người sau chỗ vướng vẫn có thể vừa (vướng do một ô cụ thể): thử từng người.
    for (const id of ds.slice(lo + 1)) {
      const t = new Set([...chon, id]);
      if (ok(t)) chon.add(id);
    }
  }
  return chon;
}

/** Xếp chỗ đầy đủ cho kiểu in mới (members đã qua membersForPrint). */
export function xepBanInVr6(members: Member[]): { layout: RowLayout; daMat: Map<string, KieuDaMat>; oNgang: Set<string> } {
  const daMat = nguoiDaMatChuaCoNam(members);
  const mx = thanhVienDeXep(members, daMat);
  const oMax = chonTuyChonVr6(mx);
  // Ô ngang cần thêm chỗ, nên hạ bớt phần phóng chữ, nhưng chữ nhỏ nhất
  // không nhỏ hơn bản in hàng ngang cũ (cỡ chữ tỉ lệ thuận với textScale).
  const capCu = layoutRowPoster(mx, chooseRowOptions(mx)).minMainCap;
  const capMax = layoutRowPoster(mx, { ...oMax, stretch: false }).minMainCap;
  const tMax = oMax.textScale ?? 1;
  const tGiu = Math.max(1, Math.ceil(tMax * (capCu / capMax) * 100 + 1) / 100);
  const o = { ...oMax, textScale: Math.min(tMax, tGiu) };
  const oNgang = chonONgang(mx, o);
  // Chọn xong ô ngang thì phóng chữ trở lại hết mức còn vừa khổ, không chồng ô,
  // và line không rối hơn lúc chọn (số làn mỗi khe, độ lệch con–cha). Số làn
  // nhảy thất thường theo cỡ chữ (25/12: có cỡ khe đời 6–7 vọt 11 → 23 làn),
  // nên dò từ cỡ lớn xuống từng bước nhỏ, không chia đôi.
  const lChon = layoutRowPoster(mx, { ...o, stretch: false, wideIds: oNgang });
  const vua = (t: number) => {
    const l = layoutRowPoster(mx, { ...o, textScale: t, stretch: false, wideIds: oNgang });
    if (!l.fits || boxesOverlap(l)) return false;
    for (const [g, n] of Object.entries(l.tiersByGap)) if (n > (lChon.tiersByGap[+g] ?? 0) + 1) return false;
    for (const [d, v] of Object.entries(l.deviation)) if (v.avg > (lChon.deviation[+d]?.avg ?? 0) + 10) return false;
    return true;
  };
  const lo0 = o.textScale ?? 1;
  let lo = lo0;
  for (let t = Math.floor(tMax * 100) / 100; t > lo0 + 0.005; t = Math.round((t - 0.02) * 100) / 100) {
    if (vua(t)) { lo = t; break; }
  }
  const layout = layoutRowPoster(mx, { ...o, textScale: Math.floor(lo * 100) / 100, wideIds: oNgang });
  apDungDaMat(layout, daMat);
  return { layout, daMat, oNgang };
}

// ---------- Đường nối gọn như bản mẫu (anh Hán 25/12: "của họ gọn thế này") ----------
// Bản cũ: thanh ngang của mỗi nhà nằm ở làn riêng giữa hai đời và thả từng
// đoạn dọc dài xuống từng con, nên khe đời dày đặc đoạn dọc. Kiểu mẫu: một
// "lược" ngắn sát ngay trên đầu các ô con (chỉ từ con đầu tới con cuối), một
// đường dọc duy nhất từ giữa lược lên làn riêng, rẽ ngang về đúng cột cha
// rồi lên đáy ô cha. Cha ở ngay trên nhóm con thì một đường dọc thẳng.
// Giữ đúng thứ tự làn của layout (chỉ dời cả khối làn lên một chút cho lược
// có chỗ), nên các nhà không đè nhau thêm chỗ nào so với bản cũ.
export interface DoanLine { x1: number; y1: number; x2: number; y2: number }
export const LUOC = { cachNocCon: 2.5, toiThieuTuLan: 3.5, doiLanToiDa: 4, canhDayCha: 6 } as const;

export function diLaiLine(layout: RowLayout): DoanLine[][] {
  const doiLan = new Map<number, number>();
  for (const l of layout.lines) {
    const top = l.segments[0]?.y1 ?? l.busY;
    const du = l.busY - (top + LUOC.canhDayCha);
    doiLan.set(l.gapDoi, Math.min(doiLan.get(l.gapDoi) ?? LUOC.doiLanToiDa, Math.max(0, du)));
  }
  return layout.lines.map((l) => {
    if (!l.segments.length || !l.childDropXs.length) return l.segments;
    const top = l.segments[0].y1;
    const childTop = Math.max(...l.segments.map((s) => Math.max(s.y1, s.y2)));
    const lan = l.busY - (doiLan.get(l.gapDoi) ?? 0);
    const luocY = Math.min(childTop - 1.2, Math.max(childTop - LUOC.cachNocCon, lan + LUOC.toiThieuTuLan));
    if (luocY - lan < 1.5) return l.segments; // khe quá chật: giữ cách đi cũ cho nhà này
    const x0 = Math.min(...l.childDropXs), x1 = Math.max(...l.childDropXs);
    const px = l.parentDropX;
    const out: DoanLine[] = [];
    if (px >= x0 - 0.01 && px <= x1 + 0.01) {
      out.push({ x1: px, y1: top, x2: px, y2: luocY });
    } else {
      const xt = (x0 + x1) / 2;
      out.push({ x1: px, y1: top, x2: px, y2: lan }, { x1: px, y1: lan, x2: xt, y2: lan }, { x1: xt, y1: lan, x2: xt, y2: luocY });
    }
    if (x1 - x0 > 0.01) out.push({ x1: x0, y1: luocY, x2: x1, y2: luocY });
    for (const x of l.childDropXs) out.push({ x1: x, y1: luocY, x2: x, y2: childTop });
    return out;
  });
}
