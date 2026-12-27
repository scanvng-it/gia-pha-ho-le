// Thẻ "Bản in Vr6" trong mục 5 Kiểu in mới của hộp In ấn. Hai nút:
//  - Tải PDF in (vector, đúng khổ 120×240): file mang ra tiệm in.
//  - Tải ảnh xem trước (JPEG 4800px): gửi Zalo cho họ hàng xem.
// Hai kiểu in 120×240 cũ ở mục 1 không đổi.
import { useState } from 'react';
import { Download, Image as ImageIcon } from 'lucide-react';
import type { AppSettings, Member } from '../../../types/genealogy';
import { checkStatsConsistency, computeDataStats } from '../../../utils/dataRules.mjs';
import { countScopeMembers, downloadBlob, filterMembersForScope, type PrintScope } from '../../../utils/printExport';
import { membersForPrint } from '../../../utils/printVisibility';
import { KHUNG_IN_CO_SAN_CHU, POSTER_MM } from '../../../utils/posterLayout';
import { POSTER_FONTS } from '../../../utils/posterFonts';
import { xepBanInVr6, VR6 } from './kieuVr6';
import { veBanInVr6 } from './veVr6';
import { PdfCtx, docTtf, ghiPdf, type AnhJpeg } from './pdfVector';

interface Props {
  members: Member[];
  settings?: AppSettings;
  scope: PrintScope;
  calligraphyLeft?: string;
  calligraphyRight?: string;
}

const KEY_LAP = 'gia_pha_vr6_nguoi_lap';
const KEY_THU = 'gia_pha_vr6_nguoi_thu_thap';
/** Ảnh khung nét (anh Hán cung cấp sau, ≥9600px). Chưa có thì dùng khung thường. */
const KHUNG_NET = ['/images/print-frame-hd.jpg', '/images/print-frame.webp'];
const mb = (n: number) => `${(n / 1048576).toFixed(1).replace('.', ',')}MB`;

function taiAnh(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
async function taiKhung(): Promise<{ img: HTMLImageElement; net: boolean } | null> {
  for (const [i, src] of KHUNG_NET.entries()) {
    const img = await taiAnh(src);
    if (img) return { img, net: i === 0 };
  }
  return null;
}
/** Đổi ảnh khung sang JPEG giữ nguyên số điểm ảnh để nhúng vào PDF. */
async function khungJpeg(img: HTMLImageElement): Promise<AnhJpeg> {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  c.getContext('2d')!.drawImage(img, 0, 0);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.92));
  const out = { jpeg: new Uint8Array(await blob!.arrayBuffer()), width: c.width, height: c.height };
  c.width = 0; c.height = 0;
  return out;
}

export function BanInVr6({ members, settings, scope, calligraphyLeft, calligraphyRight }: Props) {
  const [nguoiLap, setNguoiLap] = useState(() => localStorage.getItem(KEY_LAP) ?? '');
  const [nguoiThu, setNguoiThu] = useState(() => localStorage.getItem(KEY_THU) ?? '');
  const [tiLe, setTiLe] = useState<0.5 | 1>(1);
  const kichThuoc = tiLe === 0.5 ? '60×120 cm' : '120×240 cm';
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const chuanBi = () => {
    const scopeMembers = filterMembersForScope(members, scope);
    const st = computeDataStats(scopeMembers);
    const loi = checkStatsConsistency(members, { total: countScopeMembers(members, scope), alive: st.alive, dead: st.dead }, scopeMembers);
    if (loi.length > 0) throw new Error(`${loi.map((i) => i.message).join(' ')} Hãy tải lại trang để lấy dữ liệu mới nhất.`);
    const m = membersForPrint(scopeMembers);
    const { layout } = xepBanInVr6(m);
    const text = {
      khungCoSanChu: KHUNG_IN_CO_SAN_CHU,
      ten_ho: settings?.ten_ho,
      cau_doi_trai: settings?.cau_doi_trai || calligraphyLeft,
      cau_doi_phai: settings?.cau_doi_phai || calligraphyRight,
      nguoiLap,
      nguoiThuThap: nguoiThu,
      ngay: new Date(),
    };
    return { m, layout, text };
  };
  const luuTen = () => {
    localStorage.setItem(KEY_LAP, nguoiLap.trim());
    localStorage.setItem(KEY_THU, nguoiThu.trim());
  };

  const taiPdf = async () => {
    setBusy(true);
    setMsg('Đang tạo PDF…');
    try {
      luuTen();
      const { m, layout, text } = chuanBi();
      const [cond, semi] = await Promise.all(
        ['/fonts/BarlowCondensed-SemiBold.ttf', '/fonts/BarlowSemiCondensed-SemiBold.ttf'].map(async (u) => {
          const r = await fetch(u);
          if (!r.ok) throw new Error('Chưa tải được font in, thử lại');
          return new Uint8Array(await r.arrayBuffer());
        }),
      );
      const fonts = {
        'Barlow Condensed': docTtf(cond, 'BarlowCondensed-SemiBold'),
        'Barlow Semi Condensed': docTtf(semi, 'BarlowSemiCondensed-SemiBold'),
      };
      const khung = await taiKhung();
      const ctx = new PdfCtx(POSTER_MM.w * tiLe, POSTER_MM.h * tiLe, fonts, VR6.uiFamily, tiLe);
      veBanInVr6(ctx, layout, m, khung ? await khungJpeg(khung.img) : null, text);
      const pdf = await ghiPdf(ctx, undefined, 'Gia pha 120x240');
      const blob = new Blob([pdf as BlobPart], { type: 'application/pdf' });
      const ten = `ban-in-${tiLe === 0.5 ? '60x120' : '120x240'}-moi.pdf`;
      downloadBlob(blob, ten);
      setMsg(
        `Đã tải ${ten} — khổ ${kichThuoc} (${mb(blob.size)}). Chữ, ô và line là nét vector nên phóng to vẫn sắc.` +
          (khung?.net ? '' : ' Ảnh khung hiện là bản thường nên rồng và viền hoa văn chưa nét bằng chữ.') +
          (layout.font === 'bevn' ? ' Font Be Vietnam Pro được thay bằng Barlow trong PDF.' : ''),
      );
    } catch (err: unknown) {
      setMsg(`Không tạo được PDF: ${err instanceof Error ? err.message : 'lỗi không rõ.'}`);
    } finally {
      setBusy(false);
    }
  };

  const taiXemTruoc = async () => {
    setBusy(true);
    setMsg('Đang vẽ ảnh xem trước…');
    let canvas: HTMLCanvasElement | null = null;
    try {
      luuTen();
      const { m, layout, text } = chuanBi();
      const spec = POSTER_FONTS[layout.font];
      await document.fonts.load(`${spec.weight} 40px "${spec.family}"`);
      await document.fonts.load(`600 40px "${VR6.uiFamily}"`);
      const khung = await taiKhung();
      const PX = 2; // 4800×2400: vừa giới hạn canvas của iPhone
      canvas = document.createElement('canvas');
      canvas.width = POSTER_MM.w * tiLe * PX;
      canvas.height = POSTER_MM.h * tiLe * PX;
      const ctx = canvas.getContext('2d')!;
      ctx.scale(PX * tiLe, PX * tiLe);
      veBanInVr6(ctx, layout, m, khung?.img ?? null, text);
      const blob = await new Promise<Blob | null>((r) => canvas!.toBlob(r, 'image/jpeg', 0.9));
      if (!blob || blob.size === 0) throw new Error('Trình duyệt không tạo được ảnh, hãy thử lại.');
      const ten = `ban-in-${tiLe === 0.5 ? '60x120' : '120x240'}-moi-xem-truoc.jpg`;
      downloadBlob(blob, ten);
      setMsg(`Đã tải ${ten} — khổ ${kichThuoc} (${mb(blob.size)}) để gửi xem trước. Mang ra tiệm in thì dùng file PDF.`);
    } catch (err: unknown) {
      setMsg(`Không tạo được ảnh: ${err instanceof Error ? err.message : 'lỗi không rõ.'}`);
    } finally {
      if (canvas) { canvas.width = 0; canvas.height = 0; }
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-3 flex flex-col sm:col-span-2">
      <div className="font-bold text-sm text-stone-800">Bản in mới (PDF nét, chọn 100% hoặc 50%)</div>
      <p className="text-xs text-stone-600 mt-1">
        Cùng cách xếp hàng ngang như Bản in gia phả, nhưng chữ to hơn khi còn chỗ, nhãn đời tròn to, line dày hơn và có ô
        chú thích (ngày in dương và âm, người lập, số người theo màu chữ). File PDF giữ chữ và line nét ở mọi cỡ, mang
        thẳng ra tiệm in.
      </p>
      <label className="flex flex-col gap-1 mt-2 text-sm font-medium text-stone-700">
        Khổ in
        <select value={tiLe} onChange={(e) => setTiLe(Number(e.target.value) as 0.5 | 1)} className="w-full sm:w-64 rounded-lg border border-stone-300 px-3 py-2">
          <option value={1}>100% — 120×240 cm</option>
          <option value={0.5}>50% — 60×120 cm</option>
        </select>
      </label>
      <div className="grid gap-2 sm:grid-cols-2 mt-2 text-sm">
        <label className="flex flex-col gap-1">
          Người lập gia phả (để trống thì không in)
          <input value={nguoiLap} onChange={(e) => setNguoiLap(e.target.value)} className="rounded-lg border border-stone-300 px-2 py-1" />
        </label>
        <label className="flex flex-col gap-1">
          Người thu thập thông tin (để trống thì không in)
          <input value={nguoiThu} onChange={(e) => setNguoiThu(e.target.value)} className="rounded-lg border border-stone-300 px-2 py-1" />
        </label>
      </div>
      <div className="flex flex-wrap gap-2 mt-2">
        <button
          type="button"
          onClick={taiPdf}
          disabled={busy}
          className="px-4 py-2 rounded-xl bg-red-800 hover:bg-red-900 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
        >
          <Download className="w-4 h-4" /> Tải PDF in {kichThuoc}
        </button>
        <button
          type="button"
          onClick={taiXemTruoc}
          disabled={busy}
          className="px-4 py-2 rounded-xl border-2 border-red-800 text-red-800 hover:bg-red-50 disabled:opacity-50 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
        >
          <ImageIcon className="w-4 h-4" /> Tải ảnh xem trước {kichThuoc}
        </button>
      </div>
      {msg && <div className="text-sm text-stone-700 mt-2">{msg}</div>}
    </div>
  );
}
