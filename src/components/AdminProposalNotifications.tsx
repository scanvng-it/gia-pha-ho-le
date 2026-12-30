import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, ClipboardList, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { playNotificationChime } from '../utils/notificationSound';
import type { Member, MemberMedia, MemberStoryProposal, PendingRequest } from '../types/genealogy';
import { decodeWifeOrder, WIFE_ORDER_CHANGE_FIELD, WIFE_ORDER_REQUEST_TYPE } from '../utils/wifeOrder';

type AdminNotice = {
  id: string;
  title: string;
  detail: string;
  createdAt: number;
};

const STORAGE_KEY = 'gia_pha_admin_notice_seen_v1';
const NOTICES_KEY = 'gia_pha_admin_notice_items_v1';
const KNOWN_QUEUE_IDS_KEY = 'gia_pha_admin_known_queue_ids_v1';
const REAL_NAME_STATUS_KEY = 'gia_pha_admin_real_name_request_status_v1';

function readRealNameStatuses(): Record<string, string> | null {
  try {
    const raw = localStorage.getItem(REAL_NAME_STATUS_KEY);
    if (raw === null) return null;
    const value = JSON.parse(raw);
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, string> : {};
  } catch { return null; }
}

function readKnownQueueIds(): string[] | null {
  try {
    const raw = localStorage.getItem(KNOWN_QUEUE_IDS_KEY);
    if (raw === null) return null;
    const value = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((x) => typeof x === 'string') : [];
  } catch { return null; }
}

function readNotices(): AdminNotice[] {
  try {
    const value = JSON.parse(localStorage.getItem(NOTICES_KEY) || '[]');
    return Array.isArray(value) ? value.filter((x) => x && typeof x.id === 'string' && !x.id.startsWith('story-proposal:')) : [];
  } catch { return []; }
}

function readSeen(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(value) ? value.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function AdminProposalNotifications({
  members,
  queueCount,
  queueOpen,
  onOpenQueue,
}: {
  members: Member[];
  queueCount: number;
  queueOpen: boolean;
  onOpenQueue: () => void;
}) {
  const [notices, setNotices] = useState<AdminNotice[]>(readNotices);
  const [seen, setSeen] = useState<string[]>(readSeen);
  const [open, setOpen] = useState(false);
  const [identityPendingCount, setIdentityPendingCount] = useState(0);
  const knownIdsRef = useRef<Set<string> | null>(null);
  const realNameStatusesRef = useRef<Record<string, string> | null>(readRealNameStatuses());
  const mountedAtRef = useRef(Date.now());
  // Refs make "mark as read" immediate even if a 6-second poll is still in flight.
  const seenRef = useRef<string[]>(readSeen());
  const loadSequenceRef = useRef(0);
  const queueOpenRef = useRef(queueOpen);
  const queueVisitPendingRef = useRef(false);
  queueOpenRef.current = queueOpen;

  const load = useCallback(async () => {
    if (!supabase) return;
    const sequence = ++loadSequenceRef.current;
    const [requestsRes, mediaRes, identityRes, realNameRes] = await Promise.all([
      supabase.from('pending_requests').select('req_id,target_id,type,by,ts,status,changes').eq('status', 'PENDING').order('ts', { ascending: false }).limit(100),
      supabase.from('member_media').select('id,member_id,xoa_de_xuat_boi,xoa_de_xuat_luc').not('xoa_de_xuat_boi', 'is', null).neq('xoa_de_xuat_boi', '').limit(100),
      supabase.from('member_editor_identity_change_requests').select('id,requested_editor_name,current_editor_id,requested_at,status').eq('status', 'PENDING').order('requested_at', { ascending: false }).limit(100),
      supabase.from('member_real_name_change_requests').select('id,target_editor_name,completed_editor_name,requested_by,created_at,completed_at,status').order('created_at', { ascending: false }).limit(500),
    ]);
    if (!identityRes.error) setIdentityPendingCount(identityRes.data?.length ?? 0);
    // Ignore an older response that completed after a newer refresh.
    if (sequence !== loadSequenceRef.current) return;
    const next: AdminNotice[] = [];

    if (!requestsRes.error && requestsRes.data) {
      for (const request of requestsRes.data as (Pick<PendingRequest, 'req_id' | 'target_id' | 'type' | 'by' | 'ts' | 'status'> & { changes?: PendingRequest['changes'] })[]) {
        const member = members.find((m) => m.id === request.target_id);
        const changes = request.changes || {};
        const isCreateNew = changes._action?.new === 'CREATE_MEMBER';
        const isWifeProposal = isCreateNew &&
          String(changes.vai_tro?.new ?? '').trim() === 'vo_dau' &&
          Boolean(String(changes.id_chong?.new ?? '').trim());
        const isWifeOrderChange = request.type === WIFE_ORDER_REQUEST_TYPE;
        const wifeNames = (side: 'old' | 'new') =>
          decodeWifeOrder(changes[WIFE_ORDER_CHANGE_FIELD]?.[side])
            .map((id) => members.find((m) => m.id === id)?.ho_ten || 'Người trong gia phả');
        const husbandId = String(changes.id_chong?.new ?? '').trim();
        const husband = husbandId ? members.find((m) => m.id === husbandId) : member;
        const newName = String(changes.ho_ten?.new ?? '').trim() || 'Người mới';
        next.push({
          id: 'request:' + request.req_id,
          title: isWifeOrderChange
            ? 'Đề xuất đổi thứ tự vợ · ' + (husband?.ho_ten || 'Hồ sơ người chồng')
            : isWifeProposal ? 'Đề xuất thêm vợ · ' + newName : 'Có đề xuất mới cần duyệt',
          detail: (isWifeOrderChange
            ? 'Thứ tự cũ: ' + wifeNames('old').join(' → ') + '  →  Thứ tự mới: ' + wifeNames('new').join(' → ')
            : isWifeProposal
              ? 'Quan hệ với: ' + (husband?.ho_ten ? husband.ho_ten + ' (chồng)' : 'Chưa xác định được họ tên chồng')
              : (member?.ho_ten || 'Hồ sơ thành viên')) +
            (request.by ? ' · Người gửi: ' + request.by : ''),
          createdAt: Number(request.ts) || Date.now(),
        });
      }
    }

    if (!mediaRes.error && mediaRes.data) {
      for (const media of mediaRes.data as Pick<MemberMedia, 'id' | 'member_id' | 'xoa_de_xuat_boi' | 'xoa_de_xuat_luc'>[]) {
        const member = members.find((m) => m.id === media.member_id);
        const submittedAt = media.xoa_de_xuat_luc ? new Date(media.xoa_de_xuat_luc).getTime() : Date.now();
        // A media row can be proposed for deletion more than once after Admin rejects it.
        // Include submission time so each new attempt gets its own unread notification.
        next.push({
          id: 'photo-delete:' + media.id + ':' + submittedAt,
          title: 'Có đề xuất xóa ảnh cần duyệt',
          detail: (member?.ho_ten || 'Hồ sơ thành viên') + (media.xoa_de_xuat_boi ? ' · Người gửi: ' + media.xoa_de_xuat_boi : ''),
          createdAt: submittedAt,
        });
      }
    }


    if (!identityRes.error && identityRes.data) {
      for (const request of identityRes.data as { id: string; requested_editor_name: string; requested_at: string }[]) {
        next.push({
          id: 'editor-identity:' + request.id,
          title: 'Có yêu cầu đổi người sửa cần duyệt',
          detail: 'Xin chuyển sang: ' + request.requested_editor_name,
          createdAt: new Date(request.requested_at).getTime() || Date.now(),
        });
      }
    }

    // Theo dõi yêu cầu Admin bắt thành viên khai báo lại tên. Chỉ tạo thông báo
    // khi trạng thái chuyển từ PENDING sang COMPLETED, tức thành viên đã lưu tên mới.
    if (!realNameRes.error && realNameRes.data) {
      const rows = realNameRes.data as Array<{
        id: string; target_editor_name: string; completed_editor_name: string;
        requested_by: string; created_at: string; completed_at: string | null; status: string;
      }>;
      let knownStatuses = realNameStatusesRef.current;
      if (knownStatuses === null) {
        // Lần đầu triển khai: lấy trạng thái hiện tại làm mốc, không phát lại lịch sử cũ.
        knownStatuses = Object.fromEntries(rows.map((row) => [row.id, row.status]));
      } else {
        for (const row of rows) {
          const completedAfterMount = row.status === 'COMPLETED' && Boolean(row.completed_at) && new Date(row.created_at).getTime() >= mountedAtRef.current;
          if ((knownStatuses[row.id] === 'PENDING' && row.status === 'COMPLETED') || (knownStatuses[row.id] === undefined && completedAfterMount)) {
            const oldName = row.target_editor_name?.trim() || 'Chưa rõ tên cũ';
            const newName = row.completed_editor_name?.trim() || 'Tên mới';
            next.push({
              id: 'real-name-completed:' + row.id,
              title: 'Thành viên đã đổi tên theo yêu cầu của Admin thành công',
              detail: `Từ: “${oldName}” → Sang: “${newName}” · Thành viên đã xác nhận và lưu tên mới.`,
              createdAt: row.completed_at ? new Date(row.completed_at).getTime() : Date.now(),
            });
          }
          knownStatuses[row.id] = row.status;
        }
      }
      realNameStatusesRef.current = knownStatuses;
      try {
        const entries = Object.entries(knownStatuses).slice(-1000);
        localStorage.setItem(REAL_NAME_STATUS_KEY, JSON.stringify(Object.fromEntries(entries)));
      } catch { /* storage may be unavailable */ }
    }

    // Ký ức có khu vực thông báo riêng trong nút Ký ức; không trộn vào chuông Duyệt.
    // If Admin opened the FIFO queue, also consume notices from a poll
    // that finishes after the modal has already been closed.
    if (queueOpenRef.current || queueVisitPendingRef.current) {
      const nextSeen = Array.from(new Set([...seenRef.current, ...next.map((notice) => notice.id)])).slice(-500);
      seenRef.current = nextSeen;
      setSeen(nextSeen);
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSeen)); } catch { /* storage may be unavailable */ }
      if (!queueOpenRef.current) queueVisitPendingRef.current = false;
    }

    const nextIds = new Set(next.map((notice) => notice.id));
    let knownIds = knownIdsRef.current;
    if (knownIds === null) {
      const savedIds = readKnownQueueIds();
      if (savedIds !== null) {
        knownIds = new Set(savedIds);
      } else {
        // Upgrade path: reuse the previous unread-notice list as a baseline.
        // On a truly fresh install, record the current queue without ringing.
        const previousNoticeIds = readNotices().map((notice) => notice.id);
        knownIds = new Set(previousNoticeIds.length ? previousNoticeIds : nextIds);
      }
    }
    if (Array.from(nextIds).some((id) => !knownIds!.has(id))) {
      playNotificationChime();
    }
    // Keep historical IDs too: a delayed/stale response must not ring again.
    const mergedIds = new Set([...knownIds, ...nextIds]);
    knownIdsRef.current = mergedIds;
    try {
      localStorage.setItem(KNOWN_QUEUE_IDS_KEY, JSON.stringify([...mergedIds].slice(-1500)));
    } catch { /* storage may be unavailable */ }

    setNotices((previous) => {
      // Read the latest seen IDs at commit time, not the stale value captured
      // when this network request started. This prevents green badges returning
      // after Admin has already opened/read the notifications.
      const currentSeen = new Set(seenRef.current);
      const merged = new Map<string, AdminNotice>();
      for (const notice of previous) if (!currentSeen.has(notice.id)) merged.set(notice.id, notice);
      for (const notice of next) if (!currentSeen.has(notice.id)) merged.set(notice.id, notice);
      const result = Array.from(merged.values()).sort((a, b) => b.createdAt - a.createdAt).slice(0, 100);
      try { localStorage.setItem(NOTICES_KEY, JSON.stringify(result)); } catch { /* storage may be unavailable */ }
      return result;
    });
  }, [members]);

  useEffect(() => {
    if (!supabase) return;
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 5000);
    const onFocus = () => void load();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    const channel = supabase.channel('admin-live-notification-badges')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'pending_requests' }, (payload) => {
        const row = payload.new as { req_id?: string; type?: string };
        if (row?.type === WIFE_ORDER_REQUEST_TYPE && row.req_id) {
          const noticeId = 'request:' + row.req_id;
          const storedIds = readKnownQueueIds();
          if (knownIdsRef.current) {
            if (!knownIdsRef.current.has(noticeId)) playNotificationChime();
            knownIdsRef.current.add(noticeId);
          } else {
            // Khi thiết bị chưa có danh sách ID đã biết, INSERT mới vẫn phải
            // phát chuông; sau đó ghi nhận ID để tránh kêu lặp ở lần tải tiếp.
            const known = new Set(storedIds ?? []);
            if (!known.has(noticeId)) playNotificationChime();
            known.add(noticeId);
            knownIdsRef.current = known;
            try { localStorage.setItem(KNOWN_QUEUE_IDS_KEY, JSON.stringify([...known].slice(-1500))); } catch { /* ignore */ }
          }
        }
        void load();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'pending_requests' }, () => { void load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'member_media' }, () => { void load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'member_editor_identity_change_requests' }, () => { void load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'member_real_name_change_requests' }, () => { void load(); })
      .subscribe();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      void supabase!.removeChannel(channel);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  const unread = useMemo(() => notices.filter((notice) => !seen.includes(notice.id)), [notices, seen]);

  const markAllSeen = () => {
    const next = Array.from(new Set([...seenRef.current, ...notices.map((notice) => notice.id)])).slice(-500);
    // Update the ref synchronously so in-flight polling cannot restore green badges.
    seenRef.current = next;
    setSeen(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      localStorage.setItem(NOTICES_KEY, JSON.stringify([]));
    } catch { /* storage may be unavailable */ }
    setNotices([]);
  };
  const markAllSeenRef = useRef(markAllSeen);
  markAllSeenRef.current = markAllSeen;

  // Opening the FIFO queue counts as reading it. Keep a one-shot latch so
  // a poll started while the queue was open cannot restore a green badge
  // even if its response arrives just after Admin closes the modal.
  useEffect(() => {
    if (!queueOpen) return;
    queueVisitPendingRef.current = true;
    markAllSeenRef.current();
  }, [queueOpen]);

  if (!supabase) return null;

  return (
    <>
      {open && (
        <section className="fixed right-4 top-20 z-[70] flex max-h-[min(70vh,34rem)] w-[min(23rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl">
          <header className="flex items-center justify-between border-b border-stone-100 bg-amber-50 px-4 py-3">
            <div>
              <h2 className="text-sm font-extrabold text-stone-900">Thông báo dành cho Admin</h2>
              <p className="text-[11px] text-stone-600">{unread.length ? unread.length + ' đề xuất mới chưa xem' : 'Không có thông báo mới'}</p>
            </div>
            <button type="button" aria-label="Đóng" onClick={() => { markAllSeen(); setOpen(false); }} className="rounded-lg p-2 text-stone-600 hover:bg-amber-100"><X size={18} /></button>
          </header>
          <div className="overflow-y-auto">
            {notices.length === 0 ? (
              <p className="p-5 text-center text-sm text-stone-500">Chưa có đề xuất chờ duyệt.</p>
            ) : notices.map((notice) => (
              <article key={notice.id} className="border-b border-stone-100 p-3">
                <p className="text-sm font-bold text-stone-900">{notice.title}</p>
                <p className="mt-1 text-xs text-stone-600">{notice.detail}</p>
                <p className="mt-1 text-[10px] text-stone-400">{new Date(notice.createdAt).toLocaleString('vi-VN')}</p>
              </article>
            ))}
          </div>
          <footer className="border-t border-stone-100 p-3">
            <button type="button" onClick={() => { markAllSeen(); setOpen(false); onOpenQueue(); }} className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-900 px-3 py-2.5 text-sm font-bold text-white">
              <ClipboardList size={16} /> Mở danh sách duyệt
            </button>
          </footer>
        </section>
      )}
      <button
        type="button"
        aria-label="Mở danh sách duyệt và thông báo Admin"
        onClick={() => setOpen((value) => !value)}
        className="relative px-2.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-amber-950 text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
        title="Phê duyệt hàng chờ FIFO & Thông báo mới"
      >
        <Bell className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Duyệt</span>
        <span className="px-1.5 py-0.2 rounded-full bg-red-900 text-white text-[10px]">{queueCount + identityPendingCount}</span>
        {unread.length > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-400 px-1 text-[9px] font-extrabold text-emerald-950 ring-1 ring-white">{unread.length > 9 ? '9+' : unread.length}</span>}
      </button>
    </>
  );
}
