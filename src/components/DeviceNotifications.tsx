import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Check, CheckCheck, Facebook, Heart, Send, MessageCircle, X } from 'lucide-react';
import { deviceIdentity, supabase } from '../lib/supabase';
import { playNotificationChime } from '../utils/notificationSound';
import type { Member } from '../types/genealogy';

type DeviceNotification = {
  id: string;
  device_id: string;
  request_id: string;
  target_id: string;
  status: 'APPROVED' | 'REJECTED';
  notification_type?: 'PROPOSAL' | 'PHOTO_DELETE' | 'CONFIRMATION' | 'STORY_PROPOSAL';
  target_name: string;
  sender_name: string;
  note: string;
  created_at: string;
  read_at: string | null;
};

const DEVICE_KNOWN_IDS_PREFIX = 'gia_pha_device_notification_known_v1:';

function safeAdminContactLink(value: string | undefined, hosts: string[]): string {
  const raw = value?.trim();
  if (!raw) return '';
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && hosts.includes(url.hostname.toLowerCase()) ? url.toString() : '';
  } catch {
    return '';
  }
}

function readKnownDeviceIds(key: string): string[] | null {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    const value = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((x) => typeof x === 'string') : [];
  } catch { return null; }
}

type Props = {
  members: Member[];
  onOpenMember: (member: Member) => void;
};

export function DeviceNotifications({ members, onOpenMember }: Props) {
  const [items, setItems] = useState<DeviceNotification[]>([]);
  const [open, setOpen] = useState(false);
  const knownIdsRef = useRef<Set<string> | null>(null);
  const knownIdsStorageKey = DEVICE_KNOWN_IDS_PREFIX + deviceIdentity.id;

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from('device_notifications')
      .select('*')
      .eq('device_id', deviceIdentity.id)
      .order('created_at', { ascending: false })
      .limit(40);
    if (!error && data) {
      const next = data as DeviceNotification[];
      const nextIds = new Set(next.map((item) => item.id));
      let knownIds = knownIdsRef.current;
      if (knownIds === null) {
        const savedIds = readKnownDeviceIds(knownIdsStorageKey);
        // First install establishes a baseline; later app resumes compare
        // against the IDs persisted by the previous session.
        knownIds = new Set(savedIds ?? nextIds);
      }
      if (Array.from(nextIds).some((id) => !knownIds!.has(id))) {
        playNotificationChime();
      }
      const mergedIds = new Set([...knownIds, ...nextIds]);
      knownIdsRef.current = mergedIds;
      try {
        localStorage.setItem(knownIdsStorageKey, JSON.stringify([...mergedIds].slice(-500)));
      } catch { /* storage may be unavailable */ }
      setItems(next);
    }
  }, [knownIdsStorageKey]);

  useEffect(() => {
    if (!supabase) return;
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 30000);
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

  const unreadCount = useMemo(() => items.filter((item) => !item.read_at).length, [items]);

  // Keep the empty panel visible briefly so the member can see that all notices were read.
  useEffect(() => {
    if (!open || unreadCount > 0) return;
    const closeTimer = window.setTimeout(() => setOpen(false), 2000);
    return () => window.clearTimeout(closeTimer);
  }, [open, unreadCount]);

  const markRead = useCallback(async (item: DeviceNotification) => {
    if (item.read_at || !supabase) return;
    const readAt = new Date().toISOString();
    const { error } = await supabase
      .from('device_notifications')
      .update({ read_at: readAt })
      .eq('id', item.id);
    if (!error) {
      setItems((current) => current.map((row) => row.id === item.id ? { ...row, read_at: readAt } : row));
    }
  }, []);

  const markAllRead = useCallback(async () => {
    if (!supabase || unreadCount === 0) return;
    const readAt = new Date().toISOString();
    const { error } = await supabase
      .from('device_notifications')
      .update({ read_at: readAt })
      .eq('device_id', deviceIdentity.id)
      .is('read_at', null);
    if (!error) {
      setItems((current) => current.map((item) => item.read_at ? item : { ...item, read_at: readAt }));
    }
  }, [unreadCount]);

  const openMemberFromNotice = async (item: DeviceNotification) => {
    const member = item.target_id
      ? members.find((candidate) => candidate.id === item.target_id)
      : undefined;
    if (!member) return;
    await markRead(item);
    setOpen(false);
    onOpenMember(member);
  };

  const titleFor = (item: DeviceNotification) => {
    if (item.notification_type === 'PHOTO_DELETE') {
      return item.status === 'APPROVED' ? 'Đề xuất xóa ảnh đã được duyệt' : 'Admin đã quyết định giữ ảnh';
    }
    if (item.notification_type === 'STORY_PROPOSAL') {
      return item.note?.split('. Admin xử lý:')[0]?.trim() || (item.status === 'APPROVED' ? 'Đề xuất ký ức đã được Admin duyệt' : 'Đề xuất ký ức bị Admin từ chối');
    }
    if (item.notification_type === 'CONFIRMATION') {
      return item.status === 'APPROVED' ? 'Xác nhận cả họ đã được duyệt' : 'Admin đã gỡ xác nhận cả họ';
    }
    return item.status === 'APPROVED' ? 'Đề xuất của bạn đã được Admin chấp nhận' : 'Đề xuất của bạn chưa được Admin chấp nhận';
  };

  const decisionTextFor = (item: DeviceNotification) => {
    if (item.notification_type === 'PHOTO_DELETE' && item.status === 'REJECTED') {
      return 'Admin quyết định giữ lại ảnh, không duyệt xóa. Cần thêm thời gian để xác minh thông tin trước khi xét duyệt. Vui lòng liên hệ Admin.';
    }
    if (item.notification_type === 'PHOTO_DELETE' && item.status === 'APPROVED') {
      return 'Admin đã chấp nhận yêu cầu xóa ảnh.';
    }
    if (item.notification_type === 'STORY_PROPOSAL') {
      const adminNote = item.note?.match(/Admin xử lý: ([^.]+)/)?.[1];
      const reviewNote = item.note?.match(/Ghi chú: ([\\s\\S]*)$/)?.[1]?.trim();
      const action = item.note?.includes('Đề xuất thêm ký ức') ? 'add'
        : item.note?.includes('Đề xuất chỉnh sửa ký ức') ? 'update'
          : item.note?.includes('Đề xuất xóa ký ức') ? 'delete' : '';
      const result = item.status === 'APPROVED'
        ? action === 'delete' ? 'Bài ký ức đã được xóa khỏi hồ sơ.'
          : action === 'add' ? 'Bài ký ức mới đã được thêm vào hồ sơ.'
            : 'Bài ký ức đã được cập nhật theo đề xuất.'
        : 'Admin không chấp nhận đề xuất này; nội dung ký ức hiện tại được giữ nguyên. Vui lòng liên hệ Admin nếu cần trao đổi hoặc biết thêm lý do.';
      return [result, adminNote ? `Admin xử lý: ${adminNote}.` : '', reviewNote ? `Lý do / ghi chú: ${reviewNote}` : ''].filter(Boolean).join(' ');
    }
    if (item.notification_type === 'CONFIRMATION' && item.status === 'APPROVED') {
      return 'Admin đã xem xét và duyệt xác nhận cả họ.';
    }
    if (item.notification_type === 'CONFIRMATION' && item.status === 'REJECTED') {
      return 'Admin đã gỡ trạng thái xác nhận cả họ. Vui lòng liên hệ Admin nếu cần biết thêm thông tin.';
    }
    return item.status === 'APPROVED'
      ? 'Admin đã xem xét và chấp nhận đề xuất của bạn.'
      : 'Admin chưa chấp nhận đề xuất này. Vui lòng liên hệ Admin để biết thêm thông tin.';
  };

  if (!supabase) return null;

  return (
    <>
      {open && (
        <section className="fixed right-4 top-20 z-[70] flex max-h-[min(70vh,34rem)] w-[min(23rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl">
          <header className="flex items-center justify-between border-b border-stone-100 bg-amber-50 px-4 py-3">
            <div>
              <h2 className="text-sm font-extrabold text-stone-900">Thông báo của thiết bị này</h2>
              <p className="text-[11px] text-stone-600">{unreadCount ? unreadCount + ' thông báo chưa đọc' : 'Đã xem hết thông báo'}</p>
            </div>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllRead()}
                  className="rounded-lg px-2 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  Đã xem tất cả
                </button>
              )}
              <button type="button" aria-label="Đóng" onClick={() => setOpen(false)} className="rounded-lg p-2 text-stone-600 hover:bg-amber-100">
                <X size={18} />
              </button>
            </div>
          </header>
          <div className="overflow-y-auto">
            {items.filter((item) => !item.read_at).length === 0 ? (
              <p className="p-5 text-center text-sm text-stone-500">Không còn thông báo chưa xem.</p>
            ) : items.filter((item) => !item.read_at).map((item) => (
              <article key={item.id} className="border-b border-stone-100 bg-amber-50/70 p-3">
                <div className="flex items-start gap-2">
                  {item.status === 'APPROVED'
                    ? <Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                    : <X className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-stone-900">
                      <Heart className="mr-1 inline h-4 w-4 fill-rose-400 text-rose-500 align-[-3px]" />
                      {titleFor(item)}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-stone-700">
                      Hồ sơ:{' '}
                      <button
                        type="button"
                        onClick={() => void openMemberFromNotice(item)}
                        className="font-bold text-red-900 underline decoration-dotted underline-offset-2"
                      >
                        {item.target_name || 'Thành viên'}
                      </button>
                    </p>
                    {item.sender_name && <p className="mt-1 text-xs text-stone-600">Người sửa: {item.sender_name}</p>}
                    <p className="mt-1 text-xs leading-relaxed text-stone-600">Ghi chú của bạn: {item.note?.trim() || 'Không có ghi chú.'}</p>
                    <div className={`mt-2 rounded-xl border px-3 py-2 text-xs leading-relaxed ${
                      item.status === 'APPROVED'
                        ? 'border-emerald-100 bg-emerald-50 text-emerald-800'
                        : 'border-rose-100 bg-rose-50 text-rose-800'
                    }`}>
                      {decisionTextFor(item)}
                    </div>
                    {(() => {
                      const admin = members.find((candidate) =>
                        candidate.ho_ten.trim().toLocaleLowerCase('vi') === item.sender_name.trim().toLocaleLowerCase('vi')
                      );
                      const contacts = [
                        { label: 'Zalo', href: safeAdminContactLink(admin?.lien_he_zalo, ['zalo.me']), Icon: MessageCircle, style: 'border-sky-200 bg-sky-50 text-sky-800' },
                        { label: 'Facebook / Messenger', href: safeAdminContactLink(admin?.lien_he_facebook, ['facebook.com', 'www.facebook.com', 'm.me']), Icon: Facebook, style: 'border-blue-200 bg-blue-50 text-blue-800' },
                        { label: 'Telegram', href: safeAdminContactLink(admin?.lien_he_telegram, ['t.me', 'telegram.me']), Icon: Send, style: 'border-cyan-200 bg-cyan-50 text-cyan-800' },
                      ].filter((contact) => contact.href);
                      return (
                        <div className="mt-2 rounded-xl border border-stone-200 bg-white p-2.5">
                          <p className="mb-2 text-[11px] font-bold text-stone-700">Liên hệ Admin{item.sender_name ? ` (${item.sender_name})` : ''}</p>
                          {contacts.length ? (
                            <div className="flex flex-wrap gap-2">
                              {contacts.map(({ label, href, Icon, style }) => (
                                <a key={label} href={href} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-bold ${style}`}>
                                  <Icon size={14} /> {label}
                                </a>
                              ))}
                            </div>
                          ) : (
                            <p className="text-[11px] leading-relaxed text-stone-500">
                              Admin chưa cập nhật liên kết Zalo, Facebook hoặc Telegram trong hồ sơ của mình.
                            </p>
                          )}
                        </div>
                      );
                    })()}
                    <p className="mt-1 text-[10px] text-stone-400">{new Date(item.created_at).toLocaleString('vi-VN')}</p>
                    <button
                      type="button"
                      onClick={() => void markRead(item)}
                      className="mt-2 text-[11px] font-semibold text-stone-600 underline"
                    >
                      Đánh dấu đã xem
                    </button>
                  </div>
                  <button type="button" title="Đánh dấu đã xem" onClick={() => void markRead(item)} className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100">
                    <CheckCheck size={16} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {unreadCount > 0 && (
        <button
          type="button"
          aria-label="Mở thông báo chưa xem"
          onClick={() => setOpen((value) => !value)}
          className="fixed right-4 top-16 z-[65] flex h-12 w-12 items-center justify-center rounded-full bg-red-900 text-white shadow-xl ring-2 ring-white transition hover:bg-red-800"
        >
          <Bell size={21} />
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-extrabold text-red-950">{unreadCount > 9 ? '9+' : unreadCount}</span>
        </button>
      )}
    </>
  );
}
