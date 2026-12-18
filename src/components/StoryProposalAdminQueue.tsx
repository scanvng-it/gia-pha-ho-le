import { useState } from 'react';
import { BookOpen, Check, Eye, X } from 'lucide-react';
import type { Member, MemberStory, MemberStoryProposal } from '../types/genealogy';

export function StoryProposalAdminQueue({
  proposals, members, stories, onReview, onOpenMember,
}: {
  proposals: MemberStoryProposal[];
  members: Member[];
  stories: MemberStory[];
  onReview: (id: string, approve: boolean, note: string) => Promise<void>;
  onOpenMember: (member: Member) => void;
}) {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const pending = proposals.filter((p) => p.status === 'PENDING');
  const review = async (id: string, approve: boolean) => {
    setBusy(id);
    try { await onReview(id, approve, notes[id] || ''); }
    catch (e) { window.alert(e instanceof Error ? e.message : 'Không xử lý được đề xuất.'); }
    finally { setBusy(null); }
  };
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} className="relative px-2.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-bold inline-flex items-center gap-1">
        <BookOpen className="w-3.5 h-3.5" /> Ký ức
        <span className="rounded-full bg-red-900 px-1.5 text-white text-[10px]">{pending.length}</span>
      </button>
      {open && <section className="fixed right-3 top-20 z-[80] flex max-h-[78vh] w-[min(32rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-xl border border-stone-200 bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b p-3">
          <div><h2 className="text-sm font-extrabold">Duyệt đề xuất ký ức</h2><p className="text-[11px] text-stone-500">{pending.length} đề xuất đang chờ</p></div>
          <button type="button" onClick={() => setOpen(false)} aria-label="Đóng"><X className="h-5 w-5" /></button>
        </header>
        <div className="overflow-y-auto p-3 space-y-3">
          {pending.length === 0 ? <p className="py-6 text-center text-sm text-stone-500">Không có đề xuất ký ức đang chờ.</p> : pending.map((p) => {
            const member = members.find((m) => m.id === p.member_id);
            const previousStory = p.story_id ? stories.find((story) => story.id === p.story_id) : undefined;
            return <article key={p.id} className="rounded-lg border border-stone-200 p-3">
              <div className="flex items-start justify-between gap-2"><div>
                <p className="text-sm font-bold">{p.action === 'add' ? 'Đề xuất thêm ký ức' : p.action === 'update' ? 'Đề xuất sửa ký ức' : 'Đề xuất xóa ký ức'} · {member?.ho_ten || p.member_id}</p>
                <p className="text-[11px] text-stone-500">Người gửi: {p.requester_name} · {new Date(p.created_at).toLocaleString('vi-VN')}</p>
              </div>{member && <button type="button" onClick={() => onOpenMember(member)} className="shrink-0 text-xs text-sky-700 inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5"/>Hồ sơ</button>}</div>
              {previousStory && <div className="mt-2 rounded bg-stone-100 p-2 text-xs"><p className="font-bold text-stone-600">Nội dung hiện tại</p>{previousStory.title && <p className="font-semibold">{previousStory.title}</p>}<p className="whitespace-pre-wrap">{previousStory.content}</p></div>}
              {p.title && <p className="mt-2 text-sm font-semibold">{p.title}</p>}
              {p.content && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-stone-700">{p.content}</p>}
              {p.audio_url && <audio controls preload="none" src={p.audio_url} className="mt-2 w-full"/>}
              <textarea value={notes[p.id] || ''} onChange={(e) => setNotes((v) => ({...v,[p.id]:e.target.value}))} rows={2} placeholder="Ghi chú duyệt / lý do từ chối (không bắt buộc)" className="mt-2 w-full rounded-lg border p-2 text-xs"/>
              <div className="mt-2 flex gap-2">
                <button type="button" disabled={busy === p.id} onClick={() => void review(p.id,true)} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"><Check className="mr-1 inline h-3.5 w-3.5"/>Duyệt</button>
                <button type="button" disabled={busy === p.id} onClick={() => void review(p.id,false)} className="rounded-lg bg-rose-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"><X className="mr-1 inline h-3.5 w-3.5"/>Từ chối</button>
              </div>
            </article>;
          })}
        </div>
      </section>}
    </div>
  );
}
