// Lệnh 046 — "Kiểu in mới": các lựa chọn in THÊM, đứng riêng bên cạnh 2 lựa
// chọn in hiện có (bản in gia phả, phả đồ trực quan 120×240). Không đổi bố
// cục, cách vẽ hay nút của 2 lựa chọn cũ (lời anh 24/12: "ra bản mới theo
// hướng học hỏi thôi. còn 2 option in hiện tại ko động gì cả", "các hướng in
// mới thì ra option thêm"). Hộp In ấn chỉ thêm một dòng gắn module này.
// 25/12: thêm thẻ Bản in Vr6 (thư mục ban-in-vr6), chỉ gắn một dòng ở đây.
//
// Gồm: (a) Phả ký theo đời — sách A4; (b) PDF in thử A4/A3 — cắt một trong 2
// bản in hiện có thành nhiều tờ để in máy in gia đình, soát chữ trước khi ra
// tiệm. Module chỉ GỌI hàm vẽ của 2 bản in cũ, không sửa chúng.
// Ý tưởng học từ giapha-os (homielab, MIT); mã viết lại.
import { useMemo, useState } from 'react';
import { BookOpen, Download } from 'lucide-react';
import type { AppSettings, Member } from '../../types/genealogy';
import { checkStatsConsistency, computeDataStats } from '../../utils/dataRules.mjs';
import {
  countScopeMembers,
  downloadBlob,
  filterMembersForScope,
  renderHardPrintCanvas,
  renderPosterCanvas,
  type PrintScope,
} from '../../utils/printExport';
import { PhaKyBook } from './PhaKyBook';
import { KHO_GIAY_MM, TI_LE_IN, keHoachChiaTo, taoPdfChiaTo, type KhoGiay, type TiLeIn } from './pdfChiaTo';
import { KHO_VE_THU, canvasCoNet, giaiPhongCanvas } from './veAnToan';
import { BanInVr6 } from './ban-in-vr6/BanInVr6';

type BanCat = 'hard' | 'poster';
const BAN_CAT: { id: BanCat; ten: string; tenFile: string }[] = [
  { id: 'hard', ten: 'Bản in gia phả (hàng ngang)', tenFile: 'ban-in-gia-pha-120x240' },
  { id: 'poster', ten: 'Phả đồ trực quan (theo cành)', tenFile: 'pha-do-truc-quan-120x240' },
];

interface Props {
  members: Member[];
  settings?: AppSettings;
  scope: PrintScope;
  calligraphyLeft?: string;
  calligraphyRight?: string;
}

const mb = (bytes: number) => `${(bytes / 1048576).toFixed(1).replace('.', ',')}MB`;

export function CacKieuInMoi({ members, settings, scope, calligraphyLeft, calligraphyRight }: Props) {
  const [phaKyOpen, setPhaKyOpen] = useState(false);
  const [banCat, setBanCat] = useState<BanCat>('hard');
  const [khoGiay, setKhoGiay] = useState<KhoGiay>('A4');
  const [tiLeIn, setTiLeIn] = useState<TiLeIn>(0.5);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const keHoach = useMemo(() => keHoachChiaTo(khoGiay, tiLeIn), [khoGiay, tiLeIn]);

  const taiPdf = async () => {
    setBusy(true);
    setMsg('');
    try {
      // Kiểm số liệu R8 như nút tải ảnh: lệch thì không in.
      const scopeMembers = filterMembersForScope(members, scope);
      const st = computeDataStats(scopeMembers);
      const loi = checkStatsConsistency(
        members,
        { total: countScopeMembers(members, scope), alive: st.alive, dead: st.dead },
        scopeMembers,
      );
      if (loi.length > 0) {
        setMsg(`Chưa in được: ${loi.map((i) => i.message).join(' ')} Hãy tải lại trang để lấy dữ liệu mới nhất.`);
        return;
      }
      const ve = banCat === 'hard' ? renderHardPrintCanvas : renderPosterCanvas;
      // Vẽ khổ đầy đủ trước; máy không vẽ nổi (iPhone ra ảnh trắng) thì tự
      // thử khổ nhỏ hơn. Chỉ áp cho file PDF này, ảnh JPEG cũ không đổi.
      let blob: Blob | null = null;
      let rong = 0;
      let loiCuoi: unknown;
      for (const targetWidth of KHO_VE_THU) {
        let canvas: HTMLCanvasElement | null = null;
        try {
          const r = await ve(scopeMembers, {
            targetWidth,
            calligraphyLeft,
            calligraphyRight,
            ten_ho: settings?.ten_ho,
            cau_doi_trai: settings?.cau_doi_trai,
            cau_doi_phai: settings?.cau_doi_phai,
          });
          canvas = r.canvas;
          if (!canvasCoNet(canvas)) throw new Error(`Máy này vẽ ảnh ${canvas.width}×${canvas.height}px bị trắng.`);
          blob = await taoPdfChiaTo(canvas, keHoach, (xong, tong) => setMsg(`Đang tạo tờ ${xong}/${tong}…`));
          rong = canvas.width;
          break;
        } catch (err) {
          loiCuoi = err;
        } finally {
          giaiPhongCanvas(canvas);
        }
      }
      if (!blob) throw loiCuoi instanceof Error ? loiCuoi : new Error('Không vẽ được bản in.');
      const pct = Math.round(keHoach.tiLe * 100);
      const ten = `${BAN_CAT.find((b) => b.id === banCat)!.tenFile}-in-thu-${keHoach.kho}-${pct}.pdf`;
      downloadBlob(blob, ten);
      setMsg(
        `Đã tải ${ten} (${keHoach.to.length} tờ ${keHoach.kho}, ${mb(blob.size)}).` +
          (rong < KHO_VE_THU[0] ? ' Máy này không vẽ nổi khổ đầy đủ nên đã tự hạ độ nét; vẫn đủ để soát chữ.' : ''),
      );
    } catch (err: unknown) {
      setMsg(`Không tạo được PDF: ${err instanceof Error ? err.message : 'lỗi không rõ.'}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="kieu-in-moi">
      {phaKyOpen && <PhaKyBook members={members} tenHo={settings?.ten_ho} onClose={() => setPhaKyOpen(false)} />}
      <h3 className="font-bold text-stone-800 mb-1 flex items-center gap-2">
        <BookOpen className="w-4 h-4 text-red-800" /> 5. Kiểu in mới (lựa chọn thêm)
      </h3>
      <p className="text-sm text-stone-600 mb-3">
        Các kiểu in thêm, đứng riêng. Hai lựa chọn in 120×240 ở mục 1 giữ nguyên như cũ.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-stone-200 bg-white p-3 flex flex-col">
          <div className="font-bold text-sm text-stone-800">Phả ký theo đời (sách A4)</div>
          <p className="text-xs text-stone-600 mt-1 flex-1">
            Cả gia phả thành sách khổ A4: bìa, mục lục, mỗi đời một trang. Mỗi người ghi năm sinh, năm mất, ngày
            giỗ âm, bố mẹ, vợ và các con; người thiếu thông tin có dòng “Còn thiếu”. Bấm In để in hoặc lưu PDF.
          </p>
          <button
            type="button"
            onClick={() => setPhaKyOpen(true)}
            className="mt-2 self-start px-4 py-2 rounded-xl bg-red-800 hover:bg-red-900 text-white text-sm font-bold cursor-pointer inline-flex items-center gap-2"
          >
            <BookOpen className="w-4 h-4" /> Xem và in Phả ký
          </button>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-3 flex flex-col">
          <div className="font-bold text-sm text-stone-800">PDF in thử ở nhà (giấy A4/A3)</div>
          <p className="text-xs text-stone-600 mt-1">
            Cắt một bản 120×240 thành nhiều tờ để in máy in gia đình, ghép lại soát chữ trước khi ra tiệm. Mỗi tờ có lề
            máy in, nét đứt chỗ dán chồng 10mm và nhãn hàng, cột.
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-2 text-sm">
            <label className="inline-flex items-center gap-1">
              Bản
              <select
                value={banCat}
                onChange={(e) => setBanCat(e.target.value as BanCat)}
                className="rounded-lg border border-stone-300 px-2 py-1"
              >
                {BAN_CAT.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.ten}
                  </option>
                ))}
              </select>
            </label>
            <label className="inline-flex items-center gap-1">
              Giấy
              <select
                value={khoGiay}
                onChange={(e) => setKhoGiay(e.target.value as KhoGiay)}
                className="rounded-lg border border-stone-300 px-2 py-1"
              >
                {(Object.keys(KHO_GIAY_MM) as KhoGiay[]).map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>
            <label className="inline-flex items-center gap-1">
              Cỡ in
              <select
                value={tiLeIn}
                onChange={(e) => setTiLeIn(Number(e.target.value) as TiLeIn)}
                className="rounded-lg border border-stone-300 px-2 py-1"
              >
                {TI_LE_IN.map((t) => (
                  <option key={t} value={t}>
                    {t === 1 ? 'Đúng khổ 120×240' : `${Math.round(t * 100)}% (${120 * t}×${240 * t} cm)`}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="text-sm text-stone-700 mt-1">
            = <b>{keHoach.to.length} tờ</b> ({keHoach.soHang} hàng × {keHoach.soCot} cột, tờ {keHoach.huong})
          </div>
          <button
            type="button"
            onClick={taiPdf}
            disabled={busy}
            className="mt-2 self-start px-4 py-2 rounded-xl border-2 border-red-800 text-red-800 hover:bg-red-50 disabled:opacity-50 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {busy ? 'Đang tạo PDF…' : `Tải PDF in thử (${keHoach.to.length} tờ ${keHoach.kho})`}
          </button>
          {msg && <div className="text-sm text-stone-700 mt-2">{msg}</div>}
        </div>
        <BanInVr6 members={members} settings={settings} scope={scope} calligraphyLeft={calligraphyLeft} calligraphyRight={calligraphyRight} />
      </div>
    </section>
  );
}
