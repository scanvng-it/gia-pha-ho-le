import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Check, CheckCheck, Facebook, Heart, Megaphone, X } from 'lucide-react';
import { deviceIdentity, supabase } from '../lib/supabase';
import { playNotificationChime, prepareNotificationAudio } from '../utils/notificationSound';
import type { Member } from '../types/genealogy';

type DeviceNotification = {
  id: string;
  device_id: string;
  request_id: string;
  target_id: string;
  status: 'APPROVED' | 'REJECTED';
  notification_type?: 'PROPOSAL' | 'PHOTO_DELETE' | 'CONFIRMATION' | 'STORY_PROPOSAL' | 'ANNOUNCEMENT' | 'EDITOR_IDENTITY';
  target_name: string;
  sender_name: string;
  note: string;
  created_at: string;
  read_at: string | null;
  kind?: 'announcement';
};

const PREFIX = 'gia_pha_device_notification_v2:';
const storageKey = PREFIX + deviceIdentity.id;
const readKey = storageKey + ':read';
const bellPositionKey = storageKey + ':bell-position';
const identityPendingKey = 'gia_pha_member_identity_pending_requests_v1';

function safeAdminContactLink(value: string | undefined, hosts: string[]): string {
  const raw = value?.trim();
  if (!raw) return '';
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && hosts.includes(url.hostname.toLowerCase()) ? url.toString() : '';
  } catch { return ''; }
}
function readJson<T>(key: string, fallback: T): T {
  try { const value = localStorage.getItem(key); return value ? JSON.parse(value) as T : fallback; }
  catch { return fallback; }
}

type Props = { members: Member[]; editorName: string; onOpenMember: (member: Member) => void };

export function DeviceNotifications({ members, editorName, onOpenMember }: Props) {
  // Đăng ký sớm các sự kiện mở khóa âm thanh; thao tác chạm/nhấn đầu tiên
  // của thành viên sẽ cho phép chuông ba nốt phát khi có thông báo đến.
  useEffect(() => { prepareNotificationAudio(); }, []);
  const [items, setItems] = useState<DeviceNotification[]>(() => readJson<DeviceNotification[]>(storageKey, []));
  const [adminContacts, setAdminContacts] = useState<Record<string, { facebook_url: string; zalo_phone: string }>>({});
  const [open, setOpen] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [bellPosition, setBellPosition] = useState<{ left: number; top: number } | null>(() => {
    try {
      const saved = localStorage.getItem(bellPositionKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Number.isFinite(parsed.left) && Number.isFinite(parsed.top)) return parsed;
      }
    } catch { /* use default position */ }
    return null;
  });
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; left: number; top: number; moved: boolean } | null>(null);
  const suppressClickRef = useRef(false);

  // Tự nhận biết các hộp thoại/bảng phủ toàn màn hình trong ứng dụng.
  // Khi có bảng mở, chỉ đổi vị trí hiển thị tạm thời; không ghi đè vị trí người dùng đã lưu.
  useEffect(() => {
    const detectModal = () => {
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const overlays = Array.from(document.querySelectorAll<HTMLElement>(
        '[aria-modal="true"], [role="dialog"], .fixed.inset-0'
      ));
      const visible = overlays.some((element) => {
        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden' &&
          Number(style.opacity || 1) > 0 && rect.width >= viewportWidth * 0.7 &&
          rect.height >= viewportHeight * 0.6;
      });
      setModalVisible((current) => current === visible ? current : visible);
    };
    detectModal();
    const observer = new MutationObserver(detectModal);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'aria-hidden', 'aria-modal', 'role'] });
    window.addEventListener('resize', detectModal);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', detectModal);
    };
  }, []);

  const displayedBellPosition = useMemo(() => {
    const base = bellPosition ?? { left: Math.max(8, window.innerWidth - 64), top: 80 };
    if (!modalVisible) return bellPosition;
    return {
      left: Math.min(Math.max(8, base.left), Math.max(8, window.innerWidth - 56)),
      top: Math.min(Math.max(8, base.top + 76), Math.max(8, window.innerHeight - 56)),
    };
  }, [bellPosition, modalVisible]);
  const hasLoaded = useRef(false);
  const itemsRef = useRef<DeviceNotification[]>(items);
  const approvalCursor = useRef<string>(readJson<string>(storageKey + ':approval_cursor', ''));
  const announcementCursor = useRef<string>(readJson<string>(storageKey + ':announcement_cursor', ''));
  const seenIds = useRef<Set<string>>(new Set(items.map((item) => item.id)));
  const readAnnouncementIds = useRef<Set<string>>(new Set(readJson<string[]>(readKey, [])));
  const loading = useRef(false);

  const persist = useCallback((next: DeviceNotification[]) => {
    itemsRef.current = next;
    setItems(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next.slice(-100))); } catch { /* storage may be unavailable */ }
  }, []);

  const load = useCallback(async () => {
    if (!supabase || loading.current || document.visibilityState !== 'visible') return;
    loading.current = true;
    try {
      // Cursor đã có nghĩa là thiết bị từng đồng bộ; nếu có thông báo mới
      // trong lúc thành viên vắng mặt thì vẫn phải phát chuông ở lần tải lại này.
      const hadPreviousSync = Boolean(approvalCursor.current || announcementCursor.current);
      const pendingIdentityIds = readJson<string[]>(identityPendingKey, []);
      const [approvalResult, announcementResult, identityResult] = await Promise.all([
        approvalCursor.current
          ? supabase.from('device_notifications').select('id,device_id,request_id,target_id,status,notification_type,target_name,sender_name,note,created_at,read_at').eq('device_id', deviceIdentity.id).gte('created_at', approvalCursor.current).order('created_at', { ascending: true }).limit(50)
          : supabase.from('device_notifications').select('id,device_id,request_id,target_id,status,notification_type,target_name,sender_name,note,created_at,read_at').eq('device_id', deviceIdentity.id).order('created_at', { ascending: false }).limit(40),
        announcementCursor.current
          ? supabase.from('family_chat_messages').select('id,sender_name,message,message_type,created_at').eq('message_type', 'announcement').gte('created_at', announcementCursor.current).order('created_at', { ascending: true }).limit(50)
          : supabase.from('family_chat_messages').select('id,sender_name,message,message_type,created_at').eq('message_type', 'announcement').order('created_at', { ascending: false }).limit(20),
        pendingIdentityIds.length
          ? supabase.from('member_editor_identity_change_requests').select('id,requested_editor_name,reason,status,requested_at,reviewed_at,reviewed_by').in('id', pendingIdentityIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

      let next = [...itemsRef.current];
      let incoming: DeviceNotification[] = [];
      if (!approvalResult.error && approvalResult.data?.length) {
        const rows = approvalResult.data as DeviceNotification[];
        incoming.push(...rows);
        const latest = rows.reduce((max, row) => row.created_at > max ? row.created_at : max, approvalCursor.current);
        if (latest) {
          approvalCursor.current = latest;
          localStorage.setItem(storageKey + ':approval_cursor', latest);
        }
      }
      const completedIdentityIds: string[] = [];
      if (!identityResult.error && identityResult.data?.length) {
        for (const row of identityResult.data as Array<{id:string;requested_editor_name:string;reason:string;status:string;requested_at:string;reviewed_at:string|null;reviewed_by:string|null}>) {
          if (row.status !== 'PENDING') {
            incoming.push({
              id: 'editor-identity:' + row.id, device_id: deviceIdentity.id, request_id: row.id, target_id: '',
              status: row.status === 'APPROVED' ? 'APPROVED' : 'REJECTED', notification_type: 'EDITOR_IDENTITY',
              target_name: row.requested_editor_name || 'Danh tính mới', sender_name: row.reviewed_by || 'Admin',
              note: row.reason || '', created_at: row.reviewed_at || row.requested_at, read_at: null,
            });
            completedIdentityIds.push(row.id);
          }
        }
        if (completedIdentityIds.length) {
          const remaining = pendingIdentityIds.filter(id => !completedIdentityIds.includes(id));
          try { localStorage.setItem(identityPendingKey, JSON.stringify(remaining)); } catch {}
        }
      }
      if (!announcementResult.error && announcementResult.data?.length) {
        const rows = announcementResult.data as Array<{id:string;sender_name:string;message:string;created_at:string}>;
        incoming.push(...rows.map((row) => {
          const parts = String(row.message ?? '').split(/\n\s*\n/);
          return {
            id: 'announcement:' + row.id, device_id: deviceIdentity.id, request_id: row.id, target_id: '',
            status: 'APPROVED' as const, notification_type: 'ANNOUNCEMENT' as const,
            target_name: parts[0] || 'Thông báo chung', sender_name: row.sender_name || 'Admin',
            note: parts.slice(1).join('\n\n') || row.message, created_at: row.created_at,
            read_at: readAnnouncementIds.current.has(row.id) ? row.created_at : null, kind: 'announcement' as const,
          };
        }));
        const latest = rows.reduce((max, row) => row.created_at > max ? row.created_at : max, announcementCursor.current);
        if (latest) {
          announcementCursor.current = latest;
          localStorage.setItem(storageKey + ':announcement_cursor', latest);
        }
      }

      const fresh = incoming.filter((item) => !seenIds.current.has(item.id));
      // Lần đồng bộ đầu trên thiết bị thành viên cũng phải báo chuông cho
      // thông báo chưa đọc mới phát sinh khi họ đang đăng xuất/đóng ứng dụng.
      // Chỉ giới hạn 24 giờ để không phát lại tiếng cho lịch sử quá cũ.
      const recentUnreadFresh = fresh.filter((item) =>
        !item.read_at &&
        Number.isFinite(Date.parse(item.created_at)) &&
        Date.now() - Date.parse(item.created_at) <= 24 * 60 * 60 * 1000
      );
      const shouldPlayIncomingChime = hasLoaded.current || hadPreviousSync
        ? fresh.length > 0
        : recentUnreadFresh.length > 0;
      const chimeItems = hasLoaded.current || hadPreviousSync ? fresh : recentUnreadFresh;
      if (shouldPlayIncomingChime) {
        playNotificationChime();
        const announcements = chimeItems.filter((item) => item.kind === 'announcement').sort((a, b) => a.created_at.localeCompare(b.created_at));
        if (announcements.length && 'speechSynthesis' in window) {
          // Chỉ đọc người gửi và tiêu đề; tuyệt đối không đưa nội dung chi tiết vào giọng đọc.
          window.speechSynthesis.cancel();
          announcements.forEach((item) => {
            const sender = item.sender_name || 'Hoa';
            const adminName = /^admin\\s/i.test(sender) ? sender : `Admin ${sender}`;
            const utterance = new SpeechSynthesisUtterance(`Bạn có thông báo mới từ ${adminName}. ${item.target_name}.`);
            utterance.lang = 'vi-VN';
            utterance.rate = 0.95;
            window.speechSynthesis.speak(utterance);
          });
        }
      }
      for (const item of incoming) seenIds.current.add(item.id);
      const byId = new Map(next.map((item) => [item.id, item]));
      for (const item of incoming) {
        const previous = byId.get(item.id);
        // Giữ trạng thái đã xem cục bộ khi tải lại dữ liệu từ máy chủ.
        byId.set(item.id, previous?.read_at ? { ...item, read_at: previous.read_at } : item);
      }
      next = [...byId.values()].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 100);
      if (incoming.length || !hasLoaded.current) persist(next);
      hasLoaded.current = true;

      if (!approvalResult.error && !approvalCursor.current && approvalResult.data?.length) {
        const latest = (approvalResult.data as DeviceNotification[]).reduce((max, row) => row.created_at > max ? row.created_at : max, '');
        approvalCursor.current = latest;
        if (latest) localStorage.setItem(storageKey + ':approval_cursor', latest);
      }
      if (!announcementResult.error && !announcementCursor.current && announcementResult.data?.length) {
        const latest = (announcementResult.data as Array<{created_at:string}>).reduce((max, row) => row.created_at > max ? row.created_at : max, '');
        announcementCursor.current = latest;
        if (latest) localStorage.setItem(storageKey + ':announcement_cursor', latest);
      }
    } finally {
      loading.current = false;
    }
  }, [persist]);

  useEffect(() => {
    if (!supabase) return;
    const loadContact = async () => {
      const { data } = await supabase!.from('admin_contact_settings').select('id,facebook_url,zalo_phone').like('id', 'admin-contact:%');
      if (!data) return;
      const next: Record<string, { facebook_url: string; zalo_phone: string }> = {};
      for (const row of data) {
        const key = String(row.id).replace(/^admin-contact:/, '');
        next[key] = { facebook_url: String(row.facebook_url ?? ''), zalo_phone: String(row.zalo_phone ?? '') };
      }
      setAdminContacts(next);
    };
    void loadContact();
    void load();
    // Realtime là đường chính: nhận thông báo duyệt, thông báo chung và thay đổi
    // liên hệ Admin ngay khi ghi vào Supabase; polling bên dưới chỉ làm dự phòng.
    const channel = supabase!
      .channel('gia-pha-device-notifications')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'device_notifications', filter: `device_id=eq.${deviceIdentity.id}` }, (payload) => {
        // Phát chuông ngay trên sự kiện INSERT như luồng Admin; không phụ thuộc
        // lần tải dữ liệu tiếp theo. Đánh dấu ID trước để load() không kêu lặp.
        const row = payload.new as DeviceNotification;
        if (row?.id && !seenIds.current.has(row.id)) {
          seenIds.current.add(row.id);
          playNotificationChime();
        }
        void load();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'family_chat_messages', filter: 'message_type=eq.announcement' }, () => { void load(); })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'member_editor_identity_change_requests' }, () => { void load(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'admin_contact_settings' }, () => { void loadContact(); })
      .subscribe();
    // Đồng bộ dự phòng nhanh nếu Realtime/mạng di động chập chờn.
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 5000);
    const onFocus = () => { void load(); void loadContact(); };
    const onVisible = () => { if (document.visibilityState === 'visible') { void load(); void loadContact(); } };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
      void supabase!.removeChannel(channel);
    };
  }, [load]);

  const adminContactFor = (item: DeviceNotification) => {
    const reviewer = item.note?.match(/Admin xử lý:\s*([^\n.]+)/)?.[1]?.trim() ?? item.note?.match(/^Admin\s+(.+?)\s+(?:đã|gỡ|từ chối)/i)?.[1]?.trim();
    // Thông báo đổi danh tính được tổng hợp từ reviewed_by nên tên Admin nằm ở sender_name,
    // không nằm trong note. Dùng sender_name khi không trích được người xử lý từ note.
    const adminName = item.kind === 'announcement' ? item.sender_name : (reviewer || item.sender_name);
    const key = String(adminName ?? '').trim().replace(/^admin\s+/i, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    // Liên hệ luôn thuộc đúng Admin đã xử lý/gửi thông báo.
    // Không dùng hồ sơ mặc định hoặc thông tin của Admin khác làm phương án thay thế.
    const own = key ? adminContacts[key] : undefined;
    if (!own) return undefined;
    return {
      facebook_url: own.facebook_url?.trim() || '',
      zalo_phone: own.zalo_phone?.trim() || '',
    };
  };
  const unreadItems = useMemo(() => items.filter((item) => !item.read_at), [items]);
  const unreadCount = unreadItems.length;

  useEffect(() => {
    if (unreadCount === 0) setOpen(false);
  }, [unreadCount]);

  // Trạng thái đã xem chỉ lưu trên thiết bị này; không gửi biên nhận lên máy chủ.
  const markRead = useCallback((item: DeviceNotification) => {
    const readAt = new Date().toISOString();
    if (item.kind === 'announcement') {
      readAnnouncementIds.current.add(item.request_id);
      try { localStorage.setItem(readKey, JSON.stringify([...readAnnouncementIds.current].slice(-500))); } catch { /* ignore */ }
    }
    persist(itemsRef.current.map((row) => row.id === item.id ? { ...row, read_at: readAt } : row));
  }, [persist]);

  const markAllRead = useCallback(() => {
    const readAt = new Date().toISOString();
    for (const item of itemsRef.current) {
      if (item.kind === 'announcement') readAnnouncementIds.current.add(item.request_id);
    }
    try { localStorage.setItem(readKey, JSON.stringify([...readAnnouncementIds.current].slice(-500))); } catch { /* ignore */ }
    persist(itemsRef.current.map((item) => item.read_at ? item : { ...item, read_at: readAt }));
  }, [persist]);

  const openMemberFromNotice = async (item: DeviceNotification) => {
    const member = item.target_id ? members.find((candidate) => candidate.id === item.target_id) : undefined;
    if (!member) return;
    await markRead(item);
    setOpen(false);
    onOpenMember(member);
  };

  const titleFor = (item: DeviceNotification) => {
    if (item.kind === 'announcement') return item.target_name || 'Thông báo chung từ Admin';
    if (item.notification_type === 'EDITOR_IDENTITY') return item.status === 'APPROVED' ? 'Yêu cầu đổi người sửa đã được Admin duyệt' : 'Yêu cầu đổi người sửa đã bị Admin từ chối';
    if (item.notification_type === 'PHOTO_DELETE') return item.status === 'APPROVED' ? 'Đề xuất xóa ảnh đã được duyệt' : 'Admin đã quyết định giữ ảnh';
    if (item.notification_type === 'STORY_PROPOSAL') return item.note?.split('. Admin xử lý:')[0]?.trim() || (item.status === 'APPROVED' ? 'Đề xuất ký ức đã được Admin duyệt' : 'Đề xuất ký ức bị Admin từ chối');
    if (item.notification_type === 'CONFIRMATION') return item.status === 'APPROVED' ? 'Xác nhận cả họ đã được duyệt' : 'Admin đã gỡ xác nhận cả họ';
    return item.status === 'APPROVED' ? 'Đề xuất của bạn đã được Admin chấp nhận' : 'Đề xuất của bạn chưa được Admin chấp nhận';
  };
  const decisionTextFor = (item: DeviceNotification) => {
    if (item.kind === 'announcement') return item.note;
    if (item.notification_type === 'EDITOR_IDENTITY') return item.status === 'APPROVED' ? `Admin đã duyệt yêu cầu chuyển sang danh tính “${item.target_name}”. Danh tính mới đã được áp dụng.` : `Admin đã từ chối yêu cầu chuyển sang danh tính “${item.target_name}”. Danh tính hiện tại được giữ nguyên.`;
    if (item.notification_type === 'PHOTO_DELETE' && item.status === 'REJECTED') {
      const reviewer = item.note?.match(/Admin xử lý:\s*([^\n.]+)/)?.[1]?.trim();
      return `Admin quyết định giữ lại ảnh, không duyệt xóa. Cần thêm thời gian để xác minh thông tin trước khi xét duyệt.${reviewer ? ` Admin xử lý: ${reviewer}.` : ''} Vui lòng liên hệ Admin.`;
    }
    if (item.notification_type === 'PHOTO_DELETE' && item.status === 'APPROVED') {
      const reviewer = item.note?.match(/Admin xử lý:\s*([^\n.]+)/)?.[1]?.trim();
      return `Admin đã chấp nhận yêu cầu xóa ảnh.${reviewer ? ` Admin xử lý: ${reviewer}.` : ''}`;
    }
    if (item.notification_type === 'STORY_PROPOSAL') {
      const adminNote = item.note?.match(/Admin xử lý: ([^.]+)/)?.[1];
      const reviewNote = item.note?.match(/Ghi chú: ([\s\S]*)$/)?.[1]?.trim();
      const action = item.note?.includes('Đề xuất thêm ký ức') ? 'add' : item.note?.includes('Đề xuất chỉnh sửa ký ức') ? 'update' : item.note?.includes('Đề xuất xóa ký ức') ? 'delete' : '';
      const result = item.status === 'APPROVED' ? action === 'delete' ? 'Bài ký ức đã được xóa khỏi hồ sơ.' : action === 'add' ? 'Bài ký ức mới đã được thêm vào hồ sơ.' : 'Bài ký ức đã được cập nhật theo đề xuất.' : 'Admin không chấp nhận đề xuất này; nội dung ký ức hiện tại được giữ nguyên. Vui lòng liên hệ Admin nếu cần trao đổi hoặc biết thêm lý do.';
      return [result, adminNote ? `Admin xử lý: ${adminNote}.` : '', reviewNote ? `Lý do / ghi chú: ${reviewNote}` : ''].filter(Boolean).join(' ');
    }
    if (item.notification_type === 'CONFIRMATION' && item.status === 'APPROVED') return 'Admin đã xem xét và duyệt xác nhận cả họ.';
    if (item.notification_type === 'CONFIRMATION' && item.status === 'REJECTED') return 'Admin đã gỡ trạng thái xác nhận cả họ. Vui lòng liên hệ Admin nếu cần biết thêm thông tin.';
    return item.status === 'APPROVED' ? 'Admin đã xem xét và chấp nhận đề xuất của bạn.' : 'Admin chưa chấp nhận đề xuất này. Vui lòng liên hệ Admin để biết thêm thông tin.';
  };

  if (!supabase) return null;
  return <>
    {open && <section className="fixed right-4 top-20 z-[9999] flex max-h-[min(70vh,34rem)] w-[min(23rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl">
      <header className="flex items-center justify-between border-b border-stone-100 bg-amber-50 px-4 py-3">
        <div><h2 className="text-sm font-extrabold text-stone-900">Thông báo của thiết bị này</h2><p className="text-[11px] text-stone-600">{unreadCount ? unreadCount + ' thông báo chưa đọc' : 'Đã xem hết thông báo'}</p></div>
        <div className="flex items-center gap-1">
          {unreadCount > 0 && <button type="button" onClick={() => void markAllRead()} className="rounded-lg px-2 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100">Đã xem tất cả</button>}
          <button type="button" aria-label="Đóng" onClick={() => setOpen(false)} className="rounded-lg p-2 text-stone-600 hover:bg-amber-100"><X size={18}/></button>
        </div>
      </header>
      <div className="overflow-y-auto">
        {!unreadCount ? <p className="p-5 text-center text-sm text-stone-500">Không còn thông báo chưa xem.</p> : unreadItems.map((item) =>
          <article key={item.id} className={item.kind === 'announcement' ? 'border-b border-amber-200 bg-amber-50 p-3' : 'border-b border-stone-100 bg-white p-3'}>
            <div className="flex items-start gap-2">
              {item.kind === 'announcement' ? <Megaphone className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"/> : item.status === 'APPROVED' ? <Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700"/> : <X className="mt-0.5 h-5 w-5 shrink-0 text-rose-700"/>}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-stone-900">
                  {item.kind === 'announcement' ? <span className="block w-fit rounded bg-amber-300 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-950">THÔNG BÁO CHUNG</span> : <Heart className="mr-1 inline h-4 w-4 fill-rose-400 text-rose-500 align-[-3px]"/>}
                  {item.kind === 'announcement' ? <span className="mt-1 block">{titleFor(item)}</span> : titleFor(item)}
                </p>
                {item.kind !== 'announcement' && item.notification_type !== 'EDITOR_IDENTITY' && <p className="mt-1 text-xs text-stone-700">Hồ sơ: <button type="button" onClick={() => void openMemberFromNotice(item)} className="font-bold text-red-900 underline">{item.target_name || 'Thành viên'}</button></p>}
                <p className="mt-1 text-xs text-stone-600">{item.kind === 'announcement' ? 'Người gửi: Admin (' + (item.sender_name || 'Admin') + ')' : 'Người sửa: ' + (item.sender_name || 'Admin')}</p>
                {item.kind === 'announcement'
                  ? <div className="mt-2 rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm leading-relaxed text-stone-800 whitespace-pre-wrap">{decisionTextFor(item)}</div>
                  : <>
                    {item.notification_type !== 'PHOTO_DELETE' && item.notification_type !== 'EDITOR_IDENTITY' && <p className="mt-1 text-xs leading-relaxed text-stone-600">Ghi chú của bạn: {item.note?.trim() || 'Không có ghi chú.'}</p>}
                    <div className={`mt-2 rounded-xl border px-3 py-2 text-xs leading-relaxed ${item.status === 'APPROVED' ? 'border-emerald-100 bg-emerald-50 text-emerald-800' : 'border-rose-100 bg-rose-50 text-rose-800'}`}>{decisionTextFor(item)}</div>
                    <div className="mt-2 rounded-xl border border-stone-200 bg-white p-2.5">
                      <p className="mb-2 text-[11px] font-bold text-stone-700">Liên hệ Admin{item.notification_type === 'PHOTO_DELETE' ? (item.note?.match(/Admin xử lý:\s*([^\n.]+)/)?.[1]?.trim() ? ` (${item.note.match(/Admin xử lý:\s*([^\n.]+)/)?.[1]?.trim()})` : '') : ''}</p>
                      <div className="flex flex-wrap gap-2">
                        {safeAdminContactLink(adminContactFor(item)?.facebook_url, ['facebook.com','www.facebook.com','m.me','messenger.com','fb.com','fb.me'])
                          ? <a href={safeAdminContactLink(adminContactFor(item)?.facebook_url, ['facebook.com','www.facebook.com','m.me','messenger.com','fb.com','fb.me'])} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-[11px] font-bold text-blue-800"><Facebook size={14}/> Mở Facebook / Messenger</a>
                          : <p className="w-full text-[11px] text-stone-500">Admin này chưa cập nhật Facebook / Messenger.</p>}
                        {/^[+]?[0-9]{9,15}$/.test((adminContactFor(item)?.zalo_phone ?? '').replace(/[\s().-]/g, ''))
                          ? <a href={`https://zalo.me/${(adminContactFor(item)?.zalo_phone ?? '').replace(/[^0-9]/g, '')}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] font-bold text-sky-800">Zalo · {adminContactFor(item)?.zalo_phone}</a>
                          : <p className="w-full text-[11px] text-stone-500">Admin này chưa cập nhật số điện thoại Zalo.</p>}
                      </div>
                    </div>
                  </>}
                <p className="mt-1 text-[10px] text-stone-400">{new Date(item.created_at).toLocaleString('vi-VN')}</p>
                <button type="button" onClick={() => void markRead(item)} className="mt-2 text-[11px] font-semibold text-stone-600 underline">Đánh dấu đã xem</button>
              </div>
              <button type="button" title="Đánh dấu đã xem" onClick={() => void markRead(item)} className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100"><CheckCheck size={16}/></button>
            </div>
          </article>
        )}
      </div>
    </section>}
    {unreadCount > 0 && <button
      type="button"
      aria-label="Kéo để di chuyển chuông thông báo, chạm để mở"
      onPointerDown={(event) => {
        event.preventDefault();
        const rect = event.currentTarget.getBoundingClientRect();
        dragRef.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          left: rect.left,
          top: rect.top,
          moved: false,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        event.preventDefault();
        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;
        if (!drag.moved && Math.hypot(dx, dy) < 3) return;
        drag.moved = true;
        suppressClickRef.current = true;
        // Tính theo tọa độ thực đang hiển thị, cho phép kéo hết toàn màn hình.
        const left = Math.max(0, Math.min(window.innerWidth - 48, drag.left + dx));
        const visibleTop = Math.max(0, Math.min(window.innerHeight - 48, drag.top + dy));
        const top = visibleTop - (modalVisible ? 76 : 0);
        setBellPosition({ left, top });
      }}
      onPointerUp={(event) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        if (drag.moved) {
          const dx = event.clientX - drag.startX;
          const dy = event.clientY - drag.startY;
          const left = Math.max(0, Math.min(window.innerWidth - 48, drag.left + dx));
          const visibleTop = Math.max(0, Math.min(window.innerHeight - 48, drag.top + dy));
          const next = { left, top: visibleTop - (modalVisible ? 76 : 0) };
          setBellPosition(next);
          try { localStorage.setItem(bellPositionKey, JSON.stringify(next)); } catch { /* ignore */ }
        }
        dragRef.current = null;
      }}
      onPointerCancel={() => { dragRef.current = null; }}
      onLostPointerCapture={() => { dragRef.current = null; }}
      onClick={() => {
        if (suppressClickRef.current) { suppressClickRef.current = false; return; }
        setOpen((value) => !value);
      }}
      style={displayedBellPosition ? { left: displayedBellPosition.left, top: displayedBellPosition.top, right: 'auto' } : undefined}
      className="fixed right-4 top-20 z-[85] flex h-12 w-12 touch-none select-none items-center justify-center rounded-full bg-red-900 text-white shadow-xl ring-2 ring-white transition-colors hover:bg-red-800 cursor-grab active:cursor-grabbing"
    >
      <Bell size={21}/><span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-extrabold text-red-950">{unreadCount > 9 ? '9+' : unreadCount}</span>
    </button>}
  </>;
}
