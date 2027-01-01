import React, { useState } from 'react';
import { CalendarPlus, Plus, Save, Trash2, X } from 'lucide-react';
import type { SharedAnniversary } from '../types/genealogy';
import { LUNAR_MONTH_NAMES } from '../utils/genealogyRules';

type Draft = { name: string; note: string; lunar_day: string; lunar_month: string };
const blankDraft = (): Draft => ({ name: '', note: '', lunar_day: '14', lunar_month: '7' });

export function SharedAnniversaryModal({ open, isAdmin, items, onClose, onSave }: {
  open: boolean;
  isAdmin: boolean;
  items: SharedAnniversary[];
  onClose: () => void;
  onSave: (items: SharedAnniversary[]) => Promise<void>;
}) {
  const [drafts, setDrafts] = useState<Draft[]>([blankDraft()]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;
  const updateDraft = (index: number, patch: Partial<Draft>) =>
    setDrafts((prev) => prev.map((row, i) => i === index ? { ...row, ...patch } : row));
  const reset = () => { setDrafts([blankDraft()]); setEditingId(null); setError(''); };
  const save = async () => {
    const valid = drafts.filter((row) => row.name.trim());
    if (!valid.length) { setError('Nhập tên hiển thị cho ít nhất một ngày giỗ.'); return; }
    const prepared: SharedAnniversary[] = [];
    for (const row of valid) {
      const day = Number(row.lunar_day), month = Number(row.lunar_month);
      if (!Number.isInteger(day) || day < 1 || day > 30 || !Number.isInteger(month) || month < 1 || month > 12) {
        setError('Ngày âm lịch phải từ 1–30 và tháng từ 1–12.'); return;
      }
      const id = editingId || (typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : '00000000-0000-4000-8000-' + Date.now().toString().padStart(12, '0').slice(-12));
      prepared.push({ id, name: row.name.trim(), note: row.note.trim(), lunar_day: day, lunar_month: month });
    }
    setBusy(true); setError('');
    try {
      const next = editingId
        ? items.map((item) => item.id === editingId ? prepared[0] : item)
        : [...items, ...prepared];
      await onSave(next);
      reset();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không lưu được ngày giỗ chung.');
    } finally { setBusy(false); }
  };
  const edit = (item: SharedAnniversary) => {
    setEditingId(item.id);
    setDrafts([{ name: item.name, note: item.note || '', lunar_day: String(item.lunar_day), lunar_month: String(item.lunar_month) }]);
    setError('');
  };
  const remove = async (id: string) => {
    if (!window.confirm('Xóa ngày giỗ chung này khỏi lịch dòng tộc?')) return;
    setBusy(true); setError('');
    try { await onSave(items.filter((item) => item.id !== id)); if (editingId === id) reset(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Không xóa được ngày giỗ chung.'); }
    finally { setBusy(false); }
  };

  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-3">
    <section role="dialog" aria-modal="true" aria-label="Giỗ chung tổ tiên" className="w-full max-w-xl max-h-[90vh] overflow-hidden rounded-2xl border border-amber-300 bg-[#fffdf8] shadow-2xl flex flex-col">
      <header className="flex items-center gap-2 bg-gradient-to-r from-red-950 to-red-800 px-4 py-3 text-amber-50">
        <CalendarPlus className="h-5 w-5"/><h2 className="flex-1 font-extrabold">Giỗ chung tổ tiên</h2>
        <button type="button" onClick={onClose} aria-label="Đóng"><X className="h-5 w-5"/></button>
      </header>
      <div className="overflow-y-auto p-4 space-y-4">
        <p className="text-xs text-stone-600">Ngày giỗ âm lịch dùng chung cho các vị tổ tiên chưa rõ ngày mất chính xác. Dữ liệu lưu riêng, không tạo thẻ người trong gia phả.</p>
        {items.map((item) => <article key={item.id} className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1"><div className="font-bold text-red-950">{item.name}</div><div className="text-xs text-stone-600">Ngày {item.lunar_day}/{item.lunar_month} ÂL{item.note ? ' • ' + item.note : ''}</div></div>
            {isAdmin && <><button type="button" disabled={busy} onClick={() => edit(item)} className="text-xs font-bold text-blue-800">Sửa</button><button type="button" disabled={busy} onClick={() => void remove(item.id)} aria-label="Xóa"><Trash2 className="h-4 w-4 text-red-700"/></button></>}
          </div>
        </article>)}
        {items.length === 0 && <p className="text-center text-sm text-stone-500">Chưa có ngày giỗ chung.</p>}
        {isAdmin && <>
          <div className="flex items-center justify-between gap-2"><h3 className="font-extrabold text-stone-800">{editingId ? 'Sửa ngày giỗ chung' : 'Thêm ngày giỗ chung'}</h3>{!editingId && <button type="button" onClick={() => setDrafts((prev) => [...prev, blankDraft()])} className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-3 py-2 text-xs font-bold text-amber-950"><Plus className="h-4 w-4"/> Thêm dòng</button>}</div>
          {drafts.map((draft, index) => <div key={index} className="rounded-xl border border-stone-200 p-3 space-y-2">
            <input value={draft.name} onChange={(e) => updateDraft(index, { name: e.target.value })} maxLength={160} placeholder="Tên hiển thị, ví dụ: Giỗ chung các vị Tiền hiền" className="w-full rounded-lg border p-2 text-sm"/>
            <input value={draft.note} onChange={(e) => updateDraft(index, { note: e.target.value })} maxLength={300} placeholder="Ghi chú (không bắt buộc)" className="w-full rounded-lg border p-2 text-sm"/>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs font-semibold">Ngày âm lịch<select value={draft.lunar_day} onChange={(e) => updateDraft(index, { lunar_day: e.target.value })} className="mt-1 w-full rounded-lg border bg-white p-2 text-sm">{Array.from({length:30},(_,i)=>i+1).map((day)=><option key={day} value={day}>{day}</option>)}</select></label>
              <label className="text-xs font-semibold">Tháng âm lịch<select value={draft.lunar_month} onChange={(e) => updateDraft(index, { lunar_month: e.target.value })} className="mt-1 w-full rounded-lg border bg-white p-2 text-sm">{Array.from({length:12},(_,i)=>i+1).map((month)=><option key={month} value={month}>{LUNAR_MONTH_NAMES[month]}</option>)}</select></label>
            </div>
          </div>)}
          <div className="flex gap-2"><button type="button" disabled={busy} onClick={() => void save()} className="flex-1 inline-flex justify-center items-center gap-2 rounded-xl bg-red-900 px-4 py-3 text-sm font-extrabold text-white disabled:opacity-50"><Save className="h-4 w-4"/>{busy ? 'Đang lưu…' : editingId ? 'Lưu thay đổi' : 'Lưu các ngày giỗ chung'}</button>{editingId && <button type="button" disabled={busy} onClick={reset} className="rounded-xl border px-3 text-sm">Hủy</button>}</div>
        </>}
        {!isAdmin && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">Thành viên xem danh sách ngày giỗ chung; Ban quản trị chịu trách nhiệm cập nhật.</p>}
        {error && <p role="alert" className="rounded-lg bg-red-50 p-2 text-xs text-red-800">{error}</p>}
      </div>
    </section>
  </div>;
}
