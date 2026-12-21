import React, { useCallback, useEffect, useState } from 'react';
import { Megaphone, Send, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

type Props = {
  role: 'admin' | 'member' | null;
  editorName: string;
  onEditorNameChange: (name: string) => void;
};

/** Chỉ còn hộp soạn thông báo; không tải lịch sử chat và không polling. */
type AnnouncementStat = { id: string; title: string; created_at: string; readers: Array<{reader_name:string;read_at:string;device_id:string}> };

export function FamilyGroupChat({ role, editorName }: Props) {
  const [open, setOpen] = useState(false);
  const [announcementStats, setAnnouncementStats] = useState<AnnouncementStat[]>([]);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState('');
  const [draft, setDraft] = useState('');
  const [title, setTitle] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const openComposer = () => { if (role === 'admin') setOpen(true); };
    window.addEventListener('gia-pha-open-family-chat', openComposer);
    return () => window.removeEventListener('gia-pha-open-family-chat', openComposer);
  }, [role]);

  const loadAnnouncementStats = useCallback(async () => {
    if (role !== 'admin' || !supabase || !editorName.trim()) return;
    setStatsLoading(true);
    setStatsError('');
    const { data: messages, error } = await supabase.from('family_chat_messages')
      .select('id,sender_name,message,created_at').eq('message_type','announcement')
      .eq('sender_role','admin').eq('sender_name',editorName.trim())
      .order('created_at',{ascending:false}).limit(30);
    if (error) { setAnnouncementStats([]); setStatsError(`Không tải được thông báo của Admin: ${error.message}`); setStatsLoading(false); return; }
    if (!messages?.length) { setAnnouncementStats([]); setStatsLoading(false); return; }
    const ids = messages.map((m) => m.id);
    const { data: receipts, error: receiptError } = await supabase.from('announcement_read_receipts')
      .select('announcement_id,reader_name,read_at,device_id').in('announcement_id',ids).order('read_at',{ascending:true});
    if (receiptError) setStatsError(`Không đọc được danh sách người đã xem: ${receiptError.message}`);
    const grouped = new Map<string, AnnouncementStat['readers']>();
    for (const row of receipts ?? []) {
      const list = grouped.get(row.announcement_id) ?? [];
      list.push({reader_name:row.reader_name,read_at:row.read_at,device_id:row.device_id});
      grouped.set(row.announcement_id,list);
    }
    setAnnouncementStats(messages.map((m) => ({
      id:m.id, title:String(m.message ?? '').split(/\\n\\s*\\n/)[0] || 'Thông báo chung',
      created_at:m.created_at, readers:grouped.get(m.id) ?? [],
    })));
    setStatsLoading(false);
  }, [role,editorName]);

  useEffect(() => {
    if (role !== 'admin') return;
    void loadAnnouncementStats();
    const client = supabase;
    if (!client) return;
    const channel = client.channel('gia-pha-announcement-read-receipts')
      .on('postgres_changes',{event:'*',schema:'public',table:'announcement_read_receipts'},() => { void loadAnnouncementStats(); })
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [role,loadAnnouncementStats]);

  const send = async () => {
    if (role !== 'admin' || !supabase || !editorName.trim() || !title.trim() || !draft.trim() || sending) return;
    if (!confirm) { setConfirm(true); return; }
    setConfirm(false);
    setSending(true);
    setError('');
    const { error: sendError } = await supabase.from('family_chat_messages').insert({
      sender_name: editorName.trim().slice(0, 80),
      sender_role: 'admin',
      message: `${title.trim()}\n\n${draft.trim()}`.slice(0, 3000),
      message_type: 'announcement',
    });
    setSending(false);
    if (sendError) { setError('Chưa gửi được thông báo. Vui lòng thử lại.'); return; }
    setDraft('');
    setTitle('');
    setOpen(false);
    void loadAnnouncementStats();
  };

  if (role !== 'admin') return null;
  return <>
    {open && <section className="fixed inset-3 z-[90] mx-auto flex max-w-xl flex-col self-start overflow-hidden rounded-2xl border border-amber-400/60 bg-[#fffaf0] shadow-2xl sm:inset-x-4 sm:inset-y-20">
      <header className="flex items-center justify-between gap-3 bg-red-950 px-4 py-3 text-amber-50">
        <div className="flex items-center gap-2"><Megaphone className="h-5 w-5"/><div><h2 className="font-extrabold">Soạn thông báo chung</h2><p className="text-xs text-amber-200">Gửi đến các thành viên khi họ mở ứng dụng</p></div></div>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-2 hover:bg-white/10" aria-label="Đóng"><X className="h-5 w-5"/></button>
      </header>
      <form onSubmit={(event) => { event.preventDefault(); void send(); }} className="space-y-3 p-4">
        <p className="text-xs text-stone-600">Thông báo sẽ xuất hiện trong chuông “Thông báo của thiết bị này”. Không gửi thông báo khi ứng dụng đã đóng.</p>
        <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder="Tiêu đề thông báo" className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2.5 text-sm"/>
        <textarea value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={2800} rows={5} placeholder="Nội dung thông báo gửi đến cả họ..." className="w-full resize-y rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm"/>
        {error && <p className="text-xs font-semibold text-rose-700">{error}</p>}
        <button type="submit" disabled={!title.trim() || !draft.trim() || !editorName.trim() || sending} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-900 px-4 py-3 text-sm font-bold text-white disabled:opacity-40"><Send className="h-4 w-4"/>{sending ? 'Đang gửi…' : 'Gửi thông báo chung'}</button>
      </form>
      <div className="min-h-0 overflow-y-auto border-t border-amber-200 bg-white p-4">
        <h3 className="text-sm font-extrabold text-stone-900">Lượt đọc thông báo của tôi</h3>
        <p className="mt-1 text-[11px] text-stone-500">Ghi nhận khi thành viên bấm “Đánh dấu đã xem” hoặc “Đã xem tất cả”.</p>
        {statsError && <p role="alert" className="mt-2 rounded-lg border border-rose-200 bg-rose-50 p-2 text-xs font-semibold text-rose-800">{statsError}</p>}
        {statsLoading ? <p className="mt-3 text-xs text-stone-500">Đang tải lượt đọc…</p> : announcementStats.length === 0
          ? <p className="mt-3 text-xs text-stone-500">Chưa có thông báo nào do {editorName || 'Admin này'} gửi.</p>
          : <div className="mt-3 space-y-3">{announcementStats.map((item) => <article key={item.id} className="rounded-xl border border-stone-200 p-3">
              <div className="flex items-start justify-between gap-2"><p className="text-xs font-bold text-stone-800">{item.title}</p><span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">{item.readers.length} lượt đọc</span></div>
              <p className="mt-1 text-[10px] text-stone-400">{new Date(item.created_at).toLocaleString('vi-VN')}</p>
              {item.readers.length ? <ul className="mt-2 space-y-1.5">{item.readers.map((reader) => <li key={item.id+':'+reader.device_id} className="flex items-center justify-between gap-2 text-[11px]"><span className="font-semibold text-stone-700">{reader.reader_name}</span><span className="shrink-0 text-stone-400">{new Date(reader.read_at).toLocaleString('vi-VN')}</span></li>)}</ul> : <p className="mt-2 text-[11px] text-stone-500">Chưa có thành viên xác nhận đã đọc.</p>}
            </article>)}</div>}
      </div>
    </section>}
    {confirm && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"><div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"><h3 className="font-extrabold text-stone-900">Xác nhận gửi thông báo chung?</h3><p className="mt-2 text-sm text-stone-600">Thông báo này sẽ xuất hiện trong chuông thông báo của các thành viên.</p><p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm font-bold text-amber-950">{title}</p><div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => setConfirm(false)} className="rounded-lg bg-stone-100 px-3 py-2 text-sm font-bold text-stone-700">Hủy</button><button type="button" onClick={() => void send()} className="rounded-lg bg-red-900 px-3 py-2 text-sm font-bold text-white">Xác nhận gửi</button></div></div></div>}
  </>;
}
