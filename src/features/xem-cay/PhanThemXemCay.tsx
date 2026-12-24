// Lệnh 047 — phần gắn thêm vào bảng thông tin một người và hộp xưng hô.
// File tổng chỉ nhận "chỗ gắn" (slot); toàn bộ giao diện nằm ở đây.
import { Check, Link2, Network, Route } from 'lucide-react';
import type { Member } from '../../types/genealogy';
import { calculateVietnameseKinship } from '../../utils/genealogyRules';

const nutPhu =
  'px-2.5 py-1.5 rounded-xl bg-white border border-stone-300 hover:bg-stone-50 text-sm font-bold flex items-center gap-1 cursor-pointer';

/** Khối "Tôi là ai" ở đầu phần giữa bảng thông tin. Chỉ lưu trên máy này. */
export function ToiLaAiTrongChiTiet({
  member,
  allMembers,
  toiLaAiId,
  onSetToiLaAi,
  onXemDuongNoi,
}: {
  member: Member;
  allMembers: Member[];
  toiLaAiId: string | null;
  onSetToiLaAi: (id: string | null) => void;
  onXemDuongNoi: (aId: string, bId: string) => void;
}) {
  const toi = toiLaAiId ? allMembers.find((m) => m.id === toiLaAiId) ?? null : null;
  if (!toi) {
    return (
      <div className="rounded-xl border border-sky-200 bg-sky-50 p-3">
        <div className="text-sky-900">
          Đây có phải là bạn? Chọn <b>Đây là tôi</b> để app chỉ bạn gọi mọi người trong họ là gì. Chỉ lưu trên máy này.
        </div>
        <button
          type="button"
          onClick={() => onSetToiLaAi(member.id)}
          className="mt-2 px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-sm font-bold inline-flex items-center gap-1 cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" /> Đây là tôi
        </button>
      </div>
    );
  }
  const doiToi = (
    <button
      type="button"
      onClick={() => onSetToiLaAi(null)}
      className="px-3 py-1.5 rounded-xl bg-white border border-sky-300 text-sky-900 text-sm font-bold cursor-pointer"
    >
      Đổi tôi là ai
    </button>
  );
  if (toi.id === member.id) {
    return (
      <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 flex flex-wrap items-center gap-2">
        <span className="text-sky-900 flex-1 min-w-[160px]">Đây là bạn (đã chọn trên máy này).</span>
        {doiToi}
      </div>
    );
  }
  const xh = calculateVietnameseKinship(toi, member, allMembers);
  return (
    <div className="rounded-xl border border-sky-200 bg-sky-50 p-3">
      {xh ? (
        <div className="text-sky-950 text-base">
          Bạn gọi người này là: <b className="text-red-800">{xh.aCallsB}</b>
          <span className="text-sky-700"> · </span>
          Người này gọi bạn là: <b className="text-sky-800">{xh.bCallsA}</b>
        </div>
      ) : (
        <div className="text-sky-900">Chưa tính được xưng hô với bạn (thiếu bố mẹ hoặc chồng trên cây).</div>
      )}
      <div className="text-xs text-sky-800 mt-1">
        Bạn là: {toi.ho_ten} (Đời {toi.doi})
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onXemDuongNoi(toi.id, member.id)}
          className="px-3 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-sm font-bold inline-flex items-center gap-1 cursor-pointer"
        >
          <Route className="w-3.5 h-3.5" /> Xem đường nối với tôi
        </button>
        {doiToi}
      </div>
    </div>
  );
}

/** Hai nút thêm ở hàng nút cuối bảng thông tin. */
export function NutXemCayTrongChiTiet({
  member,
  onXemTheoNhanh,
  onSaoChepLink,
}: {
  member: Member;
  onXemTheoNhanh: (id: string) => void;
  onSaoChepLink: (id: string) => void;
}) {
  return (
    <>
      <button type="button" className={nutPhu} onClick={() => onXemTheoNhanh(member.id)}>
        <Network className="w-3.5 h-3.5" /> Xem theo nhánh
      </button>
      <button type="button" className={nutPhu} onClick={() => onSaoChepLink(member.id)}>
        <Link2 className="w-3.5 h-3.5" /> Sao chép link
      </button>
    </>
  );
}

/** Nút trong hộp xưng hô: tô đường nối A – B trên cây. */
export function NutDuongNoiXungHo({ a, b, onXemDuongNoi }: { a: Member; b: Member; onXemDuongNoi: (aId: string, bId: string) => void }) {
  if (a.id === b.id) return null;
  return (
    <button
      type="button"
      onClick={() => onXemDuongNoi(a.id, b.id)}
      className="w-full sm:w-auto px-4 py-2 rounded-xl bg-red-800 hover:bg-red-900 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
    >
      <Route className="w-4 h-4" /> Xem đường nối trên cây
    </button>
  );
}

/** Thanh báo đáy màn hình: đang tô đường nối / lời nhắc chọn Tôi là ai. */
export function ThanhBaoXemCay({
  tenA,
  tenB,
  onTatDuongNoi,
  hienNhacToiLaAi,
  onAnNhac,
}: {
  tenA: string | null;
  tenB: string | null;
  onTatDuongNoi: () => void;
  hienNhacToiLaAi: boolean;
  onAnNhac: () => void;
}) {
  const coDuongNoi = tenA !== null && tenB !== null;
  if (!coDuongNoi && !hienNhacToiLaAi) return null;
  return (
    <div className="fixed left-1/2 -translate-x-1/2 bottom-3 z-30 w-[min(92vw,560px)] flex flex-col gap-2 pointer-events-none">
      {coDuongNoi ? (
        <div className="pointer-events-auto rounded-xl bg-white/95 border border-amber-300 shadow-lg px-3 py-2 flex items-center gap-2 text-sm">
          <span className="flex-1 min-w-0 text-stone-800">
            Đường nối: <b>{tenA}</b> ⟷ <b>{tenB}</b> (các ô sáng vàng)
          </span>
          <button type="button" onClick={onTatDuongNoi} className="shrink-0 px-3 py-1.5 rounded-lg bg-red-800 text-white font-bold cursor-pointer">
            Tắt
          </button>
        </div>
      ) : (
        <div className="pointer-events-auto rounded-xl bg-sky-50/95 border border-sky-300 shadow-lg px-3 py-2 flex items-center gap-2 text-sm">
          <span className="flex-1 min-w-0 text-sky-900">
            Bạn là ai trong gia phả? Bấm vào ô của mình rồi chọn <b>Đây là tôi</b> để xem cách xưng hô.
          </span>
          <button type="button" onClick={onAnNhac} className="shrink-0 px-3 py-1.5 rounded-lg bg-white border border-sky-300 text-sky-900 font-bold cursor-pointer">
            Để sau
          </button>
        </div>
      )}
    </div>
  );
}
