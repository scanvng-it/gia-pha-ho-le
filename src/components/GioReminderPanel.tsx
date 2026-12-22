import { useMemo, useState } from 'react';
import { Bell, CalendarPlus, Download, Trash2 } from 'lucide-react';
import { MemberEditorIdentityRequest } from './MemberEditorIdentityRequest';
import type { Member } from '../types/genealogy';
import {
  canRemindGio,
  downloadGioIcs,
  GioRemindDays,
  googleCalendarGioUrl,
  nextGioSolarDate,
} from '../utils/gioReminder';

interface Props {
  members: Member[];
  selectedIds: string[];
  remindDays: GioRemindDays;
  editorName?: string;
  editorIdentityId?: string;
  showIdentityRequest?: boolean;
  isAdmin?: boolean;
  onAdminRename?: (name: string) => Promise<void>;
  onRemindDaysChange: (days: GioRemindDays) => void;
  onClearSelected: () => void;
  onToggleSelected: (memberId: string, selected: boolean) => void;
  showToast?: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

/**
 * Nhắc giỗ cá nhân: thiết lập nhắc trước và nối lịch cho các giỗ đã chọn
 * (Google Calendar từng giỗ / tải file .ics 5 năm). Chưa chọn ai thì
 * banner "Giỗ sắp tới" hiện tất cả như cũ.
 */
export function GioReminderPanel({
  members,
  selectedIds,
  remindDays,
  editorName,
  editorIdentityId,
  showIdentityRequest = false,
  isAdmin = false,
  onAdminRename,
  onRemindDaysChange,
  onClearSelected,
  onToggleSelected,
  showToast,
}: Props) {
  const [msg, setMsg] = useState('');
  const [adminRenameOpen, setAdminRenameOpen] = useState(false);
  const [adminNameDraft, setAdminNameDraft] = useState(editorName ?? '');
  const [adminRenameBusy, setAdminRenameBusy] = useState(false);
  const selected = useMemo(
    () =>
      members
        .filter((m) => selectedIds.includes(m.id) && canRemindGio(m))
        .sort((a, b) => {
          const da = nextGioSolarDate(a)?.getTime() ?? Infinity;
          const db = nextGioSolarDate(b)?.getTime() ?? Infinity;
          return da - db;
        }),
    [members, selectedIds],
  );

  return (
    <section className="lunar-reminder-panel rounded-2xl border border-amber-300/70 bg-gradient-to-br from-amber-50 via-white to-orange-50/60 p-3 sm:p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-bold text-amber-950 text-sm">
          <Bell className="w-4 h-4" /> Nhắc giỗ của riêng bạn
          {editorName?.trim() ? ` (${editorName.trim()})` : ''}
        </h3>
        {isAdmin && onAdminRename && (
          <button type="button" onClick={() => { setAdminNameDraft(editorName ?? ''); setAdminRenameOpen(true); }} className="min-h-[36px] rounded-lg border border-red-300 bg-white px-3 py-2 text-[11px] font-extrabold text-red-900 shadow-sm hover:bg-red-50">
            Đổi tên Admin
          </button>
        )}
        {showIdentityRequest && editorIdentityId && <MemberEditorIdentityRequest currentEditorId={editorIdentityId} editorName={editorName ?? ''} showToast={showToast} watchResults={false} />}
      </div>
      {adminRenameOpen && isAdmin && onAdminRename && (
        <div className="fixed inset-0 z-[220] flex items-center justify-center bg-black/45 p-3" onClick={() => !adminRenameBusy && setAdminRenameOpen(false)}>
          <section role="dialog" aria-modal="true" aria-label="Đổi tên Admin" onClick={event => event.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-amber-950">Đổi tên Admin</h3>
              <button type="button" disabled={adminRenameBusy} onClick={() => setAdminRenameOpen(false)} className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-stone-700">Đóng</button>
            </div>
            <p className="mt-2 text-xs text-stone-700">Tên người sửa hiện tại: <strong>{editorName || 'Chưa đặt tên'}</strong></p>
            <label className="mt-3 block text-xs font-bold text-stone-800">Họ tên Admin mới</label>
            <input autoFocus value={adminNameDraft} maxLength={80} disabled={adminRenameBusy} onChange={event => setAdminNameDraft(event.target.value)} placeholder="Nhập đầy đủ họ tên (ít nhất 2 từ)" className="mt-1 w-full rounded-lg border border-stone-300 bg-white p-3 text-sm" />
            <button type="button" disabled={adminRenameBusy || !adminNameDraft.trim()} onClick={async () => {
              const fullName = adminNameDraft.trim().replace(/\\s+/g, ' ');
              if (fullName.split(/\\s+/).length < 2) { setMsg('Vui lòng nhập đầy đủ họ tên (ít nhất 2 từ).'); return; }
              setAdminRenameBusy(true);
              try { await onAdminRename(fullName); setAdminRenameOpen(false); setMsg('Đã đổi tên Admin trên thiết bị này.'); showToast?.('Đã đổi tên Admin thành công.', 'success'); }
              catch (error) { setMsg(error instanceof Error ? error.message : 'Không đổi được tên Admin. Vui lòng thử lại.'); }
              finally { setAdminRenameBusy(false); }
            }} className="mt-4 min-h-11 w-full rounded-lg bg-red-900 px-3 py-2.5 text-sm font-extrabold text-white disabled:opacity-50">{adminRenameBusy ? 'Đang lưu…' : 'Lưu tên Admin'}</button>
          </section>
        </div>
      )}
      <p className="mt-1.5 text-[11px] sm:text-xs text-stone-600 leading-relaxed">
        Tích chọn người muốn nhắc giỗ trong danh sách lịch giỗ phía dưới hoặc trong thẻ chi tiết
        của người đã mất. Lựa chọn lưu trên máy này. Chưa chọn ai thì banner "Giỗ sắp tới" hiện
        tất cả như cũ; đã chọn thì banner chỉ hiện các giỗ bạn chọn.
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs">
        <span className="font-bold text-stone-800">Nhắc trước:</span>
        {([1, 3, 7] as GioRemindDays[]).map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => onRemindDaysChange(d)}
            className={`px-3 py-1.5 rounded-full border font-bold cursor-pointer transition-colors ${
              remindDays === d
                ? 'bg-red-800 text-white border-red-800'
                : 'bg-white text-stone-800 border-stone-300 hover:bg-stone-50'
            }`}
          >
            {d} ngày
          </button>
        ))}
        <span className="text-stone-600">
          Đã chọn <strong>{selected.length}</strong> giỗ
        </span>
        {selectedIds.length > 0 && (
          <button
            type="button"
            onClick={() => {
              onClearSelected();
              setMsg('Đã xóa lựa chọn — banner Giỗ sắp tới hiện tất cả như cũ.');
            }}
            className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Xóa lựa chọn / Hiện tất cả
          </button>
        )}
      </div>

      {selected.length > 0 && (
        <>
          <ul className="mt-3 grid grid-cols-1 gap-1.5">
            {selected.map((m) => {
              const solar = nextGioSolarDate(m);
              const url = googleCalendarGioUrl(m, remindDays);
              return (
                <li
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-900/10 bg-white/90 px-3 py-2.5 text-xs shadow-sm"
                >
                  <span className="min-w-0">
                    <strong className="text-stone-900">{m.ho_ten}</strong>{' '}
                    <span className="text-stone-600">
                      Giỗ {m.ngay_gio_am} ÂL
                      {solar &&
                        ` — lần tới ${solar.getDate()}/${solar.getMonth() + 1}/${solar.getFullYear()} DL`}
                    </span>
                  </span>
                  {url && (
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-bold inline-flex items-center gap-1 shrink-0"
                      title="Mở Google Calendar với sự kiện giỗ điền sẵn (lần giỗ tới)"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" /> Thêm vào Google Calendar
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const fileName = downloadGioIcs(selected, remindDays);
                const text = `Đã tải ${fileName}: ${selected.length} giỗ × 5 năm tới, nhắc trước ${remindDays} ngày. Mở file để thêm vào lịch máy.`;
                setMsg(text);
                showToast?.(text, 'success');
              }}
              className="px-3.5 py-2 rounded-xl bg-red-800 hover:bg-red-900 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Tải file lịch máy (.ics) — 5 năm tới
            </button>
            <span className="text-[11px] text-stone-600 max-w-md">
              Link Google Calendar mở form điền sẵn lần giỗ tới; Google không cho đặt sẵn thông
              báo qua link nên khi bấm Lưu hãy đặt thông báo trước {remindDays} ngày (đã ghi trong
              mô tả sự kiện). File .ics đã có sẵn nhắc trước {remindDays} ngày.
            </span>
          </div>
        </>
      )}
      {msg && <p className="mt-2 text-xs font-semibold text-stone-800">{msg}</p>}
    </section>
  );
}
