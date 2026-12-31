import React, { useMemo, useState } from 'react';
import { Calendar, ChevronDown, ChevronUp, Flame, Search, X } from 'lucide-react';
import { Member } from '../types/genealogy';
import type { SharedLunarAnniversary } from './SharedAnniversaryModal';
import { buildLunarAnniversaryCalendar, LUNAR_MONTH_NAMES } from '../utils/genealogyRules';
import type { GioRemindDays } from '../utils/gioReminder';
import { GioReminderPanel } from './GioReminderPanel';

interface LunarCalendarModalProps {
  open: boolean;
  members: Member[];
  sharedAnniversaries?: SharedLunarAnniversary[];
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

  const { byMonth, missingLunarDate } = useMemo(
    () => buildLunarAnniversaryCalendar(members),
    [members]
  );

  if (!open) return null;

  const totalWithLunar = Object.values(byMonth).reduce((sum, list) => sum + list.length, 0) + sharedAnniversaries.length;
  const qLower = query.trim().toLocaleLowerCase('vi-VN');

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
                {LUNAR_MONTH_NAMES[m]} ({byMonth[m].length + sharedAnniversaries.filter(item => item.lunar_month === m).length})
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
          {monthsToShow.map((m) => {
            const sharedItems = sharedAnniversaries.filter(item =>
              item.lunar_month === m &&
              (!qLower || item.display_name.toLocaleLowerCase('vi-VN').includes(qLower) ||
                item.description.toLocaleLowerCase('vi-VN').includes(qLower))
            );
            const items = byMonth[m].filter(
              (it) =>
                !qLower ||
                it.member.ho_ten.toLocaleLowerCase('vi-VN').includes(qLower) ||
                it.rawText.toLocaleLowerCase('vi-VN').includes(qLower)
            );
            const combined = [
              ...items.map(item => ({ kind: 'member' as const, day: item.day, member: item.member, details: item })),
              ...sharedItems.map(item => ({ kind: 'shared' as const, day: item.lunar_day, anniversary: item })),
            ].sort((a, b) => a.day - b.day);
            if (combined.length === 0) return null;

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
                    {combined.length} ngày giỗ
                  </span>
                </div>
                <div className="divide-y divide-stone-100">
                  {combined.map((entry) => {
                    if (entry.kind === 'member') {
                      const item = entry.details;
                      return (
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
                                onChange={(e) => onToggleGioSelected(item.member.id, e.target.checked)}
                                className="w-4 h-4 accent-red-800 cursor-pointer"
                              />
                              Nhắc tôi
                            </label>
                          )}
                          <span className="text-[11px] sm:text-xs text-red-800 font-bold shrink-0 rounded-full bg-red-50 px-2.5 py-1">
                            Xem thẻ →
                          </span>
                        </div>
                      );
                    }
                    const item = entry.anniversary;
                    return (
                      <div key={`shared-${item.id}`} className="lunar-day-row px-3 sm:px-4 py-2 bg-amber-50/60 flex flex-wrap md:flex-nowrap items-center justify-between gap-2 sm:gap-3">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="lunar-day-badge w-[58px] h-11 rounded-xl bg-gradient-to-br from-red-800 to-red-950 text-white flex flex-col items-center justify-center shrink-0 shadow-sm">
                            <span className="text-xs font-bold leading-none">{String(item.lunar_day).padStart(2, '0')}/{String(item.lunar_month).padStart(2, '0')}</span>
                            <span className="text-[9px] opacity-80 mt-0.5">Âm lịch</span>
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-[13px] sm:text-sm text-stone-900">{item.display_name} <span className="text-[10px] rounded bg-amber-200 px-1.5 py-0.5 text-amber-950">GIỖ CHUNG</span></div>
                            <div className="text-[11px] sm:text-xs text-stone-500">{item.description || 'Ngày giỗ chung tổ tiên chưa rõ ngày mất chính xác'}</div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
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
