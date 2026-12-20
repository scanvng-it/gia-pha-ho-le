import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Megaphone, Send, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

type ChatMessage = {
  id: string;
  sender_name: string;
  sender_role: 'admin' | 'member';
  message: string;
  message_type: 'chat' | 'announcement';
  created_at: string;
};

type Props = {
  role: 'admin' | 'member' | null;
  editorName: string;
  onEditorNameChange: (name: string) => void;
};

const LAST_SEEN_KEY = 'gia_pha_family_chat_last_seen_v1';

export function FamilyGroupChat({ role, editorName, onEditorNameChange }: Props) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [announcementTitle, setAnnouncementTitle] = useState('');
  const [confirmAnnouncement, setConfirmAnnouncement] = useState(false);
  const [messageType, setMessageType] = useState<'chat' | 'announcement'>('chat');
  const [unread, setUnread] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadMessages = useCallback(async () => {
    if (!supabase || !role) return;
    const { data, error: loadError } = await supabase
      .from('family_chat_messages')
      .select('id,sender_name,sender_role,message,message_type,created_at')
      .order('created_at', { ascending: true })
      .limit(200);
    if (loadError) {
      setError('Chưa tải được phòng chat. Vui lòng thử tải lại.');
      return;
    }
    const rows = (data ?? []) as ChatMessage[];
    setMessages(rows);
    if (!open) {
      let lastSeen = 0;
      try { lastSeen = Number(localStorage.getItem(LAST_SEEN_KEY) || 0); } catch { /* ignore */ }
      setUnread(rows.filter((item) => new Date(item.created_at).getTime() > lastSeen).length);
    }
  }, [open, role]);

  useEffect(() => {
    const openFromNotice = () => setOpen(true);
    window.addEventListener('gia-pha-open-family-chat', openFromNotice);
    return () => window.removeEventListener('gia-pha-open-family-chat', openFromNotice);
  }, []);

  useEffect(() => {
    if (!role) return;
    void loadMessages();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadMessages();
    }, 6000);
    const onFocus = () => void loadMessages();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [loadMessages, role]);

  useEffect(() => {
    if (!open) return;
    try { localStorage.setItem(LAST_SEEN_KEY, String(Date.now())); } catch { /* ignore */ }
    setUnread(0);
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [open, messages.length]);

  const send = async () => {
    const body = draft.trim();
    const title = announcementTitle.trim();
    const text = messageType === 'announcement' && role === 'admin'
      ? `${title}\n\n${body}`.trim()
      : body;
    const name = editorName.trim();
    if (!supabase || !role || !body || !name || sending) return;
    if (role === 'admin' && messageType === 'announcement' && !confirmAnnouncement) {
      setConfirmAnnouncement(true);
      return;
    }
    setConfirmAnnouncement(false);
    setSending(true);
    setError('');
    const { error: sendError } = await supabase.from('family_chat_messages').insert({
      sender_name: name.slice(0, 80),
      sender_role: role,
      message: text.slice(0, 3000),
      message_type: role === 'admin' ? messageType : 'chat',
    });
    setSending(false);
    if (sendError) {
      setError('Gửi tin chưa thành công. Kiểm tra kết nối rồi thử lại.');
      return;
    }
    setDraft('');
    setAnnouncementTitle('');
    await loadMessages();
  };

  const latestMessages = useMemo(() => messages.slice(-200), [messages]);

  if (!role) return null;

  return (
    <>
      {!open && <button type="button" onClick={() => setOpen(true)} className="fixed bottom-20 right-4 z-[64] inline-flex items-center gap-2 rounded-full border border-amber-300 bg-red-950 px-4 py-3 text-xs font-extrabold text-amber-100 shadow-xl"><Megaphone className="h-4 w-4" /> Tin nhắn & thông báo{unread > 0 ? ` (${unread})` : ''}</button>}
      {open && (
        <section className="fixed inset-2 z-[90] mx-auto flex max-w-2xl flex-col overflow-hidden rounded-2xl border border-amber-400/60 bg-[#fffaf0] shadow-2xl sm:inset-x-4 sm:inset-y-6">
          <header className="flex items-center justify-between gap-3 bg-red-950 px-4 py-3 text-amber-50">
            <div>
              <h2 className="font-extrabold">Phòng chat chung gia đình</h2>
              <p className="text-xs text-amber-200">Mọi thành viên và Admin đều xem được tin nhắn</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-2 hover:bg-white/10" aria-label="Đóng chat"><X className="h-5 w-5" /></button>
          </header>

          <div className="border-b border-amber-200 bg-amber-50 p-3">
            <label className="mb-1 block text-xs font-bold text-stone-700">Tên hiển thị của bạn (có thể sửa)</label>
            <input
              value={editorName}
              onChange={(event) => onEditorNameChange(event.target.value)}
              maxLength={80}
              placeholder="Nhập tên để mọi người biết ai gửi"
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-red-700"
            />
            <p className="mt-1 text-[11px] text-stone-500">Tên này dùng chung với mục “Người sửa” trên thiết bị này. Đây là tên hiển thị, không phải xác minh danh tính.</p>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-3 sm:p-4">
            {latestMessages.length === 0 && <p className="py-10 text-center text-sm text-stone-500">Chưa có tin nhắn. Hãy gửi lời chào đầu tiên!</p>}
            {latestMessages.map((item) => (
              <article key={item.id} className={item.message_type === 'announcement' ? 'rounded-xl border border-amber-400 bg-amber-100 p-3' : 'rounded-xl border border-stone-200 bg-white p-3'}>
                <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
                  <strong className="text-red-950">[{item.sender_name}]</strong>
                  {item.sender_role === 'admin' && <span className="rounded bg-red-900 px-2 py-0.5 font-bold text-white">Admin</span>}
                  {item.message_type === 'announcement' && <span className="inline-flex items-center gap-1 rounded bg-amber-300 px-2 py-0.5 font-bold text-amber-950"><Megaphone className="h-3 w-3" /> THÔNG BÁO</span>}
                  <time className="ml-auto text-stone-500">{new Date(item.created_at).toLocaleString('vi-VN')}</time>
                </div>
                {item.message_type === 'announcement' ? (() => { const parts = item.message.split(/\\n\\s*\\n/); return <><p className="font-extrabold text-amber-950">{parts[0]}</p><p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-stone-800">{parts.slice(1).join('\\n\\n')}</p></>; })() : <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-stone-800">{item.message}</p>}
              </article>
            ))}
            <div ref={bottomRef} />
          </div>

          {error && <p className="px-3 pb-2 text-xs font-semibold text-rose-700">{error}</p>}
          {role === 'admin' && (
            <div className="flex gap-2 border-t border-amber-200 px-3 pt-2">
              <button type="button" onClick={() => setMessageType('chat')} className={messageType === 'chat' ? 'rounded-lg bg-red-900 px-3 py-2 text-xs font-bold text-white' : 'rounded-lg bg-stone-200 px-3 py-2 text-xs font-bold text-stone-700'}>Tin nhắn</button>
              <button type="button" onClick={() => setMessageType('announcement')} className={messageType === 'announcement' ? 'rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-amber-950' : 'rounded-lg bg-stone-200 px-3 py-2 text-xs font-bold text-stone-700'}>Thông báo toàn họ</button>
            </div>
          )}
          <form onSubmit={(event) => { event.preventDefault(); void send(); }} className="flex flex-col gap-2 border-t border-amber-200 p-3">
            {role === 'admin' && messageType === 'announcement' && <input value={announcementTitle} onChange={(event) => setAnnouncementTitle(event.target.value)} maxLength={120} placeholder="Tiêu đề thông báo chung" className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-red-700" />}
            <div className="flex items-end gap-2">
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={3000}
              rows={2}
              placeholder={editorName.trim() ? (messageType === 'announcement' && role === 'admin' ? 'Nội dung thông báo gửi đến tất cả thành viên...' : 'Viết tin nhắn...') : 'Nhập tên hiển thị phía trên trước...'}
              className="min-h-[44px] flex-1 resize-y rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-red-700"
            />
            <button type="submit" disabled={!draft.trim() || !editorName.trim() || (role === 'admin' && messageType === 'announcement' && !announcementTitle.trim()) || sending} className="inline-flex h-11 items-center gap-2 rounded-xl bg-red-900 px-4 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">
              <Send className="h-4 w-4" /> {messageType === 'announcement' && role === 'admin' ? 'Gửi thông báo' : 'Gửi'}
            </button>
            </div>
          </form>
          {confirmAnnouncement && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"><div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"><h3 className="font-extrabold text-stone-900">Xác nhận gửi thông báo chung?</h3><p className="mt-2 text-sm text-stone-600">Thông báo này sẽ hiển thị với tất cả thành viên trong ứng dụng.</p><p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm font-bold text-amber-950">{announcementTitle}</p><div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => setConfirmAnnouncement(false)} className="rounded-lg bg-stone-100 px-3 py-2 text-sm font-bold text-stone-700">Hủy</button><button type="button" onClick={() => void send()} className="rounded-lg bg-red-900 px-3 py-2 text-sm font-bold text-white">Xác nhận gửi</button></div></div></div>}
        </section>
      )}
    </>
  );
}
