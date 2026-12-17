import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, ClipboardList, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { playNotificationChime } from '../utils/notificationSound';
import type { Member, MemberMedia, PendingRequest } from '../types/genealogy';

type AdminNotice = {
  id: string;
  title: string;
  detail: string;
  createdAt: number;
};

const STORAGE_KEY = 'gia_pha_admin_notice_seen_v1';
const NOTICES_KEY = 'gia_pha_admin_notice_items_v1';
const KNOWN_QUEUE_IDS_KEY = 'gia_pha_admin_known_queue_ids_v1';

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
    return Array.isArray(value) ? value.filter((x) => x && typeof x.id === 'string') : [];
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
  onOpenQueue,
}: {
  members: Member[];
  queueCount: number;
  onOpenQueue: () => void;
}) {
  const [notices, setNotices] = useState<AdminNotice[]>(readNotices);
  const [seen, setSeen] = useState<string[]>(readSeen);
  const [open, setOpen] = useState(false);
  const knownIdsRef = useRef<Set<string> | null>(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    const [requestsRes, mediaRes] = await Promise.all([
      supabase.from('pending_requests').select('req_id,target_id,type,by,ts,status').eq('status', 'PENDING').order('ts', { ascending: false }).limit(100),
      supabase.from('member_media').select('id,member_id,xoa_de_xuat_boi,xoa_de_xuat_luc').not('xoa_de_xuat_boi', 'is', null).neq('xoa_de_xuat_boi', '').limit(100),
    ]);
    const next: AdminNotice[] = [];

    if (!requestsRes.error && requestsRes.data) {
      for (const request of requestsRes.data as Pick<PendingRequest, 'req_id' | 'target_id' | 'type' | 'by' | 'ts' | 'status'>[]) {
        const member = members.find((m) => m.id === request.target_id);
        next.push({
          id: 'request:' + request.req_id,
          title: 'Có đề xuất mới cần duyệt',
          detail: (member?.ho_ten || 'Hồ sơ thành viên') + (request.by ? ' · Người gửi: ' + request.by : ''),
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
      const merged = new Map<string, AdminNotice>();
      for (const notice of previous) if (!seen.includes(notice.id)) merged.set(notice.id, notice);
      for (const notice of next) if (!seen.includes(notice.id)) merged.set(notice.id, notice);
      const result = Array.from(merged.values()).sort((a, b) => b.createdAt - a.createdAt).slice(0, 100);
      try { localStorage.setItem(NOTICES_KEY, JSON.stringify(result)); } catch { /* storage may be unavailable */ }
      return result;
    });
  }, [members, seen]);

  useEffect(() => {
    if (!supabase) return;
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 6000);
    const onFocus = () => void load();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  const unread = useMemo(() => notices.filter((notice) => !seen.includes(notice.id)), [notices, seen]);

  const markAllSeen = () => {
    const next = Array.from(new Set([...seen, ...notices.map((notice) => notice.id)])).slice(-500);
    setSeen(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      localStorage.setItem(NOTICES_KEY, JSON.stringify([]));
    } catch { /* storage may be unavailable */ }
    setNotices([]);
  };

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
            <button type="button" aria-label="Đóng" onClick={() => setOpen(false)} className="rounded-lg p-2 text-stone-600 hover:bg-amber-100"><X size={18} /></button>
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
        <span className="px-1.5 py-0.2 rounded-full bg-red-900 text-white text-[10px]">{queueCount}</span>
        {unread.length > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-400 px-1 text-[9px] font-extrabold text-emerald-950 ring-1 ring-white">{unread.length > 9 ? '9+' : unread.length}</span>}
      </button>
    </>
  );
}
