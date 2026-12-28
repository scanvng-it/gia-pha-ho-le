import React, { useMemo, useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Clock3, FileImage, FileText, Eye, XCircle } from 'lucide-react';
import type { CsvColumnKey, Member, MemberMedia, MemberStoryProposal, PendingRequest } from '../types/genealogy';
import { FIELD_LABELS } from '../types/genealogy';
import { decodeWifeOrder, WIFE_ORDER_CHANGE_FIELD, WIFE_ORDER_REQUEST_TYPE } from '../utils/wifeOrder';

type Props = {
  requests: PendingRequest[];
  editorName: string;
  media: MemberMedia[];
  members: Member[];
  onOpenMember: (member: Member) => void;
  onCancelRequest: (request: PendingRequest) => Promise<void>;
  onCancelPhoto: (item: MemberMedia) => Promise<void>;
  storyProposals?: MemberStoryProposal[];
  onCancelStory?: (proposalId: string) => Promise<void>;
};

function displayValue(value: string | number | null | undefined): string {
  if (value === null || value === undefined || String(value).trim() === '') return 'Trống';
  return String(value);
}

function displayTime(value: number | string | null | undefined): string {
  const date = typeof value === 'number' ? new Date(value) : new Date(value || '');
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('vi-VN');
}

export function MemberPendingProposals({ requests, media, members, editorName, onOpenMember, onCancelRequest, onCancelPhoto, storyProposals = [], onCancelStory }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const runCancel = async (id: string, label: string, action: () => Promise<void>) => {
    if (!window.confirm(`Ông/bà có chắc muốn hủy đề xuất này?\\n\\n${label}\\n\\nNội dung hiện tại sẽ không bị thay đổi.`)) return;
    setBusyId(id);
    try { await action(); } catch (error) { window.alert(error instanceof Error ? error.message : 'Không hủy được đề xuất.'); }
    finally { setBusyId(null); }
  };
  const pending = useMemo(() => {
    // Đây là hàng chờ chung: mọi thành viên đều thấy cùng đề xuất đang chờ
    // từ mọi người gửi; quyền hủy bên dưới vẫn chỉ dành cho đúng người gửi.
    const allRequests = requests
      .filter((request) => request.status === 'PENDING')
      .map((request) => ({ kind: 'request' as const, request }));
    const allPhotoRequests = media
      .filter((item) => Boolean(item.xoa_de_xuat_boi?.trim()))
      .map((item) => ({ kind: 'photo' as const, item }));
    const allStoryRequests = storyProposals
      .filter((proposal) => proposal.status === 'PENDING')
      .map((proposal) => ({ kind: 'story' as const, proposal }));
    return [...allRequests, ...allPhotoRequests, ...allStoryRequests].sort((a, b) => {
      const at = a.kind === 'request' ? Number(a.request.ts) : a.kind === 'photo' ? Date.parse(a.item.xoa_de_xuat_luc || '') : Date.parse(a.proposal.created_at || '');
      const bt = b.kind === 'request' ? Number(b.request.ts) : b.kind === 'photo' ? Date.parse(b.item.xoa_de_xuat_luc || '') : Date.parse(b.proposal.created_at || '');
      return (Number.isFinite(bt) ? bt : 0) - (Number.isFinite(at) ? at : 0);
    });
  }, [requests, media, storyProposals]);

  // Thanh ngoài trang chính và danh sách bên trong chỉ hiển thị đề xuất
  // do chính tài khoản hiện tại gửi; không trộn đề xuất của thành viên khác.
  const currentName = editorName.trim().toLocaleLowerCase('vi');
  const ownPending = pending.filter((entry) => {
    const senders = entry.kind === 'request'
      ? [entry.request.changes?._changed_by?.new, entry.request.by]
      : entry.kind === 'photo'
        ? [entry.item.xoa_de_xuat_boi]
        : [entry.proposal.requester_name, entry.proposal.editor_name];
    // CREATE_MEMBER và một số đề xuất cập nhật lưu tên người thao tác ở
    // _changed_by, trong khi các bản ghi cũ lưu ở by. So cả hai để không
    // làm mất đề xuất của chính người đang đăng nhập.
    return Boolean(currentName && senders.some((value) =>
      String(value ?? '').trim().toLocaleLowerCase('vi') === currentName));
  });
  if (ownPending.length === 0) return null;

  return (
    <section className="shrink-0 border-b border-amber-200 bg-amber-50/95 px-3 py-2 sm:px-5">
      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-2 rounded-lg text-left text-xs sm:text-sm text-amber-950"
      >
        <span className="flex min-w-0 items-center gap-2">
          <Clock3 className="h-4 w-4 shrink-0 text-amber-800" />
          <span className="font-bold">Đề xuất đang chờ duyệt</span>
          <span className="shrink-0 rounded-full bg-amber-200 px-2 py-0.5 text-[11px] font-extrabold text-amber-950">
            {ownPending.length}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 font-semibold text-amber-800">
          {expanded ? 'Thu lại' : 'Xem đề xuất'}
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {expanded && (
        <div className="mt-2 max-h-64 space-y-2 overflow-y-auto rounded-xl border border-amber-200 bg-white p-2">
          {ownPending.length === 0 ? (
            <p className="px-2 py-3 text-center text-xs text-stone-500">Không có đề xuất nào đang chờ.</p>
          ) : ownPending.map((entry) => {
            if (entry.kind === 'photo') {
              const member = members.find((candidate) => candidate.id === entry.item.member_id);
              return (
                <article key={'photo-' + entry.item.id} className="rounded-lg border border-stone-100 bg-stone-50 p-2.5">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-stone-900">
                    <FileImage className="h-3.5 w-3.5 text-amber-700" />
                    Đề xuất xóa {entry.item.kind === 'avatar' ? 'ảnh đại diện' : entry.item.kind === 'mo' ? 'ảnh mộ' : 'ảnh tư liệu'} · {member?.ho_ten || 'Hồ sơ thành viên'}
                  </p>
                  {entry.item.caption?.trim() && <p className="mt-1 text-xs text-stone-600">{entry.item.caption}</p>}
                  <p className="mt-1 text-[10px] text-stone-400">{displayTime(entry.item.xoa_de_xuat_luc)}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {member && <button type="button" onClick={() => onOpenMember(member)} className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-bold text-sky-800"><Eye className="h-3.5 w-3.5" /> Xem hồ sơ</button>}
                    {entry.item.xoa_de_xuat_boi?.trim().toLocaleLowerCase('vi') === editorName.trim().toLocaleLowerCase('vi') && <button type="button" disabled={busyId === 'photo-' + entry.item.id} onClick={() => runCancel('photo-' + entry.item.id, member?.ho_ten || 'Đề xuất xóa ảnh', () => onCancelPhoto(entry.item))} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 disabled:opacity-50"><XCircle className="h-3.5 w-3.5" /> {busyId === 'photo-' + entry.item.id ? 'Đang hủy…' : 'Hủy đề xuất'}</button>}
                  </div>
                </article>
              );
            }
            if (entry.kind === 'story') {
              const proposal = entry.proposal;
              const member = members.find((candidate) => candidate.id === proposal.member_id);
              const actionLabel = proposal.action === 'add' ? 'Đề xuất thêm ký ức' : proposal.action === 'update' ? 'Đề xuất sửa ký ức' : 'Đề xuất xóa ký ức';
              return (
                <article key={'story-' + proposal.id} className="rounded-lg border border-stone-100 bg-stone-50 p-2.5">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-stone-900"><BookOpen className="h-3.5 w-3.5 text-amber-700" />{actionLabel} · {member?.ho_ten || 'Hồ sơ thành viên'}</p>
                  {proposal.title && <p className="mt-1 text-xs font-semibold">{proposal.title}</p>}
                  {proposal.content && <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-[11px] leading-relaxed text-stone-600">{proposal.content}</p>}
                  <p className="mt-1 text-[10px] text-stone-400">{displayTime(proposal.created_at)} · Người đề xuất: {proposal.requester_name}</p>
                  {proposal.editor_name?.trim() && <p className="text-[10px] text-stone-400">Người sửa: {proposal.editor_name}</p>}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {member && <button type="button" onClick={() => onOpenMember(member)} className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-bold text-sky-800"><Eye className="h-3.5 w-3.5" /> Xem hồ sơ</button>}
                    {onCancelStory && proposal.requester_name.trim().toLocaleLowerCase('vi') === editorName.trim().toLocaleLowerCase('vi') && <button type="button" disabled={busyId === 'story-' + proposal.id} onClick={() => runCancel('story-' + proposal.id, member?.ho_ten || 'Đề xuất ký ức', () => onCancelStory(proposal.id))} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 disabled:opacity-50"><XCircle className="h-3.5 w-3.5" /> {busyId === 'story-' + proposal.id ? 'Đang hủy…' : 'Hủy đề xuất'}</button>}
                  </div>
                </article>
              );
            }
            const request = entry.request;
            const member = members.find((candidate) => candidate.id === request.target_id);
            const changes = Object.entries(request.changes || {}).filter(([key]) => !key.startsWith('_'));
            const createsMember = request.changes?._action?.new === 'CREATE_MEMBER';
            const isWifeOrderChange = request.type === WIFE_ORDER_REQUEST_TYPE;
            const wifeOrderNames = (side: 'old' | 'new') =>
              decodeWifeOrder(request.changes?.[WIFE_ORDER_CHANGE_FIELD]?.[side])
                .map((id) => members.find((candidate) => candidate.id === id)?.ho_ten || 'Người trong gia phả');
            // Người mới chưa được duyệt nên chưa có hồ sơ để mở; mở hồ sơ cha/mẹ liên quan thay thế.
            const relatedMemberId = createsMember
              ? String(
                  request.changes?._related_member_id?.new ||
                  request.changes?.id_bo?.new ||
                  request.changes?.id_me?.new ||
                  request.changes?.id_chong?.new ||
                  ''
                ).trim()
              : '';
            const relatedMember = relatedMemberId
              ? members.find((candidate) => candidate.id === relatedMemberId)
              : undefined;
            const fatherId = String(request.changes?.id_bo?.new || '').trim();
            const motherId = String(request.changes?.id_me?.new || '').trim();
            const husbandId = String(request.changes?.id_chong?.new || '').trim();
            const father = fatherId ? members.find((candidate) => candidate.id === fatherId) : undefined;
            const mother = motherId ? members.find((candidate) => candidate.id === motherId) : undefined;
            const husband = husbandId ? members.find((candidate) => candidate.id === husbandId) : undefined;
            const isChildProposal = createsMember && Boolean(fatherId || motherId);
            const isWifeProposal = createsMember && !isChildProposal && Boolean(husbandId);
            const relationText = isWifeProposal
              ? (husband ? husband.ho_ten + ' (chồng)' : 'Chưa xác định được họ tên chồng')
              : [
                  father ? father.ho_ten + ' (bố)' : '',
                  mother ? mother.ho_ten + ' (mẹ)' : '',
                ].filter(Boolean).join(' · ');
            return (
              <article key={'request-' + request.req_id} className="rounded-lg border border-stone-100 bg-stone-50 p-2.5">
                <p className="flex items-center gap-1.5 text-xs font-bold text-stone-900">
                  <FileText className="h-3.5 w-3.5 text-amber-700" />
                  {isWifeOrderChange ? 'Đề xuất đổi thứ tự vợ' : isChildProposal ? 'Đề xuất thêm con' : isWifeProposal ? 'Đề xuất thêm vợ' : createsMember ? 'Đề xuất thêm người' : 'Đề xuất cập nhật'} · {member?.ho_ten || (createsMember ? displayValue(request.changes?.ho_ten?.new) : 'Hồ sơ thành viên')}
                </p>
                {isWifeOrderChange && (
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {(['old', 'new'] as const).map((side) => (
                      <div key={side} className={`rounded-lg border p-2 text-[11px] ${side === 'new' ? 'border-emerald-200 bg-emerald-50' : 'border-stone-200 bg-white'}`}>
                        <strong>{side === 'new' ? 'Thứ tự mới đề xuất' : 'Thứ tự hiện tại'}</strong>
                        <ol className="mt-1 list-decimal pl-4">
                          {wifeOrderNames(side).map((name, index) => <li key={side + index}>{name}</li>)}
                        </ol>
                      </div>
                    ))}
                  </div>
                )}
                {(isChildProposal || isWifeProposal) && <p className="mt-1 text-[11px] text-stone-600">Quan hệ với: {relationText || 'Chưa xác định được họ tên bố/mẹ'}</p>}
                <div className="mt-1 space-y-1">
                  {changes.slice(0, 4).map(([key, delta]) => (
                    <p key={key} className="text-[11px] leading-relaxed text-stone-600">
                      <span className="font-semibold text-stone-700">{FIELD_LABELS[key as CsvColumnKey] || key}:</span>{' '}
                      {displayValue(delta.old)} → <span className="font-semibold text-stone-800">{displayValue(delta.new)}</span>
                    </p>
                  ))}
                  {changes.length > 4 && <p className="text-[10px] text-stone-500">Và {changes.length - 4} thay đổi khác…</p>}
                </div>
                {request.note?.trim() && <p className="mt-1 text-[11px] text-stone-600">Ghi chú: {request.note}</p>}
                <p className="mt-1 text-[10px] text-stone-500">Người đề xuất: <strong>{request.by || 'Chưa rõ'}</strong> · {displayTime(request.ts || request.created_at)}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {member ? (
                    <button type="button" onClick={() => onOpenMember(member)} className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-bold text-sky-800"><Eye className="h-3.5 w-3.5" /> Xem hồ sơ</button>
                  ) : createsMember && relatedMember ? (
                    <button type="button" onClick={() => onOpenMember(relatedMember)} className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-bold text-sky-800"><Eye className="h-3.5 w-3.5" /> Xem hồ sơ cha/mẹ liên quan</button>
                  ) : null}
                  {[request.changes?._changed_by?.new, request.by].some((name) => String(name ?? '').trim().toLocaleLowerCase('vi') === editorName.trim().toLocaleLowerCase('vi')) && <button type="button" disabled={busyId === 'request-' + request.req_id} onClick={() => runCancel('request-' + request.req_id, member?.ho_ten || displayValue(request.changes?.ho_ten?.new), () => onCancelRequest(request))} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 disabled:opacity-50"><XCircle className="h-3.5 w-3.5" /> {busyId === 'request-' + request.req_id ? 'Đang hủy…' : 'Hủy đề xuất'}</button>}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
