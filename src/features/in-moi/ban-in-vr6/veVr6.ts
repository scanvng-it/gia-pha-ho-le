// Vẽ "Bản in Vr6" (kiểu in mới). Cách xếp chữ trong ô giống bản in hàng
// ngang (posterRowDraw) để chữ không tràn ô; chỉ khác nét/màu ô và line,
// huy hiệu đời, ô chú thích. Hàm vẽ dùng chung cho canvas trình duyệt và
// máy ghi PDF vector (pdfVector.ts), không gọi API riêng của canvas.
import type { Member } from '../../../types/genealogy';
import { POSTER_MM, PAD_MM, textWidthMm } from '../../../utils/posterLayout';
import { ROW_GAPS, type RowLayout } from '../../../utils/posterRowLayout';
import { POSTER_FONTS } from '../../../utils/posterFonts';
import { drawGenLabel, drawPosterTitle, type PosterTextSettings } from '../../../utils/posterDraw';
import {
  VR6, CHU_THICH, noiDungChuThich, timChoChuThich, xepHuyHieu, diLaiLine,
  type ThongTinChuThich, type ChoChuThich, type HuyHieuDoi,
} from './kieuVr6';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Ctx = any;

export interface KetQuaVeVr6 { huyHieu: (HuyHieuDoi | null)[]; chuThich: ChoChuThich | null }

export function veBanInVr6(
  ctx: Ctx,
  layout: RowLayout,
  members: Member[],
  frameImg: unknown | null,
  text: PosterTextSettings & ThongTinChuThich,
): KetQuaVeVr6 {
  const fontSpec = POSTER_FONTS[layout.font];
  const khung = !!text.khungCoSanChu;
  ctx.fillStyle = '#f7ead0';
  ctx.fillRect(0, 0, POSTER_MM.w, POSTER_MM.h);
  if (frameImg) ctx.drawImage(frameImg, 0, 0, POSTER_MM.w, POSTER_MM.h);
  drawPosterTitle(ctx, members, text);
  const mmFont = (weight: number, mm: number, family = fontSpec.family) => {
    ctx.font = `${weight} ${mm}px "${family}", "Be Vietnam Pro", sans-serif`;
  };

  // Line: gấp khúc vuông góc như bản cũ, nét dày hơn để nhìn xa vẫn rõ.
  ctx.lineCap = 'square';
  const duongMoi = diLaiLine(layout);
  for (const [li, line] of layout.lines.entries()) {
    ctx.beginPath();
    for (const seg of duongMoi[li]) {
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
    }
    ctx.lineWidth = line.motherLink ? ROW_GAPS.lineWidth : VR6.lineWidth;
    ctx.strokeStyle = line.color;
    ctx.setLineDash(line.motherLink ? [4, 3] : []);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  const byId = new Map(members.map((m) => [m.id, m]));
  for (const box of layout.boxes) {
    ctx.fillStyle = VR6.boxFill;
    ctx.strokeStyle = VR6.boxStroke;
    ctx.lineWidth = box.doi <= 4 ? VR6.boxStrokeEarly : VR6.boxStrokeLate;
    ctx.beginPath();
    ctx.rect(box.x, box.y, box.w, box.h);
    ctx.fill();
    ctx.stroke();
    const personLines = box.persons.map((person) => {
      const ids = new Set([person.member.id, ...person.wives.map((w) => w.id)]);
      return box.textLines.filter((l) => ids.has(l.memberId));
    });
    const natural = personLines.map(
      (lines) => 4 + lines.reduce((s, l) => s + (l.lineHeightMm ?? l.fontMm * 1.25) + l.gapBeforeMm, 0),
    );
    const naturalTotal = natural.reduce((a, b) => a + b, 0) + (box.persons.length - 1) * 2;
    const slotScale = box.kind === 'block' && naturalTotal > 0 ? box.h / naturalTotal : 1;
    const slotTops: number[] = [];
    const slotHeights: number[] = [];
    let acc = box.y;
    natural.forEach((h, i) => {
      if (i > 0) acc += 2 * slotScale;
      slotTops.push(acc);
      slotHeights.push(h * slotScale);
      acc += h * slotScale;
    });
    if (box.kind === 'block') {
      ctx.strokeStyle = VR6.divider;
      ctx.lineWidth = 0.4;
      for (let i = 1; i < slotTops.length; i++) {
        const y = slotTops[i] - 1 * slotScale;
        ctx.beginPath();
        ctx.moveTo(box.x + 1, y);
        ctx.lineTo(box.x + box.w - 1, y);
        ctx.stroke();
      }
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const drawLines = (lines: typeof box.textLines, top: number, slotH: number) => {
      const totalH = lines.reduce((sum, l) => sum + (l.lineHeightMm ?? l.fontMm * 1.25) + l.gapBeforeMm, 0);
      let cursor = top + Math.max(2, (slotH - totalH) / 2);
      for (const line of lines) {
        cursor += line.gapBeforeMm;
        const person = byId.get(line.memberId);
        const color =
          line.kind === 'placeholder' || line.kind === 'martyr' ? VR6.textSon
          : line.kind === 'wife' || line.kind === 'note' ? VR6.textWife
          : person?.vai_tro === 'con_gai' ? VR6.textDaughter
          : line.kind === 'life' && person?.vai_tro === 'vo_dau' ? VR6.textWife
          : VR6.textSon;
        // Chữ dài hơn ô (vd dòng "ĐÃ MẤT" thêm vào) thì thu cỡ cho vừa, không tràn viền.
        const innerW = box.w - 2 * PAD_MM;
        const w = textWidthMm(line.text, line.fontMm, { font: layout.font });
        mmFont(fontSpec.weight, w > innerW ? line.fontMm * (innerW / w) : line.fontMm);
        ctx.fillStyle = color;
        ctx.fillText(line.text, box.x + box.w / 2, cursor + line.fontMm * fontSpec.capHeightEm + line.fontMm * 0.12);
        cursor += line.lineHeightMm ?? line.fontMm * 1.25;
      }
    };
    if (box.kind === 'block') personLines.forEach((lines, i) => drawLines(lines, slotTops[i], slotHeights[i]));
    else drawLines(box.textLines, box.y, box.h);
    ctx.textAlign = 'left';
  }

  // Huy hiệu đời: tròn đỏ viền vàng, chữ "ĐỜI" nhỏ trên số đời to.
  const huyHieu = xepHuyHieu(layout, khung);
  layout.labels.forEach((lb, i) => {
    const b = huyHieu[i];
    if (!b) { drawGenLabel(ctx, lb); return; }
    ctx.fillStyle = VR6.badgeRing;
    ctx.beginPath(); ctx.arc(b.cx, b.cy, b.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = VR6.badgeFill;
    ctx.beginPath(); ctx.arc(b.cx, b.cy, b.r * 0.9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = VR6.badgeText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    mmFont(600, b.r * 0.42, VR6.uiFamily);
    ctx.fillText('ĐỜI', b.cx, b.cy - b.r * 0.22);
    mmFont(600, b.r * 0.95, VR6.uiFamily);
    ctx.fillText(String(b.doi), b.cx, b.cy + b.r * 0.62);
  });

  // Ô chú thích ở chỗ trống; không có chỗ thì dòng chân trang như bản cũ.
  const lines = noiDungChuThich(members, text);
  const cam = huyHieu.filter((b): b is HuyHieuDoi => !!b).map((b) => ({ x: b.cx - b.r, y: b.cy - b.r, w: 2 * b.r, h: 2 * b.r }));
  const cho = timChoChuThich(layout, lines, khung, cam);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  if (cho) {
    const s = cho.scale;
    ctx.fillStyle = VR6.legendFill;
    ctx.strokeStyle = VR6.legendStroke;
    ctx.lineWidth = 1 * s;
    ctx.beginPath(); ctx.rect(cho.x, cho.y, cho.w, cho.h); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = VR6.legendRing;
    ctx.lineWidth = 0.5 * s;
    ctx.beginPath(); ctx.rect(cho.x + 2.5 * s, cho.y + 2.5 * s, cho.w - 5 * s, cho.h - 5 * s); ctx.stroke();
    let y = cho.y + CHU_THICH.pad * s;
    const x = cho.x + CHU_THICH.pad * s;
    for (const l of lines) {
      const fs = (l.title ? CHU_THICH.title : CHU_THICH.line) * s;
      const base = y + fs * 0.85;
      ctx.fillStyle = l.color;
      if (l.swatch) {
        ctx.fillRect(x, base - fs * 0.7, fs * 1.3, fs * 0.7);
        mmFont(600, fs, VR6.uiFamily);
        ctx.fillText(l.text, x + fs * 1.9, base);
      } else {
        mmFont(600, fs, VR6.uiFamily);
        ctx.fillText(l.text, x, base);
      }
      y += fs * CHU_THICH.step;
    }
  }
  mmFont(600, cho ? 4.5 : 5.5, VR6.uiFamily);
  ctx.fillStyle = '#57534e';
  ctx.textAlign = 'center';
  const d = text.ngay ?? new Date();
  ctx.fillText(
    `Khổ 120×240 cm • ${members.length} người • In ngày ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`,
    POSTER_MM.w / 2,
    POSTER_MM.h - 38,
  );
  ctx.textAlign = 'left';
  return { huyHieu, chuThich: cho };
}
