import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Check, Eye, X } from 'lucide-react';
import type { Member, MemberStory, MemberStoryProposal } from '../types/genealogy';

// Tắt giao diện ghi/phát tệp âm thanh; nút đọc lời kể bằng giọng máy vẫn hoạt động.
const STORY_RECORDING_ENABLED = false;

type ProposalTab = 'add' | 'update' | 'delete';

type DiffPart = { text: string; kind: 'same' | 'added' | 'removed' };

function getTextDiff(oldText: string, newText: string): DiffPart[] {
  const a = oldText.match(/\s+|[^\s]+/g) || [];
  const b = newText.match(/\s+|[^\s]+/g) || [];
  if (a.join('') === b.join('')) return [{ text: oldText, kind: 'same' }];

  // Luôn khóa phần giống nhau từ đầu và cuối trước khi chạy LCS.
  // Điều này đặc biệt quan trọng khi người dùng dán lặp lại toàn bộ bài cũ
  // ở cuối: thuật toán không được phép ghép bài cũ với bản sao ở phía sau.
  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) prefix++;

  let suffix = 0;
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) suffix++;

  const parts: DiffPart[] = [];
  const push = (text: string, kind: DiffPart['kind']) => {
    if (!text) return;
    const last = parts[parts.length - 1];
    if (last?.kind === kind) last.text += text;
    else parts.push({ text, kind });
  };

  push(a.slice(0, prefix).join(''), 'same');

  const oldMiddle = a.slice(prefix, a.length - suffix);
  const newMiddle = b.slice(prefix, b.length - suffix);

  if (oldMiddle.length * newMiddle.length > 1_000_000) {
    push(oldMiddle.join(''), 'removed');
    push(newMiddle.join(''), 'added');
  } else {
    const dp = Array.from({ length: oldMiddle.length + 1 }, () => new Uint32Array(newMiddle.length + 1));
    for (let i = oldMiddle.length - 1; i >= 0; i--) {
      for (let j = newMiddle.length - 1; j >= 0; j--) {
        dp[i][j] = oldMiddle[i] === newMiddle[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }

    let i = 0;
    let j = 0;
    while (i < oldMiddle.length && j < newMiddle.length) {
      if (oldMiddle[i] === newMiddle[j]) {
        push(oldMiddle[i], 'same');
        i++;
        j++;
      } else if (dp[i + 1][j] > dp[i][j + 1]) {
        // Khi có nhiều cách ghép cùng độ dài (thường do từ bị lặp như
        // "Trong", "của", "và"), ưu tiên nhận phần mới trước. Nhờ vậy
        // từ cũ được ghép với lần xuất hiện tương ứng ở vị trí mới,
        // thay vì bị đánh dấu xóa nhầm tại vị trí vừa chèn thêm.
        push(oldMiddle[i], 'removed');
        i++;
      } else {
        push(newMiddle[j], 'added');
        j++;
      }
    }
    while (i < oldMiddle.length) push(oldMiddle[i++], 'removed');
    while (j < newMiddle.length) push(newMiddle[j++], 'added');
  }

  if (suffix) push(a.slice(a.length - suffix).join(''), 'same');
  return parts;
}

function getDiffChanges(oldText: string, newText: string) {
  const parts = getTextDiff(oldText, newText);
  const changes: { oldText: string; newText: string; before: string; after: string }[] = [];
  let previousSame = '';
  let index = 0;
  while (index < parts.length) {
    if (parts[index].kind === 'same') {
      previousSame = parts[index].text;
      index++;
      continue;
    }
    let removed = '';
    let added = '';
    while (index < parts.length && parts[index].kind !== 'same') {
      if (parts[index].kind === 'removed') removed += parts[index].text;
      if (parts[index].kind === 'added') added += parts[index].text;
      index++;
    }
    const nextSame = parts[index]?.kind === 'same' ? parts[index].text : '';
    changes.push({
      oldText: removed,
      newText: added,
      before: previousSame.slice(-55),
      after: nextSame.slice(0, 55),
    });
    previousSame = nextSame;
    if (parts[index]?.kind === 'same') index++;
  }
  return changes;
}

function ComparisonText({ oldText, newText }: { oldText: string; newText: string }) {
  const parts = getTextDiff(oldText, newText);
  return <span>{parts.map((part, index) => {
    if (part.kind === 'same') return <span key={index}>{part.text}</span>;
    if (part.kind === 'removed') {
      return <mark key={index} className="rounded-sm bg-rose-200 px-0.5 text-rose-950 line-through decoration-rose-700">{part.text}</mark>;
    }
    return <mark key={index} className="rounded-sm bg-emerald-200 px-0.5 font-semibold text-emerald-950">{part.text}</mark>;
  })}</span>;
}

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
  const [seenIds, setSeenIds] = useState<string[]>(() => {
    try {
      const value = JSON.parse(localStorage.getItem('gia_pha_story_notice_seen_v1') || '[]');
      return Array.isArray(value) ? value.filter((id) => typeof id === 'string') : [];
    } catch { return []; }
  });
  const [tab, setTab] = useState<ProposalTab>('add');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const pending = useMemo(() => proposals.filter((p) => p.status === 'PENDING'), [proposals]);
  const counts: Record<ProposalTab, number> = {
    add: pending.filter((p) => p.action === 'add').length,
    update: pending.filter((p) => p.action === 'update').length,
    delete: pending.filter((p) => p.action === 'delete').length,
  };
  const visible = pending.filter((p) => p.action === tab);
  const unreadCount = pending.filter((p) => !seenIds.includes(p.id)).length;
  const review = async (id: string, approve: boolean) => {
    setBusy(id);
    try {
      await onReview(id, approve, notes[id] || '');
      setNotes((current) => { const next = { ...current }; delete next[id]; return next; });
    } catch (e) {
      window.alert(e instanceof Error ? e.message : 'Không xử lý được đề xuất.');
    } finally {
      setBusy(null);
    }
  };
  const close = () => setOpen(false);

  return (
    <div className="relative">
      <button type="button" onClick={() => {
        if (!open) {
          const nextSeen = Array.from(new Set([...seenIds, ...pending.map((p) => p.id)])).slice(-1000);
          setSeenIds(nextSeen);
          try { localStorage.setItem('gia_pha_story_notice_seen_v1', JSON.stringify(nextSeen)); } catch { /* storage may be unavailable */ }
        }
        setOpen((v) => !v);
      }} className="relative px-2.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-bold inline-flex items-center gap-1">
        <BookOpen className="w-3.5 h-3.5" /> Ký ức
        <span className="rounded-full bg-red-900 px-1.5 text-white text-[10px]">{pending.length}</span>
        {unreadCount > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-400 px-1 text-[9px] font-extrabold text-emerald-950 ring-1 ring-white">{unreadCount > 9 ? '9+' : unreadCount}</span>}
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[300] bg-black/25" onClick={close}>
          <section role="dialog" aria-modal="true" aria-label="Duyệt đề xuất ký ức" onClick={(e) => e.stopPropagation()} className="fixed right-3 top-16 z-[301] flex max-h-[calc(100dvh-5rem)] w-[min(36rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-xl border border-stone-200 bg-white shadow-2xl">
            <header className="flex items-center justify-between border-b bg-amber-50 p-3">
              <div>
                <h2 className="text-sm font-extrabold">Duyệt đề xuất ký ức</h2>
                <p className="text-[11px] text-stone-600">{pending.length} đề xuất đang chờ · {visible.length} mục đang xem</p>
              </div>
              <button type="button" onClick={close} aria-label="Đóng bảng đề xuất ký ức" title="Đóng" className="flex h-9 w-9 items-center justify-center rounded-full border border-stone-300 bg-white text-stone-700 shadow-sm hover:bg-rose-50 hover:text-rose-700">
                <X className="h-5 w-5" />
              </button>
            </header>

            <nav className="grid grid-cols-3 gap-1 border-b bg-white p-2" aria-label="Lọc loại đề xuất ký ức">
              {([
                ['add', 'Thêm mới'],
                ['update', 'Chỉnh sửa'],
                ['delete', 'Xóa'],
              ] as [ProposalTab, string][]).map(([key, label]) => (
                <button key={key} type="button" onClick={() => setTab(key)} aria-pressed={tab === key} className={`rounded-lg px-2 py-2 text-xs font-bold ${tab === key ? 'bg-amber-200 text-amber-950 ring-1 ring-amber-400' : 'bg-stone-100 text-stone-600 hover:bg-stone-200'}`}>
                  {label} <span className="ml-1 rounded-full bg-white/80 px-1.5 py-0.5">{counts[key]}</span>
                </button>
              ))}
            </nav>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
              {visible.length === 0 ? (
                <p className="py-8 text-center text-sm text-stone-500">Không có đề xuất {tab === 'add' ? 'thêm mới' : tab === 'update' ? 'chỉnh sửa' : 'xóa'} ký ức đang chờ.</p>
              ) : visible.map((p) => {
                const member = members.find((m) => m.id === p.member_id);
                const previousStory = p.story_id ? stories.find((story) => story.id === p.story_id) : undefined;
                const actionLabel = p.action === 'add' ? 'ĐỀ XUẤT THÊM KÝ ỨC' : p.action === 'update' ? 'ĐỀ XUẤT CHỈNH SỬA KÝ ỨC' : 'ĐỀ XUẤT XÓA KÝ ỨC';
                return (
                  <article key={p.id} className="rounded-xl border border-stone-200 bg-white p-3 shadow-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-amber-900">{actionLabel}</p>
                        <p className="mt-1 break-words text-sm font-bold text-stone-900">{member?.ho_ten || 'Hồ sơ ' + p.member_id}</p>
                        <p className="mt-1 text-[11px] text-stone-500">Người đề xuất: {p.requester_name || 'Chưa rõ'} · {new Date(p.created_at).toLocaleString('vi-VN')}</p>
                        {p.editor_name?.trim() && <p className="text-[11px] text-stone-500">Người sửa: {p.editor_name}</p>}
                      </div>
                      {member && <button type="button" onClick={() => onOpenMember(member)} className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1.5 text-xs font-bold text-sky-800"><Eye className="h-3.5 w-3.5"/>Hồ sơ</button>}
                    </div>

                    {p.action !== 'add' && (
                      <div className="mt-3 rounded-lg border border-stone-200 bg-stone-50 p-3">
                        <p className="text-[11px] font-extrabold uppercase text-stone-600">BẢN GỐC – TRƯỚC KHI SỬA</p>
                        {previousStory ? (
                          <>
                            {previousStory.title && <p className="mt-1 text-sm font-bold text-stone-800">{previousStory.title}</p>}
                            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-stone-700">{previousStory.content || '(Không có phần văn bản)'}</p>
                            {STORY_RECORDING_ENABLED && previousStory.audio_url && <audio controls preload="none" src={previousStory.audio_url} className="mt-2 w-full"/>}
                          </>
                        ) : (
                          <p className="mt-1 text-xs text-rose-700">Không tải được bài ký ức gốc (mã: {p.story_id || 'không có'}). Vui lòng kiểm tra dữ liệu bài gốc trước khi duyệt.</p>
                        )}
                      </div>
                    )}

                    {p.action !== 'delete' && (
                      <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                        <p className="text-[11px] font-extrabold uppercase text-emerald-800">{p.action === 'add' ? 'Nội dung thành viên đề xuất thêm' : 'BẢN SO SÁNH (SAU KHI SỬA)'}</p>
                        {p.title && <p className="mt-1 text-sm font-bold text-stone-900">{p.action === 'update' && previousStory ? <ComparisonText oldText={previousStory.title || ''} newText={p.title} /> : p.title}</p>}
                        <p className="mt-1 whitespace-pre-wrap break-words text-sm text-stone-800">{p.action === 'update' && previousStory ? <ComparisonText oldText={previousStory.content || ''} newText={p.content || ''} /> : (p.content || '(Không có phần văn bản)')}</p>
                        {STORY_RECORDING_ENABLED && p.audio_url && <audio controls preload="none" src={p.audio_url} className="mt-2 w-full"/>}
                      </div>
                    )}

                    {p.action === 'update' && previousStory && (() => {
                      const changes = [
                        ...getDiffChanges(previousStory.title || '', p.title || '').map((change) => ({ ...change, field: 'Tiêu đề' })),
                        ...getDiffChanges(previousStory.content || '', p.content || '').map((change) => ({ ...change, field: 'Nội dung' })),
                      ];
                      return (
                        <div className="mt-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2">
                          <p className="text-xs font-extrabold text-sky-900">GHI CHÚ THAY ĐỔI ({changes.length})</p>
                          {changes.length === 0 ? (
                            <p className="mt-1 text-xs text-stone-600">Không có chữ nào thay đổi.</p>
                          ) : (
                            <ol className="mt-1.5 space-y-2">
                              {changes.map((change, index) => (
                                <li key={index} className="border-t border-sky-100 pt-1.5 text-xs leading-relaxed">
                                  <p className="font-bold text-stone-700">{index + 1}. {change.field} – vị trí {change.before ? <>ngay sau “{change.before.slice(-45)}”</> : 'đầu đoạn'}</p>
                                  {change.oldText && <p className="mt-0.5 break-words"><span className="font-bold text-rose-800">Đã xóa:</span> <span className="text-rose-900 line-through">{change.oldText}</span></p>}
                                  {change.newText && <p className="mt-0.5 break-words"><span className="font-bold text-amber-800">Đã thêm:</span> <span className="rounded bg-amber-200 px-0.5 font-semibold text-amber-950">{change.newText}</span></p>}
                                  {change.oldText && change.newText && <p className="mt-0.5 text-[10px] font-semibold text-stone-500">Đã thay nội dung cũ bằng nội dung mới.</p>}
                                </li>
                              ))}
                            </ol>
                          )}
                        </div>
                      );
                    })()}

                    {p.action === 'delete' && <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">Thành viên đề nghị xóa bài ký ức trên. Admin kiểm tra nội dung hiện tại ở khung phía trên trước khi quyết định.</p>}

                    <label className="mt-3 block text-[11px] font-semibold text-stone-600">Ghi chú duyệt / lý do từ chối</label>
                    <textarea value={notes[p.id] || ''} onChange={(e) => setNotes((v) => ({...v,[p.id]:e.target.value}))} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} rows={3} placeholder="Chạm vào đây để nhập ghi chú duyệt hoặc lý do từ chối..." aria-label="Ghi chú duyệt hoặc lý do từ chối" className="relative z-10 mt-1 block min-h-20 w-full touch-auto select-text rounded-lg border border-stone-400 bg-white p-3 text-base text-stone-900 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-200"/>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" disabled={busy === p.id || (p.action !== 'add' && !previousStory)} onClick={() => void review(p.id,true)} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-40"><Check className="mr-1 inline h-3.5 w-3.5"/>Duyệt</button>
                      <button type="button" disabled={busy === p.id} onClick={() => void review(p.id,false)} className="rounded-lg bg-rose-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"><X className="mr-1 inline h-3.5 w-3.5"/>Từ chối</button>
                      {busy === p.id && <span className="self-center text-xs text-stone-500">Đang xử lý…</span>}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>,
        document.body,
      )}
    </div>
  );
}
