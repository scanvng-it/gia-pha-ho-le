// PDF vector khổ thật 1200×2400mm cho "Bản in Vr6" (kiểu in mới).
// PdfCtx nhận đúng các lệnh vẽ canvas mà veVr6/posterDraw dùng và ghi thành
// lệnh vẽ PDF: chữ, ô, line, huy hiệu là nét vector (phóng to bao nhiêu cũng
// sắc), chỉ ảnh khung là ảnh. Font Barlow (public/fonts) nhúng nguyên file
// để tiệm in không bị lỗi dấu tiếng Việt.
// Không thêm gói npm; không phụ thuộc trình duyệt để test chạy bằng Node.

// ---------- Đọc font TrueType ----------
export interface TtfFont {
  bytes: Uint8Array;
  unitsPerEm: number;
  ascender: number;
  descender: number;
  capHeight: number;
  numGlyphs: number;
  advances: number[];
  cmap: Map<number, number>;
  name: string;
}

export function docTtf(bytes: Uint8Array, name: string): TtfFont {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = dv.getUint16(4);
  const tables: Record<string, number> = {};
  for (let i = 0; i < n; i++) {
    const p = 12 + i * 16;
    const tag = String.fromCharCode(bytes[p], bytes[p + 1], bytes[p + 2], bytes[p + 3]);
    tables[tag] = dv.getUint32(p + 8);
  }
  for (const t of ['head', 'hhea', 'hmtx', 'maxp', 'cmap']) if (tables[t] === undefined) throw new Error(`Font thiếu bảng ${t}`);
  const unitsPerEm = dv.getUint16(tables.head + 18);
  const ascender = dv.getInt16(tables.hhea + 4);
  const descender = dv.getInt16(tables.hhea + 6);
  const nHm = dv.getUint16(tables.hhea + 34);
  const numGlyphs = dv.getUint16(tables.maxp + 4);
  const advances: number[] = [];
  let last = 0;
  for (let g = 0; g < numGlyphs; g++) {
    if (g < nHm) last = dv.getUint16(tables.hmtx + g * 4);
    advances.push(last);
  }
  let capHeight = Math.round(ascender * 0.7);
  if (tables['OS/2'] !== undefined && dv.getUint16(tables['OS/2']) >= 2) capHeight = dv.getInt16(tables['OS/2'] + 88);
  const cmap = new Map<number, number>();
  const c0 = tables.cmap;
  const nSub = dv.getUint16(c0 + 2);
  let best = -1, bestFmt = 0;
  for (let i = 0; i < nSub; i++) {
    const pid = dv.getUint16(c0 + 4 + i * 8), eid = dv.getUint16(c0 + 6 + i * 8);
    const off = c0 + dv.getUint32(c0 + 8 + i * 8);
    const fmt = dv.getUint16(off);
    if (pid === 3 && eid === 10 && fmt === 12) { best = off; bestFmt = 12; break; }
    if (((pid === 3 && eid === 1) || pid === 0) && fmt === 4 && bestFmt !== 12) { best = off; bestFmt = 4; }
  }
  if (best < 0) throw new Error('Font không có bảng mã Unicode');
  if (bestFmt === 4) {
    const segX2 = dv.getUint16(best + 6);
    const ends = best + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
    for (let s = 0; s < segX2 / 2; s++) {
      const end = dv.getUint16(ends + s * 2), start = dv.getUint16(starts + s * 2);
      const delta = dv.getInt16(deltas + s * 2), ro = dv.getUint16(ranges + s * 2);
      for (let c = start; c <= end && c !== 0xffff; c++) {
        let g: number;
        if (ro === 0) g = (c + delta) & 0xffff;
        else {
          const gp = ranges + s * 2 + ro + (c - start) * 2;
          g = dv.getUint16(gp);
          if (g !== 0) g = (g + delta) & 0xffff;
        }
        if (g) cmap.set(c, g);
      }
    }
  } else {
    const nG = dv.getUint32(best + 12);
    for (let i = 0; i < nG; i++) {
      const p = best + 16 + i * 12;
      const sc = dv.getUint32(p), ec = dv.getUint32(p + 4), sg = dv.getUint32(p + 8);
      for (let c = sc; c <= ec; c++) cmap.set(c, sg + c - sc);
    }
  }
  return { bytes, unitsPerEm, ascender, descender, capHeight, numGlyphs, advances, cmap, name };
}

// ---------- Ghi PDF ----------
const MM_PT = 72 / 25.4;
const num = (v: number) => (Math.abs(v) < 1e-6 ? '0' : String(Math.round(v * 1000) / 1000));
const te = new TextEncoder();

function mau(c: string): [number, number, number] {
  const s = String(c).trim().toLowerCase();
  if (s === 'white') return [1, 1, 1];
  if (s === 'black') return [0, 0, 0];
  let m = /^#([0-9a-f]{3})$/.exec(s);
  if (m) return [0, 1, 2].map((i) => parseInt(m![1][i] + m![1][i], 16) / 255) as [number, number, number];
  m = /^#([0-9a-f]{6})/.exec(s);
  if (m) return [0, 2, 4].map((i) => parseInt(m![1].slice(i, i + 2), 16) / 255) as [number, number, number];
  const r = /rgba?\(([^)]+)\)/.exec(s);
  if (r) { const p = r[1].split(',').map((x) => parseFloat(x)); return [p[0] / 255, p[1] / 255, p[2] / 255]; }
  return [0, 0, 0];
}

export interface AnhJpeg { jpeg: Uint8Array; width: number; height: number }

interface FontDung { font: TtfFont; key: string; dung: Set<number> }

/**
 * Bút vẽ ghi PDF. Đơn vị là mm, gốc góc trên trái, trục y hướng xuống như
 * canvas. Chỉ hỗ trợ các lệnh bản in dùng (không có xoay/biến đổi).
 */
export class PdfCtx {
  fillStyle = '#000000';
  strokeStyle = '#000000';
  lineWidth = 1;
  lineCap = 'butt';
  font = '10px sans-serif';
  textAlign = 'start';
  textBaseline = 'alphabetic';
  private out: string[] = [];
  private path: string[] = [];
  private dash = '[] 0 d';
  private stack: Array<Record<string, unknown>> = [];
  private fonts = new Map<string, FontDung>();
  readonly images: AnhJpeg[] = [];
  readonly wMm: number;
  readonly hMm: number;
  private fontByFamily: Record<string, TtfFont>;
  private fallbackFamily: string;
  constructor(wMm: number, hMm: number, fontByFamily: Record<string, TtfFont>, fallbackFamily: string, contentScale = 1) {
    this.wMm = wMm;
    this.hMm = hMm;
    this.fontByFamily = fontByFamily;
    this.fallbackFamily = fallbackFamily;
    // Có thể xuất bản 50% (60×120cm) nhưng vẫn dùng nguyên bố cục 120×240.
    // Kích thước trang là wMm/hMm; hệ số chỉ thu nội dung vào trang đó.
    const s = MM_PT * contentScale;
    this.out.push(`${num(s)} 0 0 ${num(-s)} 0 ${num(hMm * MM_PT)} cm`);
  }
  save() { this.stack.push({ f: this.fillStyle, s: this.strokeStyle, w: this.lineWidth, font: this.font, a: this.textAlign, b: this.textBaseline, d: this.dash }); }
  restore() {
    const t = this.stack.pop(); if (!t) return;
    this.fillStyle = t.f as string; this.strokeStyle = t.s as string; this.lineWidth = t.w as number;
    this.font = t.font as string; this.textAlign = t.a as string; this.textBaseline = t.b as string; this.dash = t.d as string;
  }
  scale() { /* đã vẽ theo mm */ }
  translate() { /* không dùng */ }
  setLineDash(d: number[]) { this.dash = `[${d.map(num).join(' ')}] 0 d`; }
  beginPath() { this.path = []; }
  moveTo(x: number, y: number) { this.path.push(`${num(x)} ${num(y)} m`); }
  lineTo(x: number, y: number) { this.path.push(`${num(x)} ${num(y)} l`); }
  arcTo(x1: number, y1: number) { this.path.push(`${num(x1)} ${num(y1)} l`); }
  closePath() { this.path.push('h'); }
  rect(x: number, y: number, w: number, h: number) { this.path.push(`${num(x)} ${num(y)} ${num(w)} ${num(h)} re`); }
  arc(cx: number, cy: number, r: number) {
    const k = 0.5523 * r;
    this.path.push(
      `${num(cx + r)} ${num(cy)} m`,
      `${num(cx + r)} ${num(cy + k)} ${num(cx + k)} ${num(cy + r)} ${num(cx)} ${num(cy + r)} c`,
      `${num(cx - k)} ${num(cy + r)} ${num(cx - r)} ${num(cy + k)} ${num(cx - r)} ${num(cy)} c`,
      `${num(cx - r)} ${num(cy - k)} ${num(cx - k)} ${num(cy - r)} ${num(cx)} ${num(cy - r)} c`,
      `${num(cx + k)} ${num(cy - r)} ${num(cx + r)} ${num(cy - k)} ${num(cx + r)} ${num(cy)} c`,
      'h',
    );
  }
  fill() {
    if (!this.path.length) return;
    const [r, g, b] = mau(this.fillStyle);
    this.out.push(`${num(r)} ${num(g)} ${num(b)} rg`, ...this.path, 'f');
  }
  stroke() {
    if (!this.path.length) return;
    const [r, g, b] = mau(this.strokeStyle);
    const cap = this.lineCap === 'square' ? 2 : this.lineCap === 'round' ? 1 : 0;
    this.out.push(`${num(r)} ${num(g)} ${num(b)} RG ${num(this.lineWidth)} w ${cap} J ${this.dash}`, ...this.path, 'S');
  }
  fillRect(x: number, y: number, w: number, h: number) { this.beginPath(); this.rect(x, y, w, h); this.fill(); this.path = []; }
  /** img phải là AnhJpeg (đã đổi ảnh khung sang JPEG trước khi vẽ). */
  drawImage(img: unknown, x: number, y: number, w: number, h: number) {
    const a = img as AnhJpeg;
    if (!a || !(a.jpeg instanceof Uint8Array)) return;
    let i = this.images.indexOf(a);
    if (i < 0) { this.images.push(a); i = this.images.length - 1; }
    this.out.push(`q ${num(w)} 0 0 ${num(-h)} ${num(x)} ${num(y + h)} cm /Im${i + 1} Do Q`);
  }
  private chonFont(): { f: FontDung; size: number } {
    const m = /([\d.]+)px\s+"?([^",]+)"?/.exec(this.font);
    const size = m ? parseFloat(m[1]) : 10;
    const fam = m ? m[2].trim() : this.fallbackFamily;
    const famKey = this.fontByFamily[fam] ? fam : this.fallbackFamily;
    let f = this.fonts.get(famKey);
    if (!f) { f = { font: this.fontByFamily[famKey], key: `F${this.fonts.size + 1}`, dung: new Set() }; this.fonts.set(famKey, f); }
    return { f, size };
  }
  private glyphs(f: FontDung, text: string) {
    const ids: number[] = [];
    for (const ch of text.normalize('NFC')) ids.push(f.font.cmap.get(ch.codePointAt(0)!) ?? 0);
    return ids;
  }
  measureText(text: string) {
    const { f, size } = this.chonFont();
    const w = this.glyphs(f, text).reduce((s, g) => s + f.font.advances[g], 0);
    return { width: (w / f.font.unitsPerEm) * size };
  }
  fillText(text: string, x: number, y: number) {
    const { f, size } = this.chonFont();
    const ids = this.glyphs(f, text);
    ids.forEach((g) => f.dung.add(g));
    const upm = f.font.unitsPerEm;
    const w = (ids.reduce((s, g) => s + f.font.advances[g], 0) / upm) * size;
    const dx = this.textAlign === 'center' ? -w / 2 : this.textAlign === 'right' || this.textAlign === 'end' ? -w : 0;
    const { ascender: a, descender: d } = f.font;
    const dy = this.textBaseline === 'middle' ? (((a + d) / 2) / upm) * size
      : this.textBaseline === 'top' || this.textBaseline === 'hanging' ? (a / upm) * size
      : this.textBaseline === 'bottom' || this.textBaseline === 'ideographic' ? (d / upm) * size : 0;
    const [r, g, b] = mau(this.fillStyle);
    const hex = ids.map((i) => i.toString(16).padStart(4, '0')).join('');
    this.out.push(`BT ${num(r)} ${num(g)} ${num(b)} rg /${f.key} ${num(size)} Tf 1 0 0 -1 ${num(x + dx)} ${num(y + dy)} Tm <${hex}> Tj ET`);
  }
  noiDung(): string { return this.out.join('\n'); }
  fontDung(): FontDung[] { return [...this.fonts.values()]; }
}

export type NenFn = (b: Uint8Array) => Promise<Uint8Array>;

/** Nén zlib (FlateDecode) bằng CompressionStream của trình duyệt nếu có. */
export async function nenTrinhDuyet(b: Uint8Array): Promise<Uint8Array> {
  const CS = (globalThis as { CompressionStream?: new (f: string) => GenericTransformStream }).CompressionStream;
  if (!CS) return b;
  const stream = new Blob([b as BlobPart]).stream().pipeThrough(new CS('deflate') as unknown as TransformStream<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function toUnicodeCMap(f: FontDung): string {
  const rev = new Map<number, number>();
  for (const [c, g] of f.font.cmap) if (f.dung.has(g) && !rev.has(g)) rev.set(g, c);
  const rows = [...rev].map(([g, c]) => {
    const u = c > 0xffff
      ? (() => { const v = c - 0x10000; return ((0xd800 + (v >> 10)) << 16 | (0xdc00 + (v & 0x3ff))).toString(16).padStart(8, '0'); })()
      : c.toString(16).padStart(4, '0');
    return `<${g.toString(16).padStart(4, '0')}> <${u}>`;
  });
  const chunks: string[] = [];
  for (let i = 0; i < rows.length; i += 100) chunks.push(`${Math.min(100, rows.length - i)} beginbfchar\n${rows.slice(i, i + 100).join('\n')}\nendbfchar`);
  return `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n${chunks.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`;
}

/** Ghép PdfCtx thành file PDF một trang khổ thật. */
export async function ghiPdf(ctx: PdfCtx, nen: NenFn = nenTrinhDuyet, tieuDe = 'Gia pha'): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let pos = 0;
  const push = (b: Uint8Array | string) => { const u = typeof b === 'string' ? te.encode(b) : b; parts.push(u); pos += u.length; };
  const objs: Array<(id: number) => Promise<void>> = [];
  const add = (fn: (id: number) => Promise<void>) => { objs.push(fn); return objs.length; };
  const streamObj = (dict: string, data: Uint8Array) => async (id: number) => {
    offsets[id] = pos;
    push(`${id} 0 obj\n<< ${dict} /Length ${data.length} >>\nstream\n`);
    push(data);
    push('\nendstream\nendobj\n');
  };
  const plainObj = (body: string) => async (id: number) => { offsets[id] = pos; push(`${id} 0 obj\n${body}\nendobj\n`); };

  const content = te.encode(ctx.noiDung());
  const contentZ = await nen(content);
  const contentId = add(streamObj(contentZ === content ? '' : '/Filter /FlateDecode', contentZ));
  const fontRes: string[] = [];
  for (const f of ctx.fontDung()) {
    const fnt = f.font;
    const k = 1000 / fnt.unitsPerEm;
    const ff = await nen(fnt.bytes);
    const fileId = add(streamObj(`${ff === fnt.bytes ? '' : '/Filter /FlateDecode '}/Length1 ${fnt.bytes.length}`, ff));
    const base = fnt.name.replace(/[^A-Za-z0-9-]/g, '');
    const descId = add(plainObj(
      `<< /Type /FontDescriptor /FontName /${base} /Flags 32 /FontBBox [-200 ${Math.round(fnt.descender * k)} 1200 ${Math.round(fnt.ascender * k)}] ` +
      `/ItalicAngle 0 /Ascent ${Math.round(fnt.ascender * k)} /Descent ${Math.round(fnt.descender * k)} /CapHeight ${Math.round(fnt.capHeight * k)} /StemV 80 /FontFile2 ${fileId} 0 R >>`,
    ));
    const ws = [...f.dung].sort((a, b) => a - b).map((g) => `${g} [${Math.round(fnt.advances[g] * k)}]`).join(' ');
    const cidId = add(plainObj(
      `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${base} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> ` +
      `/FontDescriptor ${descId} 0 R /CIDToGIDMap /Identity /DW 500 /W [${ws}] >>`,
    ));
    const tu = te.encode(toUnicodeCMap(f));
    const tuZ = await nen(tu);
    const tuId = add(streamObj(tuZ === tu ? '' : '/Filter /FlateDecode', tuZ));
    const t0 = add(plainObj(
      `<< /Type /Font /Subtype /Type0 /BaseFont /${base} /Encoding /Identity-H /DescendantFonts [${cidId} 0 R] /ToUnicode ${tuId} 0 R >>`,
    ));
    fontRes.push(`/${f.key} ${t0} 0 R`);
  }
  const imgRes: string[] = [];
  ctx.images.forEach((im, i) => {
    const id = add(streamObj(`/Type /XObject /Subtype /Image /Width ${im.width} /Height ${im.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, im.jpeg));
    imgRes.push(`/Im${i + 1} ${id} 0 R`);
  });
  const wPt = num(ctx.wMm * MM_PT), hPt = num(ctx.hMm * MM_PT);
  const pagesId = objs.length + 2;
  const pageId = add(plainObj(
    `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${wPt} ${hPt}] /Contents ${contentId} 0 R ` +
    `/Resources << /Font << ${fontRes.join(' ')} >> /XObject << ${imgRes.join(' ')} >> >> >>`,
  ));
  add(plainObj(`<< /Type /Pages /Kids [${pageId} 0 R] /Count 1 >>`));
  const catalogId = add(plainObj(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`));
  const infoId = add(plainObj(`<< /Title (${tieuDe.replace(/[()\\]/g, '')}) /Producer (Gia pha - ban in Vr6) >>`));

  push('%PDF-1.7\n%\xE2\xE3\xCF\xD3\n');
  for (let i = 0; i < objs.length; i++) await objs[i](i + 1);
  const xref = pos;
  let x = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) x += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  push(x);
  push(`trailer\n<< /Size ${objs.length + 1} /Root ${catalogId} 0 R /Info ${infoId} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const outB = new Uint8Array(pos);
  let o = 0;
  for (const p of parts) { outB.set(p, o); o += p.length; }
  return outB;
}
