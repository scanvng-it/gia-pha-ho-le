import React, { useMemo, useState } from 'react';
import { Calendar, ChevronDown, ChevronUp, Flame, Search, X } from 'lucide-react';
import { Member, SharedAnniversary } from '../types/genealogy';
import { buildLunarAnniversaryCalendar, LUNAR_MONTH_NAMES } from '../utils/genealogyRules';
import type { GioRemindDays } from '../utils/gioReminder';
import { GioReminderPanel } from './GioReminderPanel';

interface LunarCalendarModalProps {
  open: boolean;
  members: Member[];
  sharedAnniversaries?: SharedAnniversary[];
  onSaveSharedAnniversaries?: (items: SharedAnniversary[]) => Promise<void>;
  onClose: () => void;
  onSelectMember: (member: Member) => void;
  /** Nhắc giỗ cá nhân (lưu localStorage trên máy). */
  gioSelectedIds?: string[];
  gioRemindDays?: GioRemindDays;
  editorName?: string;
  editorIdentityId?: string;
  showIdentityRequest?: boolean;
  isAdmin?: boolean;
  onAdminRename?: (name: string) => Promise<void>;
  onToggleGioSelected?: (memberId: string, selected: boolean) => void;
  onClearGioSelected?: () => void;
  onGioRemindDaysChange?: (days: GioRemindDays) => void;
  showToast?: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export const LunarCalendarModal: React.FC<LunarCalendarModalProps> = ({
  open,
  members,
  sharedAnniversaries = [],
  onSaveSharedAnniversaries,
  onClose,
  onSelectMember,
  gioSelectedIds = [],
  gioRemindDays = 3,
  editorName,
  editorIdentityId,
  showIdentityRequest = false,
  isAdmin = false,
  onAdminRename,
  onToggleGioSelected,
  onClearGioSelected,
  onGioRemindDaysChange,
  showToast,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<number | 'all'>('all');
  const [query, setQuery] = useState('');
  const [showMissing, setShowMissing] = useState(false);
  const [sharedName, setSharedName] = useState('');
  const [sharedDay, setSharedDay] = useState('');
  const [sharedMonth, setSharedMonth] = useState('');
  const [sharedNote, setSharedNote] = useState('');
  const [editingSharedId, setEditingSharedId] = useState<string | null>(null);
  const [savingShared, setSavingShared] = useState(false);

  const { byMonth, missingLunarDate } = useMemo(
    () => buildLunarAnniversaryCalendar(members),
    [members]
  );

  if (!open) return null;

  const totalWithLunar = Object.values(byMonth).reduce((sum, list) => sum + list.length, 0) + sharedAnniversaries.length;
  const qLower = query.trim().toLocaleLowerCase('vi-VN');

  const resetSharedForm = () => { setSharedName(''); setSharedDay(''); setSharedMonth(''); setSharedNote(''); setEditingSharedId(null); };
  const submitShared = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!onSaveSharedAnniversaries || !sharedName.trim()) return;
    const day = Number(sharedDay), month = Number(sharedMonth);
    if (!Number.isInteger(day) || day < 1 || day > 30 || !Number.isInteger(month) || month < 1 || month > 12) {
      showToast?.('Vui lòng chọn ngày âm lịch hợp lệ (ngày 1–30, tháng 1–12).', 'error'); return;
    }
    const nextItem: SharedAnniversary = { id: editingSharedId || (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : '00000000-0000-4000-8000-' + Date.now().toString().padStart(12,'0').slice(-12)), name: sharedName.trim(), lunar_day: day, lunar_month: month, note: sharedNote.trim() };
    const next = editingSharedId ? sharedAnniversaries.map((item) => item.id === editingSharedId ? nextItem : item) : [...sharedAnniversaries, nextItem];
    setSavingShared(true);
    try { await onSaveSharedAnniversaries(next); resetSharedForm(); }
    catch (error) { showToast?.(error instanceof Error ? error.message : 'Không lưu được giỗ chung.', 'error'); }
    finally { setSavingShared(false); }
  };
  const editShared = (item: SharedAnniversary) => { setEditingSharedId(item.id); setSharedName(item.name); setSharedDay(String(item.lunar_day)); setSharedMonth(String(item.lunar_month)); setSharedNote(item.note || ''); };
  const deleteShared = async (id: string) => {
    if (!onSaveSharedAnniversaries || !window.confirm('Xóa ngày giỗ chung này khỏi lịch dòng tộc?')) return;
    setSavingShared(true);
    try { await onSaveSharedAnniversaries(sharedAnniversaries.filter((item) => item.id !== id)); if (editingSharedId === id) resetSharedForm(); }
    catch (error) { showToast?.(error instanceof Error ? error.message : 'Không xóa được giỗ chung.', 'error'); }
    finally { setSavingShared(false); }
  };

  const monthsToShow =
    selectedMonth === 'all'
      ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
      : [selectedMonth];

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-3 sm:p-6 backdrop-blur-[1px]">
      <div className="lunar-calendar-modal bg-[#fffdf8] w-full max-w-5xl max-h-[92vh] rounded-3xl shadow-2xl border border-amber-900/15 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-gradient-to-r from-red-950 via-red-900 to-amber-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Flame className="w-6 h-6 text-amber-300" />
            <div>
              <h2 className="text-lg font-bold">Lịch Giỗ Âm Lịch Dòng Tộc</h2>
              <p className="text-xs text-amber-100/90">
                Tổng hợp {totalWithLunar} ngày giỗ Âm lịch từ Tháng Giêng → Tháng Chạp
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter Bar */}
        <div className="px-4 sm:px-6 py-3 bg-[#fffaf0] border-b border-amber-900/10 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên cụ/ông/bà hoặc ngày giỗ..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-700"
            />
          </div>

          <select
            value={selectedMonth}
            onChange={(e) =>
              setSelectedMonth(e.target.value === 'all' ? 'all' : Number(e.target.value))
            }
            className="px-3 py-1.5 text-sm border border-stone-300 rounded-lg bg-white font-medium text-stone-800"
          >
            <option value="all">Tất cả 12 tháng Âm lịch</option>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                {LUNAR_MONTH_NAMES[m]} ({byMonth[m].length + sharedAnniversaries.filter((item) => item.lunar_month === m).length})
              </option>
            ))}
          </select>
        </div>

        {/* Body */}
        <div className="lunar-calendar-body flex-1 overflow-y-auto p-3 sm:p-5 space-y-3">
          {onToggleGioSelected && onClearGioSelected && onGioRemindDaysChange && (
            <GioReminderPanel
              members={members}
              selectedIds={gioSelectedIds}
              remindDays={gioRemindDays}
              editorName={editorName}
              editorIdentityId={editorIdentityId}
              showIdentityRequest={showIdentityRequest}
              isAdmin={isAdmin}
              onAdminRename={onAdminRename}
              onRemindDaysChange={onGioRemindDaysChange}
              onClearSelected={onClearGioSelected}
              onToggleSelected={onToggleGioSelected}
              showToast={showToast}
            />
          )}
          {onSaveSharedAnniversaries && isAdmin && (
            <form onSubmit={submitShared} className="rounded-2xl border border-amber-300 bg-amber-50/70 p-3 sm:p-4 space-y-2">
              <div className="font-bold text-red-900 text-sm">{editingSharedId ? "Sửa ngày giỗ chung" : "Quản lý giỗ chung dòng tộc"}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                <input value={sharedName} onChange={(e) => setSharedName(e.target.value)} maxLength={120} required placeholder="Tên ngày giỗ chung" className="min-w-0 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm" />
                <select value={sharedDay} onChange={(e) => setSharedDay(e.target.value)} required className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Ngày âm lịch</option>{Array.from({length:30},(_,i)=>i+1).map((d)=><option key={d} value={d}>{d}</option>)}</select>
                <select value={sharedMonth} onChange={(e) => setSharedMonth(e.target.value)} required className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Tháng âm lịch</option>{Array.from({length:12},(_,i)=>i+1).map((m)=><option key={m} value={m}>{LUNAR_MONTH_NAMES[m]}</option>)}</select>
                <input value={sharedNote} onChange={(e) => setSharedNote(e.target.value)} maxLength={300} placeholder="Ghi chú (không bắt buộc)" className="min-w-0 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm" />
              </div>
              <div className="flex flex-wrap gap-2"><button disabled={savingShared} type="submit" className="rounded-lg bg-red-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{savingShared ? "Đang lưu…" : editingSharedId ? "Lưu thay đổi" : "+ Thêm giỗ chung"}</button>{editingSharedId && <button type="button" onClick={resetSharedForm} className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs">Hủy sửa</button>}</div>
            </form>
          )}
          {sharedAnniversaries.length > 0 && !isAdmin && <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">Các ngày giỗ chung do Ban quản trị cập nhật; thành viên chỉ xem.</div>}
          {monthsToShow.map((m) => {
            const items = byMonth[m].filter(
              (it) =>
                !qLower ||
                it.member.ho_ten.toLocaleLowerCase('vi-VN').includes(qLower) ||
                it.rawText.toLocaleLowerCase('vi-VN').includes(qLower)
            );
            const sharedItems = sharedAnniversaries.filter((item) => item.lunar_month === m && (!qLower || item.name.toLocaleLowerCase('vi-VN').includes(qLower) || item.note.toLocaleLowerCase('vi-VN').includes(qLower))).sort((a,b) => a.lunar_day-b.lunar_day || a.name.localeCompare(b.name,'vi'));
            if (items.length === 0 && sharedItems.length === 0) return null;

            return (
              <div
                key={m}
                className="lunar-month-card bg-white rounded-2xl border border-amber-900/10 shadow-sm overflow-hidden"
              >
                <div className="px-4 py-2.5 bg-gradient-to-r from-amber-50 to-orange-50/60 border-b border-amber-200/60 flex items-center justify-between">
                  <div className="font-bold text-red-900 text-sm flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-red-700" />
                    {LUNAR_MONTH_NAMES[m]}
                  </div>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-red-100 text-red-800">
                    {items.length + sharedItems.length} ngày giỗ
                  </span>
                </div>
                <div className="divide-y divide-stone-100">
                  {items.map((item) => (
                    <div
                      key={item.member.id}
                      onClick={() => {
                        onSelectMember(item.member);
                        onClose();
                      }}
                      className="lunar-day-row px-3 sm:px-4 py-2 hover:bg-amber-50/70 flex flex-wrap md:flex-nowrap items-center justify-between gap-2 sm:gap-3 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-[1_1_100%] md:flex-1">
                        <div className="lunar-day-badge w-[58px] h-11 rounded-xl bg-gradient-to-br from-red-800 to-red-950 text-white flex flex-col items-center justify-center shrink-0 shadow-sm ring-1 ring-red-900/10">
                          <span className="text-xs font-bold leading-none">
                            {String(item.day).padStart(2, '0')}/{String(item.month).padStart(2, '0')}
                          </span>
                          <span className="text-[9px] opacity-80 mt-0.5">Âm lịch</span>
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-[13px] sm:text-sm text-stone-900 whitespace-normal break-words leading-snug">
                            {item.member.ho_ten}
                          </div>
                          <div className="text-[11px] sm:text-xs text-stone-500 whitespace-normal break-words leading-relaxed mt-0.5">
                            Đời {item.member.doi}
                            {item.spouseOrFatherInfo ? `• ${item.spouseOrFatherInfo}` : ''}
                            {item.member.ngay_mat ? `• Mất: ${item.member.ngay_mat}` : ''}
                          </div>
                        </div>
                      </div>
                      {onToggleGioSelected && (
                        <label
                          className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 shrink-0 cursor-pointer"
                          onClick={(e) => e.stopPropagation()}
                          title="Chọn nhắc giỗ người này cho riêng bạn (lưu trên máy)"
                        >
                          <input
                            type="checkbox"
                            checked={gioSelectedIds.includes(item.member.id)}
                            onChange={(e) =>
                              onToggleGioSelected(item.member.id, e.target.checked)
                            }
                            className="w-4 h-4 accent-red-800 cursor-pointer"
                          />
                          Nhắc tôi
                        </label>
                      )}
                      <span className="text-[11px] sm:text-xs text-red-800 font-bold shrink-0 rounded-full bg-red-50 px-2.5 py-1">
                        Xem thẻ →
                      </span>
                    </div>
                  ))}
                </div>
                {sharedItems.length > 0 && <div className="border-t border-amber-200 bg-amber-50/40">
                  {sharedItems.map((item) => <div key={item.id} className="px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-amber-100 last:border-b-0">
                    <div className="flex items-center gap-3 min-w-0"><div className="w-[58px] h-11 rounded-xl bg-amber-700 text-white flex flex-col items-center justify-center shrink-0"><span className="text-xs font-bold">{String(item.lunar_day).padStart(2,"0")}/{String(item.lunar_month).padStart(2,"0")}</span><span className="text-[9px]">Âm lịch</span></div><div className="min-w-0"><div className="font-bold text-sm text-amber-950">{item.name} <span className="text-[10px] font-semibold text-amber-700">· GIỖ CHUNG</span></div>{item.note && <div className="text-xs text-stone-600">{item.note}</div>}</div></div>
                    {isAdmin && onSaveSharedAnniversaries && <div className="flex gap-2 shrink-0"><button type="button" onClick={() => editShared(item)} className="text-xs font-semibold text-blue-800">Sửa</button><button type="button" disabled={savingShared} onClick={() => void deleteShared(item.id)} className="text-xs font-semibold text-red-700 disabled:opacity-50">Xóa</button></div>}
                  </div>)}
                </div>}
              </div>
            );
          })}

          {totalWithLunar === 0 && (
            <div className="text-center py-10 text-stone-500 text-sm">
              Chưa có dữ liệu ngày giỗ Âm lịch nào khớp tìm kiếm.
            </div>
          )}

          {/* Deceased members without lunar death date recorded yet */}
          {missingLunarDate.length > 0 && (
            <div className="bg-stone-100 rounded-xl border border-stone-200 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowMissing((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between text-left text-xs font-semibold text-stone-700 hover:bg-stone-200/70 cursor-pointer"
              >
                <span>
                  🕯️ Đã mất nhưng chưa ghi nhận ngày giỗ Âm lịch ({missingLunarDate.length} người —
                  bấm để xem & bổ sung)
                </span>
                {showMissing ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {showMissing && (
                <div className="p-3 bg-white grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto">
                  {missingLunarDate.map((m) => (
                    <div
                      key={m.id}
                      onClick={() => {
                        onSelectMember(m);
                        onClose();
                      }}
                      className="p-2 rounded-lg border border-stone-200 hover:border-red-400 hover:bg-red-50/40 cursor-pointer text-xs flex items-center justify-between"
                    >
                      <div>
                        <div className="font-bold text-stone-800">{m.ho_ten}</div>
                        <div className="text-[11px] text-stone-500">
                          Đời {m.doi} • {m.ngay_mat ? `Mất: ${m.ngay_mat}` : 'Chưa rõ ngày mất'}
                        </div>
                      </div>
                      <span className="text-[11px] text-red-700 font-semibold">Bổ sung</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
