import { useCallback, useEffect, useState } from 'react';
import { CalendarPlus, Plus, Save, Trash2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

export interface SharedLunarAnniversary {
  id: string;
  display_name: string;
  description: string;
  lunar_day: number;
  lunar_month: number;
  created_by: string;
}

type Draft = { id?: string; display_name: string; description: string; lunar_day: string; lunar_month: string };
const blank = (): Draft => ({ display_name: '', description: '', lunar_day: '14', lunar_month: '7' });

export function SharedAnniversaryModal({ open, isAdmin, editorName, onClose, onChanged }: {
  open: boolean; isAdmin: boolean; editorName: string; onClose: () => void; onChanged?: () => void;
}) {
  const [rows, setRows] = useState<SharedLunarAnniversary[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([blank()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error: e } = await supabase.from('shared_lunar_anniversaries').select('*').order('lunar_month').order('lunar_day');
    if (e) { setError(e.message); return; }
    setRows((data ?? []) as SharedLunarAnniversary[]);
  }, []);
  useEffect(() => { if (open) { setError(''); void load(); } }, [open, load]);

  if (!open) return null;
  const updateDraft = (index: number, patch: Partial<Draft>) =>
    setDrafts(prev => prev.map((row, i) => i === index ? { ...row, ...patch } : row));

  const saveDrafts = async () => {
    if (!supabase || !isAdmin) return;
    const valid = drafts.filter(d => d.display_name.trim());
    if (!valid.length) { setError('Nhập tên hiển thị cho ít nhất một ngày giỗ.'); return; }
    for (const d of valid) {
      const day = Number(d.lunar_day), month = Number(d.lunar_month);
      if (!Number.isInteger(day) || day < 1 || day > 30 || !Number.isInteger(month) || month < 1 || month > 12) {
        setError('Ngày âm lịch phải từ 1–30 và tháng từ 1–12.'); return;
      }
    }
    setBusy(true); setError('');
    try {
      const payload = valid.map(d => ({
        display_name: d.display_name.trim(),
        description: d.description.trim(),
        lunar_day: Number(d.lunar_day),
        lunar_month: Number(d.lunar_month),
        created_by: editorName.trim(),
      }));
      const { error: e } = await supabase.from('shared_lunar_anniversaries').insert(payload);
      if (e) throw e;
      setDrafts([blank()]); await load(); onChanged?.();
    } catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được ngày giỗ chung.'); }
    finally { setBusy(false); }
  };

  const remove = async (id: string) => {
    if (!supabase || !isAdmin || !window.confirm('Xóa ngày giỗ chung này?')) return;
    const { error: e } = await supabase.from('shared_lunar_anniversaries').delete().eq('id', id);
    if (e) setError(e.message); else { await load(); onChanged?.(); }
  };
  const update = async (row: SharedLunarAnniversary) => {
    if (!supabase || !isAdmin) return;
    const day = window.prompt('Ngày âm lịch (1–30):', String(row.lunar_day));
    if (day === null) return;
    const month = window.prompt('Tháng âm lịch (1–12):', String(row.lunar_month));
    if (month === null) return;
    const name = window.prompt('Tên hiển thị:', row.display_name);
    if (name === null) return;
    const description = window.prompt('Ghi chú:', row.description);
    if (description === null) return;
    const parsedDay = Number(day), parsedMonth = Number(month);
    if (!Number.isInteger(parsedDay) || parsedDay < 1 || parsedDay > 30 || !Number.isInteger(parsedMonth) || parsedMonth < 1 || parsedMonth > 12 || !name.trim()) {
      setError('Tên hiển thị không được để trống; ngày phải từ 1–30 và tháng từ 1–12.'); return;
    }
    const { error: e } = await supabase.from('shared_lunar_anniversaries').update({
      lunar_day: parsedDay, lunar_month: parsedMonth, display_name: name.trim(), description: description.trim(), updated_at: new Date().toISOString(),
    }).eq('id', row.id);
    if (e) setError(e.message); else { await load(); onChanged?.(); }
  };

  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-3">
    <section role="dialog" aria-modal="true" aria-label="Giỗ chung tổ tiên" className="w-full max-w-xl max-h-[90vh] overflow-hidden rounded-2xl border border-amber-300 bg-[#fffdf8] shadow-2xl flex flex-col">
      <header className="flex items-center gap-2 bg-gradient-to-r from-red-950 to-red-800 px-4 py-3 text-amber-50">
        <CalendarPlus className="h-5 w-5"/><h2 className="flex-1 font-extrabold">Giỗ chung tổ tiên</h2>
        <button onClick={onClose} aria-label="Đóng"><X className="h-5 w-5"/></button>
      </header>
      <div className="overflow-y-auto p-4 space-y-4">
        <p className="text-xs text-stone-600">Ngày giỗ âm lịch dùng chung cho các vị tổ tiên chưa rõ ngày mất chính xác. Dữ liệu lưu riêng, không tạo thẻ người trong gia phả.</p>
        {rows.map(row => <article key={row.id} className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
          <div className="flex items-start gap-2"><div className="min-w-0 flex-1"><div className="font-bold text-red-950">{row.display_name}</div><div className="text-xs text-stone-600">Ngày {row.lunar_day}/{row.lunar_month} ÂL{row.description ? ' • ' + row.description : ''}</div></div>
            {isAdmin && <><button onClick={() => void update(row)} className="text-xs font-bold text-blue-800">Sửa</button><button onClick={() => void remove(row.id)} aria-label="Xóa"><Trash2 className="h-4 w-4 text-red-700"/></button></>}
          </div>
        </article>)}
        {rows.length === 0 && <p className="text-center text-sm text-stone-500">Chưa có ngày giỗ chung.</p>}
        {isAdmin && <>
          <div className="flex items-center justify-between"><h3 className="font-extrabold text-stone-800">Thêm ngày giỗ chung</h3><button onClick={() => setDrafts(prev => [...prev, blank()])} className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-3 py-2 text-xs font-bold text-amber-950"><Plus className="h-4 w-4"/> Thêm dòng</button></div>
          {drafts.map((d, i) => <div key={i} className="rounded-xl border border-stone-200 p-3 space-y-2">
            <input value={d.display_name} onChange={e => updateDraft(i,{display_name:e.target.value})} placeholder="Tên hiển thị, ví dụ: Giỗ chung các vị Tiền hiền" className="w-full rounded-lg border p-2 text-sm"/>
            <input value={d.description} onChange={e => updateDraft(i,{description:e.target.value})} placeholder="Ghi chú (không bắt buộc)" className="w-full rounded-lg border p-2 text-sm"/>
            <div className="grid grid-cols-2 gap-2"><label className="text-xs font-semibold">Ngày âm lịch<input type="number" min="1" max="30" value={d.lunar_day} onChange={e => updateDraft(i,{lunar_day:e.target.value})} className="mt-1 w-full rounded-lg border p-2 text-sm"/></label><label className="text-xs font-semibold">Tháng âm lịch<input type="number" min="1" max="12" value={d.lunar_month} onChange={e => updateDraft(i,{lunar_month:e.target.value})} className="mt-1 w-full rounded-lg border p-2 text-sm"/></label></div>
          </div>)}
          <button disabled={busy} onClick={() => void saveDrafts()} className="w-full inline-flex justify-center items-center gap-2 rounded-xl bg-red-900 px-4 py-3 text-sm font-extrabold text-white disabled:opacity-50"><Save className="h-4 w-4"/>{busy ? 'Đang lưu…' : 'Lưu các ngày giỗ chung'}</button>
        </>}
        {error && <p role="alert" className="rounded-lg bg-red-50 p-2 text-xs text-red-800">{error}</p>}
      </div>
    </section>
  </div>;
}
