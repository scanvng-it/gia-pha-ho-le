import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Clock3, FileImage, FileText } from 'lucide-react';
import { deviceIdentity } from '../lib/supabase';
import type { CsvColumnKey, Member, MemberMedia, PendingRequest } from '../types/genealogy';
import { FIELD_LABELS } from '../types/genealogy';

type Props = {
  requests: PendingRequest[];
  media: MemberMedia[];
  members: Member[];
};

function displayValue(value: string | number | null | undefined): string {
  if (value === null || value === undefined || String(value).trim() === '') return 'Trống';
  return String(value);
}

function displayTime(value: number | string | null | undefined): string {
  const date = typeof value === 'number' ? new Date(value) : new Date(value || '');
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('vi-VN');
}

export function MemberPendingProposals({ requests, media, members }: Props) {
  const [expanded, setExpanded] = useState(false);
  const pending = useMemo(() => {
    const ownRequests = requests
      .filter((request) => request.status === 'PENDING' && request.device_id === deviceIdentity.id)
      .map((request) => ({ kind: 'request' as const, request }));
    const ownPhotoRequests = media
      .filter((item) =>
        Boolean(item.xoa_de_xuat_boi?.trim()) &&
        item.xoa_de_xuat_device_id === deviceIdentity.id
      )
      .map((item) => ({ kind: 'photo' as const, item }));
    return [...ownRequests, ...ownPhotoRequests].sort((a, b) => {
      const at = a.kind === 'request' ? Number(a.request.ts) : Date.parse(a.item.xoa_de_xuat_luc || '');
      const bt = b.kind === 'request' ? Number(b.request.ts) : Date.parse(b.item.xoa_de_xuat_luc || '');
      return (Number.isFinite(bt) ? bt : 0) - (Number.isFinite(at) ? at : 0);
    });
  }, [requests, media]);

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
            {pending.length}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 font-semibold text-amber-800">
          {expanded ? 'Thu lại' : 'Xem đề xuất'}
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {expanded && (
        <div className="mt-2 max-h-64 space-y-2 overflow-y-auto rounded-xl border border-amber-200 bg-white p-2">
          {pending.length === 0 ? (
            <p className="px-2 py-3 text-center text-xs text-stone-500">
              Bạn hiện không có đề xuất nào đang chờ Admin duyệt.
            </p>
          ) : pending.map((entry) => {
            if (entry.kind === 'photo') {
              const member = members.find((candidate) => candidate.id === entry.item.member_id);
              return (
                <article key={'photo-' + entry.item.id} className="rounded-lg border border-stone-100 bg-stone-50 p-2.5">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-stone-900">
                    <FileImage className="h-3.5 w-3.5 text-amber-700" />
                    Đề xuất xóa ảnh · {member?.ho_ten || 'Hồ sơ thành viên'}
                  </p>
                  {entry.item.caption?.trim() && <p className="mt-1 text-xs text-stone-600">{entry.item.caption}</p>}
                  <p className="mt-1 text-[10px] text-stone-400">{displayTime(entry.item.xoa_de_xuat_luc)}</p>
                </article>
              );
            }
            const request = entry.request;
            const member = members.find((candidate) => candidate.id === request.target_id);
            const changes = Object.entries(request.changes || {}).filter(([key]) => key !== '_action');
            const createsMember = request.changes?._action?.new === 'CREATE_MEMBER';
            return (
              <article key={'request-' + request.req_id} className="rounded-lg border border-stone-100 bg-stone-50 p-2.5">
                <p className="flex items-center gap-1.5 text-xs font-bold text-stone-900">
                  <FileText className="h-3.5 w-3.5 text-amber-700" />
                  {createsMember ? 'Đề xuất thêm người' : 'Đề xuất cập nhật'} · {member?.ho_ten || (createsMember ? displayValue(request.changes?.ho_ten?.new) : 'Hồ sơ thành viên')}
                </p>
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
                <p className="mt-1 text-[10px] text-stone-400">{displayTime(request.ts || request.created_at)}</p>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
