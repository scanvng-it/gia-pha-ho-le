import React, { useEffect, useMemo, useState } from 'react';
import { Megaphone, Send, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { Member } from '../types/genealogy';

type Props = {
  role: 'admin' | 'member' | null;
  editorName: string;
  members: Member[];
};

/** Hộp soạn và gửi thông báo chung cho các thành viên. */
export function FamilyGroupChat({ role, editorName, members }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [title, setTitle] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const sortedMembers = useMemo(
    () => [...members].filter((member) => member.ho_ten?.trim()).sort((a, b) => a.ho_ten.localeCompare(b.ho_ten, 'vi')),
    [members],
  );
  const visibleMembers = useMemo(() => {
    const query = memberSearch.trim().toLocaleLowerCase('vi');
    return query ? sortedMembers.filter((member) => member.ho_ten.toLocaleLowerCase('vi').includes(query)) : sortedMembers;
  }, [memberSearch, sortedMembers]);

  useEffect(() => {
    const openComposer = () => { if (role === 'admin') setOpen(true); };
    window.addEventListener('gia-pha-open-family-chat', openComposer);
    return () => window.removeEventListener('gia-pha-open-family-chat', openComposer);
  }, [role]);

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
  };

  if (role !== 'admin') return null;
  return <>
    {open && <section className="fixed inset-3 z-[90] mx-auto flex max-w-xl flex-col self-start overflow-hidden rounded-2xl border border-amber-400/60 bg-[#fffaf0] shadow-2xl sm:inset-x-4 sm:inset-y-20">
      <header className="flex items-center justify-between gap-3 bg-red-950 px-4 py-3 text-amber-50">
        <div className="flex items-center gap-2"><Megaphone className="h-5 w-5"/><div><h2 className="font-extrabold">Soạn thông báo chung</h2><p className="text-xs text-amber-200">Gửi đến các thành viên khi họ mở ứng dụng</p></div></div>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-2 hover:bg-white/10" aria-label="Đóng"><X className="h-5 w-5"/></button>
      </header>
      <form onSubmit={(event) => { event.preventDefault(); void send(); }} className="space-y-3 overflow-y-auto p-4">
        <p className="text-xs text-stone-600">Thông báo sẽ xuất hiện trong chuông “Thông báo của thiết bị này” khi thành viên mở ứng dụng. Không gửi thông báo khi ứng dụng đã đóng.</p>
        <section className="rounded-xl border border-amber-200 bg-white p-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-stone-800">Danh sách thành viên nhận thông báo</h3>
            <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">{sortedMembers.length} người</span>
          </div>
          <input value={memberSearch} onChange={(event) => setMemberSearch(event.target.value)} placeholder="Tìm tên thành viên..." className="mt-2 w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm"/>
          <div className="mt-2 max-h-44 overflow-y-auto rounded-lg border border-stone-100">
            {visibleMembers.length ? visibleMembers.map((member, index) => (
              <div key={member.id} className="flex items-center justify-between gap-2 border-b border-stone-100 px-3 py-2 text-sm last:border-b-0">
                <span className="min-w-0 truncate text-stone-800">{member.ho_ten}</span>
                <span className="shrink-0 text-xs text-stone-400">Đời {member.doi}</span>
              </div>
            )) : <p className="px-3 py-3 text-center text-xs text-stone-500">Không tìm thấy thành viên.</p>}
          </div>
          <p className="mt-2 text-[11px] text-stone-500">Đây là danh sách người trong gia phả. Thông báo chung được lưu một lần và hiển thị trên thiết bị của thành viên khi họ mở ứng dụng.</p>
        </section>
        <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder="Tiêu đề thông báo" className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2.5 text-sm"/>
        <textarea value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={2800} rows={5} placeholder="Nội dung thông báo gửi đến cả họ..." className="w-full resize-y rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm"/>
        {error && <p className="text-xs font-semibold text-rose-700">{error}</p>}
        <button type="submit" disabled={!title.trim() || !draft.trim() || !editorName.trim() || sending} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-900 px-4 py-3 text-sm font-bold text-white disabled:opacity-40"><Send className="h-4 w-4"/>{sending ? 'Đang gửi…' : 'Gửi thông báo chung'}</button>
      </form>
    </section>}
    {confirm && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"><div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"><h3 className="font-extrabold text-stone-900">Xác nhận gửi thông báo chung?</h3><p className="mt-2 text-sm text-stone-600">Thông báo này sẽ xuất hiện trong chuông thông báo của các thành viên khi họ mở ứng dụng.</p><p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm font-bold text-amber-950">{title}</p><div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => setConfirm(false)} className="rounded-lg bg-stone-100 px-3 py-2 text-sm font-bold text-stone-700">Hủy</button><button type="button" onClick={() => void send()} className="rounded-lg bg-red-900 px-3 py-2 text-sm font-bold text-white">Xác nhận gửi</button></div></div></div>}
  </>;
}
