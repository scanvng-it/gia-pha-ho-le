import React, { useCallback, useEffect, useState } from 'react';
import { History, RefreshCw, RotateCcw, X } from 'lucide-react';
import {
  CHANGE_SOURCE_LABELS,
  ChangeSource,
  CsvColumnKey,
  FIELD_LABELS,
  Member,
  MemberChange,
  UserRole,
  PendingRequest,
  MemberMedia,
  MemberStoryProposal,
} from '../types/genealogy';
import {
  CHANGE_LOG_NOT_ACTIVATED_MSG,
  changeSourceLabel,
  formatChangeValue,
} from '../utils/changeLog';
import type { MemberChangesResult } from '../hooks/useGenealogyStore';
import { decodeWifeOrder, WIFE_ORDER_CHANGE_FIELD, WIFE_ORDER_REQUEST_TYPE } from '../utils/wifeOrder';

export function formatChangeTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function fieldLabel(field: string): string {
  if (field === '*') return 'Thêm / xóa người';
  const storyLabels: Record<string, string> = {
    ky_uc_de_xuat_add: 'Đề xuất thêm ký ức', ky_uc_de_xuat_update: 'Đề xuất sửa ký ức',
    ky_uc_de_xuat_delete: 'Đề xuất xóa ký ức', ky_uc_de_xuat_huy: 'Thành viên hủy đề xuất ký ức',
    ky_uc_add: 'Thêm ký ức (đã duyệt)', ky_uc_update: 'Sửa ký ức (đã duyệt)',
    ky_uc_delete: 'Xóa ký ức (đã duyệt)', ky_uc_restore: 'Khôi phục ký ức (Admin)', ky_uc_de_xuat_tu_choi: 'Đề xuất ký ức bị từ chối',
  };
  if (storyLabels[field]) return storyLabels[field];
  const deleteRequestLabels: Record<string, string> = {
    de_xuat_xoa_anh_dai_dien: 'Đề xuất xóa ảnh đại diện',
    de_xuat_xoa_anh_mo: 'Đề xuất xóa ảnh mộ',
    ket_qua_de_xuat_xoa_anh_dai_dien: 'Kết quả đề xuất xóa ảnh đại diện',
    ket_qua_de_xuat_xoa_anh_mo: 'Kết quả đề xuất xóa ảnh mộ',
    huy_de_xuat: 'Hủy đề xuất cập nhật',
    huy_de_xuat_xoa_anh_dai_dien: 'Hủy đề xuất xóa ảnh đại diện',
    huy_de_xuat_xoa_anh_mo: 'Hủy đề xuất xóa ảnh mộ',
  };
  if (deleteRequestLabels[field]) return deleteRequestLabels[field];
  const mediaLabels: Record<string, string> = {
    avatar_url: 'Ảnh đại diện',
    anh_mo: 'Ảnh mộ',
    mo_url: 'Ảnh mộ',
    grave_photo_url: 'Ảnh mộ',
    photo_url: 'Ảnh tư liệu',
    photo_caption: 'Chú thích ảnh tư liệu',
    audio_url: 'Ghi âm',
  };
  return mediaLabels[field] ?? FIELD_LABELS[field as CsvColumnKey] ?? field;
}


function RequestFieldSummary({ request, members }: { request: PendingRequest; members: Member[] }) {
  const changes = request.changes ?? {};
  if (request.type === WIFE_ORDER_REQUEST_TYPE) {
    const husband = members.find((member) => member.id === request.target_id);
    const names = (side: 'old' | 'new') => decodeWifeOrder(changes[WIFE_ORDER_CHANGE_FIELD]?.[side])
      .map((id) => members.find((member) => member.id === id)?.ho_ten || 'Người trong gia phả');
    return (
      <div className="space-y-1.5 text-stone-700">
        <p><strong>Đổi thứ tự vợ của:</strong> {husband?.ho_ten || request.target_id}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {(['old', 'new'] as const).map((side) => (
            <div key={side} className={`rounded-lg border p-2 ${side === 'new' ? 'border-emerald-200 bg-emerald-50' : 'border-stone-200 bg-stone-50'}`}>
              <strong>{side === 'new' ? 'Thứ tự mới' : 'Thứ tự cũ'}</strong>
              <ol className="mt-1 list-decimal pl-4">
                {names(side).map((name, index) => <li key={side + index}>{name}</li>)}
              </ol>
            </div>
          ))}
        </div>
      </div>
    );
  }
  const isAdd = request.type === 'THEM_NGUOI' || changes._action?.new === 'CREATE_MEMBER';
  const role = String(changes.vai_tro?.new ?? '');
  const relationLabel = role === 'vo_dau' ? 'vợ' : 'con';
  const relatedId = String(changes._related_member_id?.new ?? changes.id_bo?.new ?? changes.id_me?.new ?? '');
  const related = members.find((m) => m.id === relatedId);
  const addedName = String(changes.ho_ten?.new ?? '').trim();
  const excluded = new Set(['_action', '_changed_by', '_related_member_id']);
  const details = Object.entries(changes)
    .filter(([key, delta]) => !excluded.has(key) && key !== 'id' && delta?.new !== undefined && delta?.new !== null && String(delta.new).trim() !== '')
    .map(([key, delta]) => {
      const label = key === 'vai_tro' && isAdd ? 'Quan hệ' : FIELD_LABELS[key as CsvColumnKey] ?? key;
      const value = key === 'id_bo' || key === 'id_me' || key === 'id_chong'
        ? (members.find((m) => m.id === String(delta.new))?.ho_ten ?? String(delta.new))
        : String(delta.new);
      return label + ': ' + value;
    });
  return <div className="text-stone-700 space-y-0.5">
    {isAdd && <p><strong>Thêm người:</strong> {addedName || 'Chưa có tên'} ({relationLabel}){related ? <> • <strong>Quan hệ với:</strong> {related.ho_ten}</> : relatedId ? <> • <strong>Mã hồ sơ liên quan:</strong> {relatedId}</> : null}</p>}
    {details.length > 0 && <p><strong>Trường thay đổi:</strong> {details.join(' • ')}</p>}
  </div>;
}

type StorySnapshot = { id?: string; member_id?: string; title?: string; content?: string; audio_url?: string };
// Chỉ khôi phục các trường chữ thuộc hồ sơ thành viên. Nhật ký ký ức,
// đề xuất, ảnh/ghi âm và sự kiện hệ thống phải đi qua luồng chuyên biệt.
const RESTORABLE_TEXT_FIELDS = new Set([
  'ho_ten', 'vai_tro', 'gioi_tinh', 'trang_thai', 'nam_sinh', 'ngay_mat',
  'ngay_gio_am', 'thong_tin_chong', 'nghe_nghiep', 'noi_cong_tac', 'hoc_vi',
  'hoc_ham', 'giai_thuong', 'so_dien_thoai', 'dia_chi', 'ghi_chu',
  'biet_danh', 'noi_an_tang', 'link_ban_do', 'lien_he_facebook',
]);
function canRestoreTextChange(change: MemberChange): boolean {
  return RESTORABLE_TEXT_FIELDS.has(change.field) && change.old_value !== null;
}
function canRestoreDeletedStory(change: MemberChange): boolean {
  if (change.field !== 'ky_uc_delete' || change.source !== 'story-admin-direct-delete') return false;
  const story = parseStorySnapshot(change.old_value);
  return Boolean(story?.id && story.title !== undefined && story.content !== undefined);
}

function parseStorySnapshot(value: unknown): StorySnapshot | null {
  if (typeof value !== 'string') return null;
  try {
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as StorySnapshot;
  } catch { return null; }
}
function compactTextDiff(oldText: string, newText: string) {
  let start = 0;
  while (start < oldText.length && start < newText.length && oldText[start] === newText[start]) start++;
  let oldEnd = oldText.length;
  let newEnd = newText.length;
  while (oldEnd > start && newEnd > start && oldText[oldEnd - 1] === newText[newEnd - 1]) {
    oldEnd--; newEnd--;
  }
  return { removed: oldText.slice(start, oldEnd), added: newText.slice(start, newEnd) };
}
function StoryChangeSummary({ change }: { change: MemberChange }) {
  const oldStory = parseStorySnapshot(change.old_value);
  const newStory = parseStorySnapshot(change.new_value);
  if (!oldStory && !newStory) return null;
  const beforeStory = oldStory || {};
  const afterStory = newStory || {};
  const fields: Array<[string, string, string]> = [];
  for (const [key, label] of [['title', 'Tiêu đề'], ['content', 'Nội dung']] as Array<[keyof StorySnapshot, string]>) {
    const before = String(beforeStory[key] || '');
    const after = String(afterStory[key] || '');
    if (before !== after) fields.push([label, before, after]);
  }
  if ((beforeStory.audio_url || '') !== (afterStory.audio_url || '')) {
    fields.push(['Ghi âm', beforeStory.audio_url ? 'Có ghi âm' : 'Không có', afterStory.audio_url ? 'Có ghi âm' : 'Không có']);
  }
  if (!fields.length) return <p className="text-stone-500 italic">Không phát hiện nội dung thay đổi.</p>;
  return <div className="space-y-1.5">
    {fields.map(([label, before, after]) => {
      const diff = compactTextDiff(before, after);
      return <div key={label} className="break-words">
        <strong className="text-stone-700">{label}:</strong>
        {label === 'Ghi âm' ? <span className="ml-1">{before} → <strong>{after}</strong></span> : <>
          <div className={label === 'Nội dung' ? 'mt-0.5 line-clamp-3 overflow-hidden' : 'inline'}>
            {diff.removed && <span className="ml-1 rounded bg-rose-100 px-1 text-rose-800 line-through">{diff.removed}</span>}
            {diff.added && <span className="ml-1 rounded bg-amber-100 px-1 font-semibold text-amber-950">{diff.added}</span>}
            {!diff.removed && !diff.added && <span className="ml-1 text-stone-500">(định dạng thay đổi)</span>}
          </div>
        </>}
      </div>;
    })}
  </div>;
}

function mediaActionLabel(change: MemberChange): string | null {
  const field = change.field;
  const label = fieldLabel(field);
  if (field === 'photo_caption') return 'Sửa chú thích ảnh tư liệu';
  if (!/(avatar_url|anh_mo|mo_url|grave_photo_url|photo_url|audio_url)/i.test(field)) return null;
  const empty = (value: unknown) => value == null || String(value).trim() === '' || String(value).trim() === '(trống)';
  if (empty(change.old_value) && !empty(change.new_value)) return `Thêm ${label.toLowerCase()}`;
  if (!empty(change.old_value) && empty(change.new_value)) return `Xóa ${label.toLowerCase()}`;
  if (!empty(change.old_value) && !empty(change.new_value)) return `Đổi ${label.toLowerCase()}`;
  return null;
}

const ChangeRow: React.FC<{
  change: MemberChange;
  memberName?: string;
  canRestore?: boolean;
  restoring?: boolean;
  onRestore?: (change: MemberChange) => void;
  onMemberClick?: () => void;
  memberLabel?: string;
  pendingNumber?: number;
  isPendingProposal?: boolean;
  proposalBy?: string;
  proposalTitle?: string;
}> = ({ change, memberName, onMemberClick, memberLabel = 'Người có thay đổi:', canRestore, restoring, onRestore, pendingNumber, isPendingProposal = false, proposalBy, proposalTitle }) => {
  return (
  <div className={isPendingProposal
    ? 'rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs space-y-1'
    : 'rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs space-y-1'}>
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
      {pendingNumber ? <span className="inline-flex items-center rounded bg-sky-200 px-1.5 py-0.5 text-sky-900 font-bold">#{pendingNumber}</span> : null}
      <span className="font-bold text-stone-900">{proposalTitle ?? mediaActionLabel(change) ?? (change.field === '*' && change.source === 'approve_request' ? 'Cập nhật thông tin (nhiều trường)' : fieldLabel(change.field))}</span>
      <span className="text-stone-500">{formatChangeTime(change.created_at)}</span>
      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold">
        {changeSourceLabel(change.source)}
      </span>
    </div>
    {memberName && (
      <div className="rounded-md bg-red-50 px-2 py-1 text-red-900 break-words">
        {memberLabel}{' '}
        <button type="button" onClick={onMemberClick} disabled={!onMemberClick}
          className="font-bold underline underline-offset-2 hover:text-red-700 disabled:no-underline disabled:cursor-default cursor-pointer"
          title="Mở hồ sơ thành viên này">
          {memberName}
        </button>
      </div>
    )}
    <div className="break-words">
      {(change.field === 'ky_uc_add' || change.field === 'ky_uc_update' || change.field === 'ky_uc_de_xuat_update' || change.field === 'ky_uc_de_xuat_add') && (parseStorySnapshot(change.old_value) || parseStorySnapshot(change.new_value))
        ? <StoryChangeSummary change={change} />
        : <>
          <span className="text-stone-500 line-through decoration-stone-400">{formatChangeValue(change.field, change.old_value)}</span>
          <span className="mx-1.5 text-stone-400">→</span>
          <span className="font-semibold text-stone-900">{formatChangeValue(change.field, change.new_value)}</span>
        </>}
    </div>
    <div className="text-stone-600">
      {(change.source !== 'story-proposal-submitted' || (change.confirmed_by?.startsWith('Người đề xuất: ') && change.changed_by?.trim())) && <>
        Người sửa: <strong>{/^Admin\s*\(/i.test(change.changed_by)
          ? change.changed_by
          : /^(story-proposal-approved|story-proposal-rejected)$/.test(change.source)
            ? 'Admin (' + (change.changed_by || 'chưa ghi tên') + ')'
            : /^(xoa-anh-admin-da-duyet|xoa-anh-admin-tu-choi)$/.test(change.source)
              ? (change.changed_by || '(chưa ghi tên)')
              : /avatar-admin|mo-admin|admin.*(avatar|anh_mo)|xoa-anh-admin/i.test(change.field + ' ' + change.source) && change.changed_by
                ? 'Admin (' + change.changed_by + ')'
                : (change.changed_by || '(chưa ghi tên)')}</strong>
      </>}
      {/^(story-proposal-approved|story-proposal-rejected)$/.test(change.source) && (
        <>
          {' '}• Người xử lý: <strong>Admin ({change.changed_by || 'chưa ghi tên'})</strong>
          {' '}• Người đề xuất: <strong>{change.confirmed_by?.match(/của (.*?)(?::|$)/)?.[1] || '(chưa ghi tên)'}</strong>
        </>
      )}
      {change.source === 'story-proposal-submitted' && change.confirmed_by?.startsWith('Người đề xuất: ') && (
        <>
          {' '}• Người đề xuất: <strong>{change.confirmed_by.slice('Người đề xuất: '.length)}</strong>
        </>
      )}
      {proposalBy?.trim() && (
        <>
          {' '}• Người đề xuất: <strong>{proposalBy}</strong>
        </>
      )}
      {change.confirmed_by && change.source !== 'story-proposal-submitted' && !/^(story-proposal-approved|story-proposal-rejected)$/.test(change.source) && (
        <>
          {' '}• Người xác nhận / nguồn: <strong>{change.confirmed_by}</strong>
        </>
      )}
      
    </div>
    {canRestore && (canRestoreTextChange(change) || canRestoreDeletedStory(change)) && onRestore && (
      <button
        type="button"
        disabled={restoring}
        onClick={() => onRestore(change)}
        className="px-2 py-1 rounded-lg border border-amber-400 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 text-amber-950 font-bold inline-flex items-center gap-1 cursor-pointer"
      >
        <RotateCcw className="w-3 h-3" />
        {restoring ? 'Đang khôi phục...' : canRestoreDeletedStory(change) ? 'Khôi phục ký ức' : 'Khôi phục giá trị này'}
      </button>
    )}
  </div>
  );
};

interface SectionProps {
  member: Member;
  members: Member[];
  role: UserRole;
  fetchMemberChanges: (memberId: string) => Promise<MemberChangesResult>;
  pendingRequests: PendingRequest[];
  storyProposals: MemberStoryProposal[];
  media: MemberMedia[];
  /** Admin khôi phục old_value của một dòng (ghi mới, không xóa dòng cũ). */
  onRestoreChange?: (member: Member, change: MemberChange) => Promise<void>;
}

/** Mục "Lịch sử thay đổi" trong thẻ chi tiết một người. */
export const MemberHistorySection: React.FC<SectionProps> = ({
  member,
  members,
  role,
  fetchMemberChanges,
  pendingRequests,
  storyProposals,
  media,
  onRestoreChange,
}) => {
  const [state, setState] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [rows, setRows] = useState<MemberChange[]>([]);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  // Hiển thị đủ vòng đời đề xuất: đang chờ, đã duyệt và đã từ chối.
  // Đề xuất thêm con/vợ tạo mã người mới làm target_id, còn hồ sơ gốc
  // được lưu trong _related_member_id. Hiển thị vòng đời đề xuất ở cả hai hồ sơ
  // để lịch sử không biến mất sau khi Admin duyệt/từ chối.
  const requestRows = pendingRequests.filter((request) => {
    const relatedMemberId = String(request.changes?._related_member_id?.new ?? '');
    const belongsToMember = request.target_id === member.id || relatedMemberId === member.id;
    // Lịch sử đề xuất của hồ sơ được chia sẻ đồng nhất cho mọi thành viên.
    return belongsToMember;
  });
  const timeline = [
    // Mỗi lần gửi đề xuất là một sự kiện lịch sử riêng, kể cả sau đó bị hủy/từ chối/duyệt.
    // Tránh đếm trùng log de_xuat_* với bản ghi pending_requests có cùng request_id.
    ...rows.filter((change) =>
      !change.request_id || !requestRows.some((request) => request.req_id === change.request_id)
    ).map((change) => ({
      kind: 'change' as const,
      timestamp: new Date(change.created_at).getTime() || 0,
      change,
    })),
    ...requestRows.flatMap((request) => {
      const rawTs = Number(request.ts || 0);
      const submittedAt = rawTs > 0
        ? (rawTs < 1_000_000_000_000 ? rawTs * 1000 : rawTs)
        : new Date(request.created_at).getTime() || 0;
      const events: Array<{
        kind: 'request';
        event: 'submitted' | 'reviewed' | 'cancelled';
        timestamp: number;
        request: typeof request;
      }> = [
        { kind: 'request', event: 'submitted', timestamp: submittedAt, request },
      ];
      if (request.status === 'CANCELLED') {
        events.push({
          kind: 'request' as const,
          event: 'cancelled' as const,
          timestamp: request.reviewed_at
            ? new Date(request.reviewed_at).getTime() || submittedAt
            : submittedAt,
          request,
        });
      } else if (request.status === 'APPROVED' || request.status === 'REJECTED') {
        events.push({
          kind: 'request' as const,
          event: 'reviewed' as const,
          timestamp: request.reviewed_at
            ? new Date(request.reviewed_at).getTime() || submittedAt
            : submittedAt,
          request,
        });
      }
      return events;
    }),
  ].sort((a, b) => b.timestamp - a.timestamp);

  // Chỉ đánh số các đề xuất còn hiệu lực/chờ duyệt.
  // Sau khi gửi mới hoặc hủy/xử lý, danh sách được sắp xếp lại:
  // đề xuất đang chờ mới nhất là #1; các đề xuất đã kết thúc không giữ số.
  const isProposalChange = (change: MemberChange) =>
    /^de_xuat_/.test(change.field) || /^ky_uc_de_xuat_(add|update|delete)$/.test(change.field);
  const isCancellationChange = (change: MemberChange) =>
    /^huy_de_xuat/.test(change.field) || change.field === 'ky_uc_de_xuat_huy' ||
    /^(huy-de-xuat-member|huy-de-xoa-anh-member)$/.test(change.source);
  const isResolutionChange = (change: MemberChange) =>
    /^ket_qua_de_xuat_/.test(change.field) ||
    change.field === 'ky_uc_de_xuat_tu_choi' ||
    /^(story-proposal-approved|story-proposal-rejected|xoa-anh-admin-da-duyet|xoa-anh-admin-tu-choi)$/.test(change.source);
  const isStillPendingChange = (change: MemberChange) => {
    if (!isProposalChange(change)) return false;
    // Trạng thái ký ức luôn lấy từ bảng duyệt bằng đúng proposal UUID,
    // không suy đoán từ log hủy/duyệt hoặc tên người thao tác.
    if (change.field.startsWith('ky_uc_de_xuat_') || change.source === 'story-proposal-submitted') {
      const proposal = change.request_id
        ? storyProposals.find((item) => item.id === change.request_id)
        : undefined;
      return proposal?.status === 'PENDING';
    }
    // Ảnh: member_media là nguồn trạng thái chính; đối chiếu đúng đường dẫn
    // và thời điểm gửi để không đánh nhầm lần đề xuất cũ cùng một ảnh.
    if (change.field === 'de_xuat_xoa_anh_dai_dien' || change.field === 'de_xuat_xoa_anh_mo') {
      const kind = change.field === 'de_xuat_xoa_anh_dai_dien' ? 'avatar' : 'mo';
      const path = normalizePhotoAuditPath(change.old_value);
      const active = media.find((item) => item.member_id === change.member_id && item.kind === kind &&
        normalizePhotoAuditPath(item.url) === path && Boolean(item.xoa_de_xuat_boi?.trim()));
      if (!active) return false;
      const activeAt = new Date(active.xoa_de_xuat_luc || active.created_at).getTime() || 0;
      const submittedAtForMedia = new Date(change.created_at).getTime() || 0;
      return Math.abs(activeAt - submittedAtForMedia) <= 5000;
    }
    // Hồ sơ: pending_requests là nguồn trạng thái chính khi có request_id.
    if (change.request_id) {
      const request = pendingRequests.find((item) => item.req_id === change.request_id);
      if (request) return request.status === 'PENDING';
    }
    const submittedAt = new Date(change.created_at).getTime() || 0;
    const cancellationField = change.field === 'de_xuat_xoa_anh_dai_dien'
      ? 'huy_de_xuat_xoa_anh_dai_dien'
      : change.field === 'de_xuat_xoa_anh_mo'
        ? 'huy_de_xuat_xoa_anh_mo'
        : change.field.startsWith('ky_uc_de_xuat_') ? 'ky_uc_de_xuat_huy' : 'huy_de_xuat';
    const resultField = change.field === 'de_xuat_xoa_anh_dai_dien'
      ? 'ket_qua_de_xuat_xoa_anh_dai_dien'
      : change.field === 'de_xuat_xoa_anh_mo'
        ? 'ket_qua_de_xuat_xoa_anh_mo'
        : '';
    return !rows.some((candidate) => {
      if (candidate.member_id !== change.member_id) return false;
      const resolvedAt = new Date(candidate.created_at).getTime() || 0;
      if (resolvedAt < submittedAt) return false;
      if (change.request_id && candidate.request_id) {
        return change.request_id === candidate.request_id &&
          (isCancellationChange(candidate) || isResolutionChange(candidate));
      }
      if (isCancellationChange(candidate)) {
        return candidate.field === cancellationField || candidate.field === 'huy_de_xuat';
      }
      if (isResolutionChange(candidate)) {
        return (resultField !== '' && candidate.field === resultField) ||
          (change.field.startsWith('ky_uc_de_xuat_') &&
            /^(story-proposal-approved|story-proposal-rejected)$/.test(candidate.source)) ||
          (change.field.startsWith('ky_uc_de_xuat_') &&
            candidate.field === 'ky_uc_de_xuat_tu_choi');
      }
      return false;
    });
  };
  // Đánh số theo đúng quy tắc lịch sử Họ Lê: chỉ các đề xuất CÒN CHỜ
  // mới có số # và nền nhấn. Đã hủy/đã duyệt/đã từ chối vẫn giữ log
  // kiểm toán nhưng không mang số hoặc màu của đề xuất đang chờ.
  const pendingRequestNumbers = new Map<string, number>();
  const pendingChangeNumbers = new Map<string, number>();
  let nextPendingNumber = 1;
  timeline.forEach((entry) => {
    if (
      entry.kind === 'request' &&
      entry.event === 'submitted' &&
      entry.request.status === 'PENDING'
    ) {
      pendingRequestNumbers.set(entry.request.req_id, nextPendingNumber++);
    } else if (
      entry.kind === 'change' &&
      isProposalChange(entry.change) &&
      isStillPendingChange(entry.change)
    ) {
      pendingChangeNumbers.set(entry.change.id, nextPendingNumber++);
    }
  });

  useEffect(() => {
    let cancelled = false;
    setState('loading');
    fetchMemberChanges(member.id)
      .then((res) => {
        if (cancelled) return;
        // Thành viên chỉ xem nhật ký phát sinh từ đề xuất/xác nhận của thành viên.
        // Các thao tác Admin trực tiếp (sửa/thêm/xóa, nhập CSV, hoàn tác...) chỉ Admin được xem.
        const memberVisibleSources = new Set([
          'approve_request',
          'member_confirm',
          'avatar-member',
          'mo-member',
          'thay-mo-member',
          'xoa-anh-member',
          'xoa-anh-admin-da-duyet',
          'xoa-anh-admin-tu-choi',
          'huy-de-xuat-member',
          'huy-de-xoa-anh-member',
          'story-proposal-submitted',
          'story-proposal-cancelled',
          'story-proposal-approved',
          'story-proposal-rejected',
        ]);
        setRows(role === 'member'
          ? res.rows.filter((row) => memberVisibleSources.has(row.source))
          : res.rows);
        setState(res.available ? 'ready' : 'unavailable');
      })
      .catch(() => {
        if (!cancelled) setState('unavailable');
      });
    return () => {
      cancelled = true;
    };
  }, [fetchMemberChanges, member.id, member.updated_at, reloadNonce, role]);

  const handleRestore = useCallback(
    async (change: MemberChange) => {
      if (!onRestoreChange || restoringId) return;
      setRestoringId(change.id);
      try {
        await onRestoreChange(member, change);
        setReloadNonce((n) => n + 1);
      } catch {
        // Store đã hiện toast lỗi.
      } finally {
        setRestoringId(null);
      }
    },
    [member, onRestoreChange, restoringId],
  );

  return (
    <section>
      <div className="flex items-center justify-between gap-2 mb-2">
        <h3 className="flex items-center gap-1.5 font-bold text-stone-900">
          <button type="button" onClick={() => setReloadNonce((n) => n + 1)} disabled={state === 'loading'}
            aria-label="Làm mới lịch sử thay đổi" title="Chạm biểu tượng để tải lại lịch sử"
            className="inline-flex items-center justify-center rounded-md p-0.5 text-stone-700 hover:bg-stone-100 disabled:opacity-50 cursor-pointer">
            <History className={`w-4 h-4 ${state === 'loading' ? 'animate-pulse' : ''}`} />
          </button>
          Lịch sử thay đổi
        </h3>
      </div>
      {state === 'loading' && <p className="text-xs text-stone-500">Đang tải lịch sử...</p>}
      {state === 'unavailable' && (
        <p className="text-xs rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-amber-950 font-semibold">
          {CHANGE_LOG_NOT_ACTIVATED_MSG}
        </p>
      )}
      {state === 'ready' && rows.length === 0 && requestRows.length === 0 && (
        <p className="text-xs text-stone-500">
          Chưa có thay đổi nào được ghi cho người này kể từ khi kích hoạt nhật ký.
        </p>
      )}
      {state === 'ready' && timeline.length > 0 && (
        <div className="space-y-1.5 max-h-96 overflow-y-auto pr-0.5">
          {timeline.map((entry) => (entry.kind === 'change' ? (
            <ChangeRow
              key={`change-${entry.change.id}`}
              change={entry.change}
              pendingNumber={pendingChangeNumbers.get(entry.change.id)}
              isPendingProposal={isStillPendingChange(entry.change)}
              canRestore={role === 'admin' && Boolean(onRestoreChange)}
              restoring={restoringId === entry.change.id}
              onRestore={handleRestore}
            />
          ) : (
            <article
              key={`request-${entry.request.req_id}-${entry.event}`}
              className={entry.event === 'submitted' && entry.request.status === 'PENDING'
                ? 'rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs space-y-1'
                : 'rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs space-y-1'}
            >
              <div className="flex flex-wrap items-center gap-2">
                <strong className="text-stone-900">
                  {pendingRequestNumbers.has(entry.request.req_id) && entry.event === 'submitted'
                    ? <span className="mr-1.5 inline-flex items-center rounded bg-sky-200 px-1.5 py-0.5 text-sky-900">#{pendingRequestNumbers.get(entry.request.req_id)}</span>
                    : null}
                  {entry.event === 'cancelled'
                    ? entry.request.type === WIFE_ORDER_REQUEST_TYPE ? 'Thành viên hủy đề xuất đổi thứ tự vợ' : 'Thành viên hủy đề xuất'
                    : entry.event === 'reviewed'
                      ? entry.request.type === WIFE_ORDER_REQUEST_TYPE
                        ? (entry.request.status === 'APPROVED' ? 'Admin đã duyệt đổi thứ tự vợ' : 'Admin đã từ chối đổi thứ tự vợ')
                        : (entry.request.status === 'APPROVED' ? 'Admin duyệt đề xuất' : 'Admin từ chối đề xuất')
                      : entry.request.type === WIFE_ORDER_REQUEST_TYPE
                        ? 'Đề xuất đổi thứ tự vợ'
                        : entry.request.type === 'THEM_NGUOI'
                          ? (entry.request.changes?.vai_tro?.new === 'vo_dau' ? 'Đề xuất thêm vợ' : 'Đề xuất thêm con')
                          : 'Đề xuất cập nhật'}
                </strong>
                <span className={entry.event === 'cancelled'
                  ? 'rounded bg-stone-200 px-1.5 py-0.5 font-bold text-stone-700'
                  : entry.event === 'reviewed'
                    ? entry.request.status === 'APPROVED' ? 'rounded bg-emerald-100 px-1.5 py-0.5 font-bold text-emerald-800' : 'rounded bg-rose-100 px-1.5 py-0.5 font-bold text-rose-800'
                    : 'rounded bg-amber-100 px-1.5 py-0.5 font-bold text-amber-900'}>
                  {entry.event === 'cancelled'
                    ? 'Đã hủy'
                    : entry.event === 'reviewed'
                      ? entry.request.status === 'APPROVED' ? 'Đã duyệt' : 'Đã từ chối'
                      : 'Đã gửi đề xuất chờ duyệt'}
                </span>
                <span className="text-stone-500">{formatChangeTime(new Date(entry.timestamp).toISOString())}</span>
              </div>
              <p className="text-stone-600">Người đề xuất: <strong>{entry.request.by || 'Chưa rõ'}</strong></p>
              {entry.event === 'cancelled' && <p className="text-stone-600">Người hủy: <strong>{entry.request.by || 'Thành viên gửi đề xuất'}</strong></p>}
              {entry.request.changes?._changed_by?.new && <p className="text-stone-600">Người sửa: <strong>{String(entry.request.changes._changed_by.new)}</strong></p>}
              {entry.event === 'reviewed' && entry.request.reviewed_by && (
                <p className="text-stone-600">Người xử lý: <strong>Admin ({entry.request.reviewed_by})</strong></p>
              )}
              {entry.request.type === WIFE_ORDER_REQUEST_TYPE && <RequestFieldSummary request={entry.request} members={members} />}
              {Object.entries(entry.request.changes || {}).filter(([field]) => !field.startsWith('_')).map(([field, delta]) => (
                <p key={field} className="break-words text-stone-600"><strong>{fieldLabel(field)}</strong>: {entry.request.type === 'THEM_NGUOI' ? <strong>{String(delta.new ?? '(trống)')}</strong> : <>{String(delta.old ?? '(trống)')} → <strong>{String(delta.new ?? '(trống)')}</strong></>}</p>
              ))}
              {entry.request.note?.trim() && <p className="text-stone-600">Ghi chú: {entry.request.note}</p>}
            </article>
          )))}
        </div>
      )}
    </section>
  );
};

interface ModalProps {
  open: boolean;
  members: Member[];
  pendingRequests: PendingRequest[];
  storyProposals: MemberStoryProposal[];
  media: MemberMedia[];
  fetchChangeHistory: (filters: {
    fromDate?: string;
    toDate?: string;
    changedBy?: string;
    source?: string;
    limit?: number;
  }) => Promise<MemberChangesResult>;
  onClose: () => void;
  onOpenMember?: (member: Member) => void;
}

// Chuẩn hóa đường dẫn ảnh để so sánh nhật ký member_changes với URL đã ký trong member_media.
// member_media.url có thể là URL Supabase đầy đủ, còn old_value thường chỉ là storage path.
function normalizePhotoAuditPath(value: unknown): string {
  let path = String(value ?? '').trim();
  if (!path) return '';
  path = path.split(/[?#]/, 1)[0];
  const marker = '/storage/v1/object/';
  const markerIndex = path.indexOf(marker);
  if (markerIndex >= 0) {
    const segments = path.slice(markerIndex + marker.length).split('/');
    if (segments.length > 2) path = segments.slice(2).join('/');
  }
  try { path = decodeURIComponent(path); } catch { /* Giữ nguyên nếu URL encoding không hợp lệ. */ }
  while (path.startsWith('/')) path = path.slice(1);
  return path;
}

/** Modal tổng "Lịch sử thay đổi" (Admin, mở từ header), lọc + tối đa 200 dòng mới nhất. */
export const ChangeHistoryModal: React.FC<ModalProps> = ({
  open,
  members,
  pendingRequests,
  storyProposals,
  media,
  fetchChangeHistory,
  onClose,
  onOpenMember,
}) => {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [changedBy, setChangedBy] = useState('');
  const [source, setSource] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [rows, setRows] = useState<MemberChange[]>([]);

  const load = useCallback(async () => {
    setState('loading');
    try {
      const res = await fetchChangeHistory({
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        changedBy: changedBy || undefined,
        source: source || undefined,
        limit: 50,
      });
      setRows(res.rows);
      setState(res.available ? 'ready' : 'unavailable');
    } catch {
      setState('unavailable');
    }
  }, [changedBy, fetchChangeHistory, fromDate, source, toDate]);

  useEffect(() => {
    if (open) void load();
    // Chỉ tải khi mở modal; lọc bấm nút "Lọc" mới tải lại.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;
  const nameById = new Map(members.map((m) => [m.id, m.ho_ten]));

  // Nhật ký tổng của Admin gom các đề xuất từ cả member_changes và hàng chờ hồ sơ.
  const proposalRows = rows.filter((change) =>
    /^de_xuat_/.test(change.field) ||
    /^ky_uc_de_xuat_(add|update|delete)$/.test(change.field) ||
    change.source === 'story-proposal-submitted'
  );
  const isResolvedProposal = (change: MemberChange) => {
    // Ký ức: trạng thái từ member_story_proposals, nối bằng request_id = id.
    if (change.field.startsWith('ky_uc_de_xuat_') || change.source === 'story-proposal-submitted') {
      const proposal = change.request_id
        ? storyProposals.find((item) => item.id === change.request_id)
        : undefined;
      return proposal?.status !== 'PENDING';
    }
    // Hồ sơ: đối chiếu đúng req_id, không dùng sự kiện khác cùng hồ sơ.
    if (change.request_id) {
      const request = pendingRequests.find((item) => item.req_id === change.request_id);
      if (request) return request.status !== 'PENDING';
    }
    // Với đề xuất xóa ảnh, trạng thái hiện tại trong member_media là nguồn sự thật.
    // Không ghép theo changed_by vì người trực tiếp thao tác có thể khác người hủy.
    if (change.field === 'de_xuat_xoa_anh_dai_dien' || change.field === 'de_xuat_xoa_anh_mo') {
      const kind = change.field === 'de_xuat_xoa_anh_dai_dien' ? 'avatar' : 'mo';
      const path = normalizePhotoAuditPath(change.old_value);
      const activeItem = media.find((item) =>
        item.member_id === change.member_id &&
        item.kind === kind &&
        normalizePhotoAuditPath(item.url) === path &&
        Boolean(item.xoa_de_xuat_boi?.trim())
      );
      if (!activeItem) return true;
      const activeAt = new Date(activeItem.xoa_de_xuat_luc || activeItem.created_at).getTime() || 0;
      const submittedAt = new Date(change.created_at).getTime() || 0;
      // Chỉ dòng gửi gần nhất tương ứng với lần đề xuất đang chờ mới được đánh số.
      return Math.abs(activeAt - submittedAt) > 5000;
    }

    return rows.some((candidate) => {
      if (candidate.member_id !== change.member_id) return false;
      if (new Date(candidate.created_at).getTime() < new Date(change.created_at).getTime()) return false;
      const resolution = /^(story-proposal-approved|story-proposal-rejected|story-proposal-cancelled|xoa-anh-admin-da-duyet|xoa-anh-admin-tu-choi|huy-de-xoa-anh-member|huy-de-xuat-member)$/.test(candidate.source) ||
        /^ket_qua_de_xuat_/.test(candidate.field) ||
        /^huy_de_xuat/.test(candidate.field) ||
        candidate.field === 'ky_uc_de_xuat_tu_choi' ||
        candidate.field === 'ky_uc_de_xuat_huy';
      if (!resolution) return false;
      // Ký ức và đề xuất hồ sơ có request_id: chỉ kết thúc đúng đề xuất đó.
      if (change.request_id && candidate.request_id) return change.request_id === candidate.request_id;
      return false;
    });
  };
  const pendingLogs = proposalRows.filter((change) => {
    // Profile requests được đánh số bằng đúng bản ghi pending_requests ở dưới,
    // không đánh số thêm lần nữa cho audit event có cùng req_id.
    if (change.request_id && pendingRequests.some((request) => request.req_id === change.request_id)) return false;
    return !isResolvedProposal(change);
  });
  // Một đề xuất xóa ảnh được ghi ở cả member_changes (nhật ký) và
  // member_media (trạng thái chờ duyệt). Chỉ render bản nhật ký nếu đã có
  // bản ghi tương ứng để tránh hiện hai dòng cho cùng một lần gửi.
  const pendingPhotoRequests = media.filter((item) => {
    if (!item.xoa_de_xuat_boi?.trim()) return false;
    const expectedField = item.kind === 'avatar'
      ? 'de_xuat_xoa_anh_dai_dien'
      : item.kind === 'mo' ? 'de_xuat_xoa_anh_mo' : '';
    if (!expectedField) return true;
    const mediaPath = normalizePhotoAuditPath(item.url);
    return !pendingLogs.some((change) => {
      if (change.member_id !== item.member_id || change.field !== expectedField) return false;
      const logPath = normalizePhotoAuditPath(change.old_value);
      // Cùng một đề xuất xóa ảnh: so sánh storage path đã chuẩn hóa,
      // không so sánh URL ký tạm thời với đường dẫn lưu trong nhật ký.
      return Boolean(mediaPath && logPath && mediaPath === logPath);
    });
  });
  const pendingLogNumbers = new Map<string, number>();
  const pendingRequestNumbers = new Map<string, number>();
  const pendingPhotoNumbers = new Map<string, number>();
  // Đánh số chung theo thời điểm gửi giữa sửa hồ sơ, xóa ảnh và ký ức.
  const allPendingEntries = [
    ...pendingLogs.map((change) => ({
      kind: 'change' as const,
      id: change.id,
      timestamp: new Date(change.created_at).getTime() || 0,
    })),
    ...pendingRequests.filter((request) =>
      request.status === 'PENDING' || request.type === WIFE_ORDER_REQUEST_TYPE
    ).map((request) => ({
      kind: 'request' as const,
      id: request.req_id,
      timestamp: request.status === 'PENDING'
        ? (Number(request.ts || 0) < 1_000_000_000_000 ? Number(request.ts || 0) * 1000 : Number(request.ts || 0))
        : (request.reviewed_at ? new Date(request.reviewed_at).getTime() : (Number(request.ts || 0) < 1_000_000_000_000 ? Number(request.ts || 0) * 1000 : Number(request.ts || 0))),
    })),
    ...pendingPhotoRequests.map((item) => ({
      kind: 'photo' as const,
      id: item.id,
      timestamp: new Date(item.xoa_de_xuat_luc || item.created_at).getTime() || 0,
    })),
  ].sort((a, b) => b.timestamp - a.timestamp);
  // #1 là đề xuất mới nhất, đồng bộ với thứ tự hiển thị mới nhất ở đầu.
  allPendingEntries.forEach((entry, index) => {
    if (entry.kind === 'change') pendingLogNumbers.set(entry.id, index + 1);
    else if (entry.kind === 'request') pendingRequestNumbers.set(entry.id, index + 1);
    else pendingPhotoNumbers.set(entry.id, index + 1);
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-5 backdrop-blur-[1px]">
      <div className="bg-[#fdfaf3] w-full max-w-3xl max-h-[92vh] rounded-2xl shadow-2xl border border-amber-900/20 flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 bg-gradient-to-r from-stone-900 to-red-900 text-white flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <History className="w-5 h-5 text-amber-300" /> Lịch sử thay đổi
            </h2>
            <p className="text-xs text-amber-200/90">
              Nhật ký sửa kể cả Admin — tối đa 50 dòng mới nhất theo bộ lọc
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-stone-200 bg-white flex flex-wrap items-end gap-2 text-xs">
          <div>
            <label className="block font-bold text-stone-700 mb-1">Từ ngày</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-2 py-1.5 border border-stone-300 rounded-lg bg-white"
            />
          </div>
          <div>
            <label className="block font-bold text-stone-700 mb-1">Đến ngày</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-2 py-1.5 border border-stone-300 rounded-lg bg-white"
            />
          </div>
          <div className="flex-1 min-w-[140px]">
            <label className="block font-bold text-stone-700 mb-1">Người sửa</label>
            <input
              type="text"
              value={changedBy}
              onChange={(e) => setChangedBy(e.target.value)}
              placeholder="Tìm theo tên người sửa"
              className="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white"
            />
          </div>
          <div>
            <label className="block font-bold text-stone-700 mb-1">Nguồn</label>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="px-2 py-1.5 border border-stone-300 rounded-lg bg-white font-semibold"
            >
              <option value="">Tất cả nguồn</option>
              {(Object.keys(CHANGE_SOURCE_LABELS) as ChangeSource[]).map((s) => (
                <option key={s} value={s}>
                  {CHANGE_SOURCE_LABELS[s]}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={state === 'loading'}
            title="Áp dụng bộ lọc và tải lại dữ liệu mới nhất"
            className="px-4 py-1.5 rounded-lg bg-red-800 hover:bg-red-900 disabled:opacity-50 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${state === 'loading' ? 'animate-spin' : ''}`} />
            Lọc / Làm mới
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-1.5">
          {state === 'loading' && <p className="text-xs text-stone-500">Đang tải lịch sử...</p>}
          {state === 'unavailable' && (
            <p className="text-xs rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-amber-950 font-semibold">
              {CHANGE_LOG_NOT_ACTIVATED_MSG}
            </p>
          )}
          {state === 'ready' && rows.length === 0 && !pendingRequests.some((request) => request.status === 'PENDING') && pendingPhotoRequests.length === 0 && (
            <p className="text-xs text-stone-500">Không có thay đổi nào khớp bộ lọc.</p>
          )}
          {state === 'ready' && (() => {
            const timeline = [
              ...rows.map((change) => ({ kind: 'change' as const, id: change.id, timestamp: new Date(change.created_at).getTime() || 0, change })),
              ...pendingRequests.filter((request) =>
                request.status === 'PENDING' || request.type === WIFE_ORDER_REQUEST_TYPE
              ).map((request) => ({
                kind: 'request' as const, id: request.req_id,
                timestamp: request.status === 'PENDING'
                  ? (Number(request.ts || 0) < 1_000_000_000_000 ? Number(request.ts || 0) * 1000 : Number(request.ts || 0))
                  : (request.reviewed_at ? new Date(request.reviewed_at).getTime() : (Number(request.ts || 0) < 1_000_000_000_000 ? Number(request.ts || 0) * 1000 : Number(request.ts || 0))),
                request,
              })),
              // Đề xuất thêm con/vợ đã bị từ chối vẫn phải còn trong lịch sử,
              // dù không phát sinh member_changes vì dữ liệu thành viên không đổi.
              ...pendingRequests.filter((request) =>
                request.type === 'THEM_NGUOI' && request.status === 'REJECTED' &&
                (request.changes?._action?.new === 'CREATE_MEMBER' ||
                  ['xuat_dinh', 'con_gai', 'vo_dau'].includes(String(request.changes?.vai_tro?.new ?? '')))
              ).map((request) => ({
                kind: 'rejected-add-request' as const,
                id: request.req_id,
                timestamp: request.reviewed_at
                  ? new Date(request.reviewed_at).getTime()
                  : (Number(request.ts || 0) < 1_000_000_000_000 ? Number(request.ts || 0) * 1000 : Number(request.ts || 0)),
                request,
              })),
              ...pendingPhotoRequests.map((item) => ({
                kind: 'photo' as const, id: item.id,
                timestamp: new Date(item.xoa_de_xuat_luc || item.created_at).getTime() || 0,
                item,
              })),
            ].sort((a, b) => b.timestamp - a.timestamp).slice(0, 50);
            return timeline.map((entry) => {
              if (entry.kind === 'change') {
                const c = entry.change;
                const directMember = members.find((m) => m.id === c.member_id);
                const cancelledAdd = !directMember && c.source === 'huy-de-xuat-member'
                  ? pendingRequests.find((request) => request.type === 'THEM_NGUOI' && request.target_id === c.member_id && request.status === 'CANCELLED')
                  : undefined;
                const relatedId = String(cancelledAdd?.changes?._related_member_id?.new ?? cancelledAdd?.changes?.id_bo?.new ?? cancelledAdd?.changes?.id_me?.new ?? '');
                const relatedMember = members.find((m) => m.id === relatedId);
                const photoProposalKind = c.field === 'de_xuat_xoa_anh_dai_dien' ? 'avatar' : c.field === 'de_xuat_xoa_anh_mo' ? 'mo' : '';
                const matchingPhotoProposal = photoProposalKind ? media.find((item) =>
                  item.member_id === c.member_id && item.kind === photoProposalKind &&
                  normalizePhotoAuditPath(item.url) === normalizePhotoAuditPath(c.old_value) &&
                  Boolean(item.xoa_de_xuat_boi?.trim())
                ) : undefined;
                const approvedRequest = c.source === 'approve_request' && c.request_id
                  ? pendingRequests.find((request) => request.req_id === c.request_id)
                  : undefined;
                const proposedRole = String(approvedRequest?.changes?.vai_tro?.new ?? '');
                const isAddingPerson = approvedRequest?.type === 'THEM_NGUOI' ||
                  approvedRequest?.changes?._action?.new === 'CREATE_MEMBER';
                const addedName = String(approvedRequest?.changes?.ho_ten?.new ?? directMember?.ho_ten ?? '').trim();
                const relatedPersonId = String(
                  approvedRequest?.changes?._related_member_id?.new ??
                  approvedRequest?.changes?.id_bo?.new ??
                  approvedRequest?.changes?.id_me?.new ?? ''
                );
                const relatedPerson = members.find((m) => m.id === relatedPersonId) ?? relatedMember;
                const proposerName = String(
                  approvedRequest?.changes?._changed_by?.new ?? approvedRequest?.by ?? c.changed_by ?? ''
                ).trim();
                const approvedBy = approvedRequest?.reviewed_by ||
                  c.confirmed_by?.match(/^Admin \((.*?)\) đã duyệt/)?.[1] || '';
                const proposalTitle = isAddingPerson && addedName && relatedPerson
                  ? 'Người sửa ' + (proposerName || 'chưa rõ') + ' đề xuất thêm ' + (proposedRole === 'vo_dau' ? 'vợ' : 'con') + ' là ' + addedName + ' cho ' + relatedPerson.ho_ten + (approvedBy ? ' — Admin (' + approvedBy + ') đã duyệt' : '') + '.'
                  : undefined;
                return <ChangeRow
                  key={'change-' + c.id}
                  change={c}
                  pendingNumber={pendingLogNumbers.get(c.id)}
                  isPendingProposal={pendingLogNumbers.has(c.id)}
                  proposalBy={matchingPhotoProposal?.xoa_de_xuat_boi}
                  proposalTitle={proposalTitle}
                  memberName={directMember ? `${directMember.ho_ten} (${directMember.id})` : relatedMember ? `${relatedMember.ho_ten} (${relatedMember.id}) — hồ sơ cha/mẹ liên quan` : c.member_id}
                  memberLabel={directMember ? 'Người có thay đổi:' : 'Hồ sơ liên quan:'}
                  onMemberClick={directMember && onOpenMember ? () => onOpenMember(directMember) : relatedMember && onOpenMember ? () => onOpenMember(relatedMember) : undefined}
                />;
              }
              if (entry.kind === 'rejected-add-request') {
                const request = entry.request;
                const addedName = String(request.changes?.ho_ten?.new ?? 'Chưa rõ tên');
                const role = String(request.changes?.vai_tro?.new ?? '');
                const relationLabel = role === 'vo_dau' ? 'vợ' : 'con';
                const relatedId = String(request.changes?._related_member_id?.new ?? request.changes?.id_bo?.new ?? request.changes?.id_me?.new ?? '');
                const related = members.find((m) => m.id === relatedId);
                const proposer = String(request.changes?._changed_by?.new ?? request.by ?? 'Chưa rõ');
                const reviewer = request.reviewed_by || 'Chưa rõ';
                return <article key={'rejected-add-' + request.req_id} className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-stone-900">Người sửa {proposer} đề xuất thêm {relationLabel} là {addedName}{related ? ' cho ' + related.ho_ten : ''} — Admin ({reviewer}) đã từ chối.</strong>
                    <span className="rounded bg-rose-100 px-1.5 py-0.5 font-bold text-rose-900">ĐÃ TỪ CHỐI</span>
                  </div>
                  <p className="text-stone-600">Người đề xuất: <strong>{request.by || proposer}</strong> • Admin xử lý: <strong>{reviewer}</strong></p>
                  <RequestFieldSummary request={request} members={members} />
                  <p className="text-stone-600">Hồ sơ liên quan: {related && onOpenMember ? <button type="button" onClick={() => onOpenMember(related)} className="font-bold text-sky-800 underline">{related.ho_ten}</button> : <strong>{related?.ho_ten || relatedId || "Chưa rõ"}</strong>}</p>
                  {request.note?.trim() && <p className="text-stone-600">Ghi chú: {request.note}</p>}
                  {entry.timestamp > 0 && <p className="text-stone-500">{new Date(entry.timestamp).toLocaleString('vi-VN')}</p>}
                </article>;
              }
              if (entry.kind === 'photo') {
                const item = entry.item;
                const member = members.find((m) => m.id === item.member_id);
                const timestamp = item.xoa_de_xuat_luc || item.created_at;
                return <article key={'photo-proposal-' + item.id} className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex rounded bg-rose-200 px-1.5 py-0.5 font-bold text-rose-950">#{pendingPhotoNumbers.get(item.id)}</span>
                    <strong className="text-stone-900">Đề xuất xóa {item.kind === 'avatar' ? 'ảnh đại diện' : item.kind === 'mo' ? 'ảnh mộ' : 'ảnh tư liệu'}</strong>
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 font-bold text-amber-900">ĐANG CHỜ DUYỆT</span>
                  </div>
                  <p className="text-stone-600">Người đề xuất: <strong>{item.xoa_de_xuat_boi || 'Chưa rõ'}</strong></p>
                  <p className="text-stone-600">Hồ sơ liên quan: <strong>{member?.ho_ten || item.member_id}</strong></p>
                  {item.caption?.trim() && <p className="text-stone-600">Ảnh: {item.caption}</p>}
                  {onOpenMember && member && <button type="button" onClick={() => onOpenMember(member)} className="text-sky-800 font-bold underline">Mở hồ sơ</button>}
                  {timestamp && <p className="text-stone-500">{new Date(timestamp).toLocaleString('vi-VN')}</p>}
                </article>;
              }
              const request = entry.request;
              const member = members.find((m) => m.id === request.target_id);
              const relatedId = String(request.changes?._related_member_id?.new ?? request.changes?.id_bo?.new ?? request.changes?.id_me?.new ?? '');
              const related = members.find((m) => m.id === relatedId);
              return <article key={request.req_id} className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex rounded bg-rose-200 px-1.5 py-0.5 font-bold text-rose-950">#{pendingRequestNumbers.get(request.req_id)}</span>
                  <strong className="text-stone-900">{request.type === WIFE_ORDER_REQUEST_TYPE ? 'Đề xuất đổi thứ tự vợ của ' + (member?.ho_ten || 'người chồng') : request.type === 'THEM_NGUOI' ? 'Đề xuất thêm ' + (request.changes?.vai_tro?.new === 'vo_dau' ? 'vợ' : 'con') + (request.changes?.ho_ten?.new ? ': ' + String(request.changes.ho_ten.new) : '') : 'Đề xuất cập nhật hồ sơ'}</strong>
                  <span className={`rounded px-1.5 py-0.5 font-bold ${request.status === 'PENDING' ? 'bg-amber-100 text-amber-900' : request.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-900' : request.status === 'REJECTED' ? 'bg-rose-100 text-rose-900' : 'bg-stone-200 text-stone-800'}`}>{request.status === 'PENDING' ? 'ĐANG CHỜ DUYỆT' : request.status === 'APPROVED' ? 'ĐÃ DUYỆT' : request.status === 'REJECTED' ? 'ĐÃ TỪ CHỐI' : 'ĐÃ HỦY'}</span>
                </div>
                <p className="text-stone-600">Người đề xuất: <strong>{request.by || 'Chưa rõ'}</strong></p>
                {request.changes?._changed_by?.new && <p className="text-stone-600">Người sửa: <strong>{String(request.changes._changed_by.new)}</strong></p>}
                <p className="text-stone-600">Hồ sơ liên quan: {(related || member) && onOpenMember ? <button type="button" onClick={() => onOpenMember(related || member!)} className="font-bold text-sky-800 underline">{(related || member)!.ho_ten}</button> : <strong>{member?.ho_ten || related?.ho_ten || request.target_id}</strong>}</p>
                <RequestFieldSummary request={request} members={members} />
                {request.note?.trim() && <p className="text-stone-600">Ghi chú: {request.note}</p>}
                {entry.timestamp > 0 && <p className="text-stone-500">{new Date(entry.timestamp).toLocaleString('vi-VN')}</p>}
              </article>;
            });
          })()}

        </div>
      </div>
    </div>
  );
};
