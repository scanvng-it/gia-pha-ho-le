// Lệnh 047 — chế độ "Xem theo nhánh": một người ở trên cùng, hàng con ở dưới
// (kiểu sơ đồ tổ chức). Bấm bất kỳ ai thì người đó lên trên cùng. Đi lên bố
// bằng nút ^, lăn chuột lên / vuốt xuống ở đầu trang, hoặc phím mũi tên lên.
// Dòng trực hệ (Cụ Tổ → người đang xem) nằm ở thanh trên cùng.
// Nam: vợ nằm cùng ô ngay dưới tên. Con xếp từ lớn đến bé. Con gái liên tiếp
// (không có con nối theo) gộp chung một ô như trên cây, mỗi người một dòng.
// Độ sâu 2 / 3 / 4 đời (tối đa và mặc định 4): dưới mỗi con là dải cháu thu
// nhỏ, dưới mỗi cháu là tên chắt; đời càng xa thẻ càng nhỏ.
// Chỉ đổi cách xem, không đổi dữ liệu.
import { useEffect, useMemo, useRef, useState, type TouchEvent, type WheelEvent } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ChevronDown, ChevronUp, Flower2, Info, Link2, Network, X } from 'lucide-react';
import type { Member } from '../../types/genealogy';
import { calculateVietnameseKinship, chiNam } from '../../utils/genealogyRules';
import { groupChildrenForMerge } from '../../utils/treeLayout';
import { roleColors } from '../../utils/roleColors';
import { CON_GAI_MOT_O_ONLINE, conCua, dongTrucHe, nguoiDungO, soConChau, voCua } from './xemCay';

interface Props {
  /** Người trên cây (đã lọc ẩn) — dùng để vẽ. */
  members: Member[];
  /** Toàn bộ gia phả — dùng để tính xưng hô. */
  allMembers: Member[];
  startId: string;
  avatarUrls?: Map<string, string>;
  toiLaAiId?: string | null;
  onDong: () => void;
  onVeCay: (memberId: string) => void;
  onXemChiTiet: (member: Member) => void;
  onSaoChepLink: (memberId: string) => void;
  onDoiNguoi?: (memberId: string) => void;
}

const SO_CON_HIEN = 12;
const SO_CHAU_HIEN = 8;
const SO_CHAT_HIEN = 6;
export const DO_SAU_TOI_DA = 4;

function namSinhMat(m: Member): string {
  const s = chiNam(m.nam_sinh);
  const d = chiNam(m.ngay_mat);
  if (!s && !d) return '';
  return `${s || '?'}${d ? ` – ${d}` : ''}`;
}

function Anh({ m, url, to }: { m: Member; url?: string; to: boolean }) {
  const cls = to ? 'w-20 h-20 text-2xl' : 'w-14 h-14 text-lg';
  if (url) return <img src={url} alt="" className={`${cls} rounded-full object-cover border-2 border-white shadow`} />;
  const chu = (m.ho_ten || '?').trim().split(/\s+/).pop()?.[0] ?? '?';
  const laConGai = m.vai_tro === 'con_gai';
  const laConTrai = m.gioi_tinh === 'Nam';
  const mau = laConGai ? 'bg-rose-100 text-rose-600' : laConTrai ? 'bg-emerald-50 text-emerald-700' : m.vai_tro === 'vo_dau' ? 'bg-stone-300 text-stone-900' : 'bg-amber-200 text-red-900';
  return <div className={`${cls} ${mau} rounded-full flex items-center justify-center font-bold border-2 border-white shadow`}>{laConGai ? <Flower2 className={to ? 'w-10 h-10' : 'w-7 h-7'} strokeWidth={1.8} /> : laConTrai ? <span className={to ? 'text-4xl' : 'text-3xl'} aria-label="Hoa sen">🪷</span> : chu}</div>;
}

export function XemTheoNguoi({
  members,
  allMembers,
  startId,
  avatarUrls,
  toiLaAiId = null,
  onDong,
  onVeCay,
  onXemChiTiet,
  onSaoChepLink,
  onDoiNguoi,
}: Props) {
  const [topId, setTopId] = useState(() => nguoiDungO(members, startId)?.id ?? startId);
  const [quayLai, setQuayLai] = useState<string[]>([]);
  const [hienHet, setHienHet] = useState(false);
  const [doSau, setDoSau] = useState<2 | 3 | 4>(DO_SAU_TOI_DA);
  const cuonRef = useRef<HTMLDivElement | null>(null);
  const lanRef = useRef({ tong: 0, luc: 0 });
  const vuotRef = useRef<number | null>(null);

  const top = useMemo(() => members.find((m) => m.id === topId) ?? null, [members, topId]);
  const dong = useMemo(() => (top ? dongTrucHe(members, top.id) : []), [members, top]);
  const bo = dong.length > 1 ? dong[dong.length - 2] : null;
  const con = useMemo(() => (top ? conCua(members, top.id, allMembers) : []), [members, top, allMembers]);
  const vo = useMemo(() => (top && top.gioi_tinh !== 'Nu' ? voCua(members, top.id) : []), [members, top]);
  const coCon = (id: string) => conCua(members, id, allMembers).length > 0;
  const nhomCon = useMemo(() => groupChildrenForMerge(con, coCon, CON_GAI_MOT_O_ONLINE), [con, members, allMembers]); // eslint-disable-line react-hooks/exhaustive-deps
  const nhomHien = hienHet ? nhomCon : nhomCon.slice(0, SO_CON_HIEN);
  const toi = toiLaAiId ? allMembers.find((m) => m.id === toiLaAiId) ?? null : null;
  const xungHo = toi && top && toi.id !== top.id ? calculateVietnameseKinship(toi, top, allMembers) : null;

  const chon = (id: string, ghiQuayLai = true) => {
    if (!id || id === topId) return;
    if (ghiQuayLai) setQuayLai((st) => [...st.slice(-29), topId]);
    setTopId(id);
    setHienHet(false);
    cuonRef.current?.scrollTo({ top: 0 });
  };
  const lenBo = () => bo && chon(bo.id);
  const veNguoiTruoc = () => {
    const id = quayLai[quayLai.length - 1];
    if (!id) return;
    setQuayLai((st) => st.slice(0, -1));
    chon(id, false);
  };

  useEffect(() => {
    if (top) onDoiNguoi?.(top.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [top?.id]);

  // Phím: mũi tên lên = lên bố; Esc = đóng.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && /INPUT|TEXTAREA|SELECT/.test(el.tagName)) return;
      if (e.key === 'ArrowUp' && bo) {
        e.preventDefault();
        chon(bo.id);
      } else if (e.key === 'Escape') onDong();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bo?.id, topId]);

  // Lăn chuột lên khi đã ở đầu trang thì đẩy người cấp trên (bố) lên trên cùng.
  const onWheel = (e: WheelEvent<HTMLDivElement>) => {
    const el = cuonRef.current;
    if (!el || el.scrollTop > 0 || e.deltaY >= 0 || !bo) {
      lanRef.current.tong = 0;
      return;
    }
    const now = Date.now();
    if (now - lanRef.current.luc < 700) return;
    lanRef.current.tong += -e.deltaY;
    if (lanRef.current.tong > 120) {
      lanRef.current = { tong: 0, luc: now };
      lenBo();
    }
  };
  const onTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    vuotRef.current = (cuonRef.current?.scrollTop ?? 1) <= 0 ? e.touches[0].clientY : null;
  };
  const onTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    const y0 = vuotRef.current;
    vuotRef.current = null;
    if (y0 !== null && e.changedTouches[0].clientY - y0 > 90) lenBo();
  };

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="xem-theo-nguoi fixed inset-0 z-30 bg-stone-100 flex flex-col" role="dialog" aria-label="Xem theo nhánh">
      <div className="shrink-0 bg-white border-b border-stone-200 shadow-sm">
        <div className="flex items-center gap-2 px-3 py-2">
          <button
            type="button"
            onClick={veNguoiTruoc}
            disabled={quayLai.length === 0}
            className="w-10 h-10 rounded-lg flex items-center justify-center hover:bg-stone-100 disabled:opacity-30 cursor-pointer"
            aria-label="Quay lại người vừa xem"
            title="Quay lại người vừa xem"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex-1 min-w-0 font-bold text-red-900 truncate"><span className="hidden sm:inline">Xem theo nhánh</span></div>
          <div className="flex items-center rounded-lg border border-stone-300 overflow-hidden text-sm" role="group" aria-label="Số đời hiện">
            {([2, 3, 4] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDoSau(d)}
                aria-pressed={doSau === d}
                className={`px-2.5 py-1.5 font-bold cursor-pointer ${doSau === d ? 'bg-red-800 text-white' : 'bg-white hover:bg-stone-50'}`}
                title={`Hiện ${d} đời`}
              >
                {d} đời
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => top && onVeCay(top.id)}
            className="px-2.5 sm:px-3 py-2 rounded-lg bg-red-800 hover:bg-red-900 text-white text-sm font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Network className="w-4 h-4" /> <span className="hidden sm:inline">Về cây đầy đủ</span><span className="sm:hidden">Về cây</span>
          </button>
          <button
            type="button"
            onClick={onDong}
            className="w-10 h-10 rounded-lg flex items-center justify-center hover:bg-stone-100 cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {dong.length > 1 && (
          <div className="flex items-center gap-1 px-3 pb-2 overflow-x-auto text-xs whitespace-nowrap" aria-label="Dòng trực hệ">
            {dong.map((m, i) => (
              <span key={m.id} className="inline-flex items-center gap-1">
                {i > 0 && <span className="text-stone-400">›</span>}
                <button
                  type="button"
                  onClick={() => chon(m.id)}
                  className={`px-2 py-1 rounded-full border cursor-pointer ${roleColors(m.vai_tro).chipClass} ${
                    m.id === topId ? 'ring-2 ring-amber-400 font-bold' : ''
                  }`}
                >
                  Đời {m.doi} · {m.ho_ten}
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <div
        ref={cuonRef}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-4"
        onWheel={onWheel}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {!top ? (
          <div className="text-center text-stone-600 mt-10">Không tìm thấy người này trên cây (có thể đã bị ẩn).</div>
        ) : (
          <div className="max-w-5xl mx-auto flex flex-col items-center">
            {/* Ô trên cùng */}
            <div className={`relative w-[min(92vw,340px)] bg-white rounded-2xl shadow-md border-t-4 ${roleColors(top.vai_tro).borderClass} px-4 pt-8 pb-4 flex flex-col items-center text-center`}>
              {bo && (
                <button
                  type="button"
                  onClick={lenBo}
                  className="absolute -top-5 left-1/2 -translate-x-1/2 w-10 h-10 rounded-full bg-white border border-stone-300 shadow flex items-center justify-center hover:bg-amber-50 cursor-pointer"
                  aria-label={`Lên bố: ${bo.ho_ten}`}
                  title={`Lên bố: ${bo.ho_ten}`}
                >
                  <ChevronUp className="w-5 h-5" />
                </button>
              )}
              <div className="relative">
                <Anh m={top} url={avatarUrls?.get(top.id)} to />
                {soConChau(members, top.id) > 0 && (
                  <span className="absolute -bottom-1 -right-2 min-w-7 h-7 px-1.5 rounded-full bg-red-800 text-white text-xs font-bold flex items-center justify-center border-2 border-white" title="Số con cháu">
                    {soConChau(members, top.id)}
                  </span>
                )}
              </div>
              <div className={`mt-2 text-lg font-bold ${roleColors(top.vai_tro).linkTextClass}`}>{top.ho_ten}</div>
              <div className="text-sm text-stone-600">
                Đời {top.doi}
                {namSinhMat(top) && ` · ${namSinhMat(top)}`}
              </div>
              {vo.length > 0 && (
                <div className="mt-2 w-full border-t border-stone-100 pt-2 text-sm text-stone-700">
                  {vo.map((w) => (
                    <div key={w.id}>
                      {vo.length > 1 ? `Vợ ${w.thu_tu || ''}` : 'Vợ'}: <b className={roleColors(w.vai_tro).linkTextClass}>{w.ho_ten}</b>
                      {namSinhMat(w) && <span className="text-stone-500"> · {namSinhMat(w)}</span>}
                    </div>
                  ))}
                </div>
              )}
              {top.vai_tro === 'con_gai' && top.thong_tin_chong && (
                <div className="mt-2 w-full border-t border-stone-100 pt-2 text-sm text-stone-700">Chồng: {top.thong_tin_chong}</div>
              )}
              {xungHo && (
                <div className="mt-2 text-sm text-sky-900 bg-sky-50 rounded-lg px-2 py-1">
                  Bạn gọi người này là <b className="text-red-800">{xungHo.aCallsB}</b> · Người này gọi bạn là <b>{xungHo.bCallsA}</b>
                </div>
              )}
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onXemChiTiet(top)}
                  className="px-3 py-1.5 rounded-xl bg-white border border-stone-300 hover:bg-stone-50 text-sm font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5" /> Xem chi tiết
                </button>
                <button
                  type="button"
                  onClick={() => onSaoChepLink(top.id)}
                  className="px-3 py-1.5 rounded-xl bg-white border border-stone-300 hover:bg-stone-50 text-sm font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5" /> Sao chép link
                </button>
              </div>
            </div>

            {/* Hàng con */}
            {con.length > 0 ? (
              <>
                <div className="w-px h-6 bg-stone-400" />
                <div className="text-xs text-stone-500 mb-2">{con.length} người con · bấm vào ai thì người đó lên trên cùng</div>
                <div className={`w-full grid gap-3 ${doSau >= 3 ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'}`}>
                  {nhomHien.map((nhom) => {
                    if (nhom.length > 1) {
                      return (
                        <div key={nhom[0].id} className="bg-white rounded-xl shadow-sm border-t-4 border-sky-700 px-3 pt-3 pb-2 text-left">
                          <div className="text-xs font-bold text-sky-800 mb-1">
                            {nhom.length} con gái · Thứ {nhom[0].thu_tu}–{nhom[nhom.length - 1].thu_tu}
                          </div>
                          {nhom.map((d) => (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => chon(d.id)}
                              className="w-full flex items-center gap-2 py-1 border-t border-stone-100 first:border-t-0 hover:bg-sky-50 rounded cursor-pointer text-left"
                              title="Đưa lên trên cùng"
                            >
                              <span className="shrink-0 scale-75 -my-2 -mx-1.5">
                                <Anh m={d} url={avatarUrls?.get(d.id)} to={false} />
                              </span>
                              <span className="min-w-0">
                                <span className={`block text-sm font-bold leading-tight ${roleColors(d.vai_tro).linkTextClass}`}>{d.ho_ten}</span>
                                <span className="block text-[11px] text-stone-500 leading-tight">
                                  {namSinhMat(d) || `Đời ${d.doi}`}
                                  {d.thong_tin_chong ? ` · Chồng: ${d.thong_tin_chong}` : ''}
                                </span>
                              </span>
                            </button>
                          ))}
                        </div>
                      );
                    }
                    const c = nhom[0];
                    const n = soConChau(members, c.id);
                    const voC = c.gioi_tinh !== 'Nu' ? voCua(members, c.id) : [];
                    const chau = doSau >= 3 ? conCua(members, c.id, allMembers) : [];
                    return (
                      <div key={c.id} className={`bg-white rounded-xl shadow-sm border-t-4 ${roleColors(c.vai_tro).borderClass} hover:shadow-md px-2 pt-3 pb-2 flex flex-col items-center text-center`}>
                        <button type="button" onClick={() => chon(c.id)} className="flex flex-col items-center cursor-pointer" title="Đưa lên trên cùng">
                          <span className="relative">
                            <Anh m={c} url={avatarUrls?.get(c.id)} to={false} />
                            {n > 0 && (
                              <span className="absolute -bottom-1 -right-2 min-w-6 h-6 px-1 rounded-full bg-red-800 text-white text-[11px] font-bold flex items-center justify-center border-2 border-white">
                                {n}
                              </span>
                            )}
                          </span>
                          <span className={`mt-1.5 text-sm font-bold leading-tight ${roleColors(c.vai_tro).linkTextClass}`}>{c.ho_ten}</span>
                          <span className="text-xs text-stone-500">
                            Đời {c.doi}
                            {namSinhMat(c) && ` · ${namSinhMat(c)}`}
                          </span>
                          {voC.length > 0 && (
                            <span className="text-[11px] text-stone-600 mt-0.5 leading-tight">Vợ: <b className="text-stone-900">{voC.map((w) => w.ho_ten).join(', ')}</b></span>
                          )}
                        </button>
                        {chau.length > 0 && (
                          <div className="mt-2 w-full border-t border-dashed border-stone-200 pt-2 flex flex-wrap justify-center gap-x-1.5 gap-y-2">
                            {groupChildrenForMerge(chau.slice(0, SO_CHAU_HIEN), coCon, CON_GAI_MOT_O_ONLINE).map((nhomG) => nhomG.length > 1 ? (
                              <div key={nhomG[0].id} className="w-[4.5rem] flex flex-col items-center rounded-lg bg-sky-50 border border-sky-700 px-1 py-1">
                                <span className="text-[10px] font-bold text-sky-800">{nhomG.length} con gái</span>
                                {nhomG.map((d) => (
                                  <button
                                    key={d.id}
                                    type="button"
                                    onClick={() => chon(d.id)}
                                    className={`text-[11px] leading-tight font-semibold hover:underline truncate max-w-[4.2rem] cursor-pointer inline-flex items-center gap-0.5 ${roleColors(d.vai_tro).linkTextClass}`}
                                    title={d.ho_ten}
                                  >
                                    <Flower2 className="w-3 h-3 shrink-0 text-rose-500" strokeWidth={2} />{d.ho_ten}
                                  </button>
                                ))}
                              </div>
                            ) : nhomG.map((g) => {
                              const chat = doSau >= 4 ? conCua(members, g.id, allMembers) : [];
                              const soChat = conCua(members, g.id, allMembers).length;
                              return (
                                <div key={g.id} className="w-[4.5rem] flex flex-col items-center">
                                  <button type="button" onClick={() => chon(g.id)} className="flex flex-col items-center cursor-pointer" title="Đưa lên trên cùng">
                                    <span className="relative">
                                      <span className="block scale-75 -my-1.5">
                                        <Anh m={g} url={avatarUrls?.get(g.id)} to={false} />
                                      </span>
                                      {soChat > 0 && (
                                        <span className="absolute bottom-0 -right-1 min-w-5 h-5 px-1 rounded-full bg-amber-600 text-white text-[10px] font-bold flex items-center justify-center border border-white" title="Số con">
                                          {soChat}
                                        </span>
                                      )}
                                    </span>
                                    <span className={`text-[11px] font-semibold leading-tight line-clamp-2 ${roleColors(g.vai_tro).linkTextClass}`}>{g.ho_ten}</span>
                                  </button>
                                  {chat.length > 0 && (
                                    <div className="mt-0.5 flex flex-col items-center">
                                      {chat.slice(0, SO_CHAT_HIEN).map((t) => (
                                        <button
                                          key={t.id}
                                          type="button"
                                          onClick={() => chon(t.id)}
                                          className={`text-[10px] leading-tight hover:underline truncate max-w-[4.5rem] cursor-pointer ${roleColors(t.vai_tro).linkTextClass}`}
                                          title={t.ho_ten}
                                        >
                                          {t.ho_ten}
                                        </button>
                                      ))}
                                      {chat.length > SO_CHAT_HIEN && (
                                        <span className="text-[10px] text-stone-400">+{chat.length - SO_CHAT_HIEN}</span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            }))}
                            {chau.length > SO_CHAU_HIEN && (
                              <button type="button" onClick={() => chon(c.id)} className="self-center text-[11px] text-sky-800 underline cursor-pointer">
                                +{chau.length - SO_CHAU_HIEN} cháu
                              </button>
                            )}
                          </div>
                        )}
                        {n > 0 && doSau === 2 && (
                          <button type="button" onClick={() => chon(c.id)} className="mt-1 cursor-pointer" aria-label={`Xem con của ${c.ho_ten}`}>
                            <ChevronDown className="w-4 h-4 text-stone-500" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {nhomCon.length > SO_CON_HIEN && (
                    <button
                      type="button"
                      onClick={() => setHienHet((v) => !v)}
                      className="bg-white/70 rounded-xl border border-dashed border-stone-300 text-sky-800 font-bold underline min-h-24 cursor-pointer"
                    >
                      {hienHet ? 'Ẩn bớt' : `Xem thêm ${nhomCon.slice(SO_CON_HIEN).flat().length} người`}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="mt-4 text-sm text-stone-500">Chưa có con trên gia phả.</div>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
