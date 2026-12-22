import React, { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { saveEditorName } from '../utils/changeLog';

type Identity = { id: string; editor_name: string };
type ChangeRequest = { id: string; status: string; requested_editor_id: string | null };

interface Props {
  currentEditorId: string;
  editorName: string;
  showToast?: (message: string, tone?: 'success' | 'error' | 'info') => void;
  watchOnly?: boolean;
  watchResults?: boolean;
}

export function MemberEditorIdentityRequest({ currentEditorId, editorName, showToast, watchOnly = false, watchResults = true }: Props) {
  const [identities, setIdentities] = useState<Identity[]>([]);
  const [targetId, setTargetId] = useState('');
  const [reason, setReason] = useState('');
  const [customName, setCustomName] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [open, setOpen] = useState(false);
  const authUserId = useRef('');
  const lastStatus = useRef<{ id: string; status: string } | null>(null);
  const switching = useRef(false);

  const load = useCallback(async (notify = true) => {
    // Watch-only instance must also recover an approved request when this browser
    // has no current identity ID yet (the first-login modal case).
    if (!supabase || (!currentEditorId && !watchOnly)) return;
    const userId = authUserId.current;
    if (!userId) return;
    let pendingRequestIds: string[] = [];
    if (watchOnly) {
      try {
        const raw = localStorage.getItem('gia_pha_member_identity_pending_requests_v1');
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) pendingRequestIds = parsed.filter((id): id is string => typeof id === 'string');
      } catch { /* ignore unavailable browser storage */ }
    }
    const requestQuery = supabase.from('member_editor_identity_change_requests')
      .select('id,status,requested_editor_id')
      .eq('auth_user_id', userId);
    const [{ data: identityRows }, { data: requestRows }] = await Promise.all([
      supabase.from('member_editor_identities').select('id,editor_name').eq('auth_user_id', userId),
      // Ưu tiên ID yêu cầu đã lưu trên trình duyệt cho cả hai cách chọn tên.
      // Không phụ thuộc current_editor_id vì sau khi chuyển danh tính, ID hiện tại
      // trên thiết bị có thể đã đổi trong khi yêu cầu vẫn gắn với danh tính cũ.
      watchOnly && pendingRequestIds.length
        ? requestQuery.in('id', pendingRequestIds).order('requested_at', { ascending: false }).limit(1)
        : currentEditorId
          ? requestQuery.eq('current_editor_id', currentEditorId).order('requested_at', { ascending: false }).limit(1)
          : Promise.resolve({ data: [] as ChangeRequest[] }),
    ]);
    // Danh sách "Danh tính đã có" chỉ gồm các ID từng được lưu trên chính trình duyệt này.
    // Không lấy toàn bộ danh tính trên tài khoản Supabase để tránh hiện tên chưa từng lưu ở máy.
    let savedIds: string[] = [];
    try {
      const raw = localStorage.getItem('gia_pha_saved_editor_identities_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) savedIds = parsed.filter((id): id is string => typeof id === 'string');
      const currentSavedId = localStorage.getItem('gia_pha_editor_identity_id_v1');
      if (currentSavedId && !savedIds.includes(currentSavedId)) savedIds.push(currentSavedId);
      if (savedIds.length) localStorage.setItem('gia_pha_saved_editor_identities_v1', JSON.stringify(savedIds));
    } catch { /* trình duyệt không cho dùng localStorage */ }
    const savedSet = new Set(savedIds);
    setIdentities((identityRows ?? []).filter((x: Identity) =>
      savedSet.has(x.id) &&
      x.id !== currentEditorId &&
      x.editor_name.trim().split(/\s+/).length >= 2 &&
      !/^(thành viên chưa khai báo tên|chưa nhập tên người sửa)$/i.test(x.editor_name.trim())
    ) as Identity[]);

    const latest = (requestRows?.[0] ?? null) as ChangeRequest | null;
    if (!latest) {
      setPending(false);
      lastStatus.current = null;
      return;
    }

    const previous = lastStatus.current;
    if (notify && previous?.id === latest.id && previous.status === 'PENDING' && latest.status !== 'PENDING') {
      const text = latest.status === 'APPROVED'
        ? 'Admin đã duyệt yêu cầu đổi người sửa.'
        : 'Admin đã từ chối yêu cầu đổi người sửa.';
      setMessage(text);
      showToast?.(text, latest.status === 'APPROVED' ? 'success' : 'error');
    }
    lastStatus.current = { id: latest.id, status: latest.status };
    setPending(latest.status === 'PENDING');

    if (latest.status === 'PENDING') {
      setMessage('Yêu cầu đổi người sửa đang chờ Admin duyệt.');
      return;
    }
    if (latest.status === 'REJECTED') {
      setMessage('Admin đã từ chối yêu cầu đổi người sửa. Bạn có thể gửi yêu cầu mới nếu cần.');
      return;
    }
    if (latest.status === 'APPROVED' && latest.requested_editor_id && !switching.current) {
      let handled = false;
      try {
        handled = localStorage.getItem('gia_pha_editor_switch_handled_v1') === latest.id;
      } catch {}
      if (!handled) {
        // Khóa ngay trước truy vấn bất đồng bộ: polling, focus và realtime có thể
        // gọi load đồng thời; nếu khóa sau await, mỗi lượt đều lên lịch reload.
        switching.current = true;
        const { data: targetIdentity, error: targetError } = await supabase
          .from('member_editor_identities')
          .select('editor_name')
          .eq('id', latest.requested_editor_id)
          .eq('auth_user_id', userId)
          .single();
        if (targetError || !targetIdentity?.editor_name) {
          switching.current = false;
          return;
        }

        let currentIdentityId = '';
        try {
          currentIdentityId = localStorage.getItem('gia_pha_editor_identity_id_v1') || '';
          localStorage.setItem('gia_pha_editor_identity_id_v1', latest.requested_editor_id);
          const savedRaw = localStorage.getItem('gia_pha_saved_editor_identities_v1');
          const saved = savedRaw ? JSON.parse(savedRaw) : [];
          const savedIds = Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : [];
          if (!savedIds.includes(latest.requested_editor_id)) savedIds.push(latest.requested_editor_id);
          localStorage.setItem('gia_pha_saved_editor_identities_v1', JSON.stringify(savedIds));
          // Đánh dấu đã xử lý trước mọi cập nhật UI/reload để lần poll sau không lặp.
          localStorage.setItem('gia_pha_editor_switch_handled_v1', latest.id);
        } catch {
          switching.current = false;
          return;
        }

        saveEditorName(targetIdentity.editor_name);
        // Nếu trình duyệt đã mang đúng danh tính đích thì không reload lần nữa.
        if (currentIdentityId === latest.requested_editor_id && editorName.trim() === targetIdentity.editor_name.trim()) {
          setMessage('Danh tính mới đã được áp dụng.');
          return;
        }
        setMessage('Admin đã duyệt. Đang chuyển sang danh tính mới…');
        showToast?.('Admin đã duyệt. Đang chuyển sang danh tính mới…', 'success');
        window.setTimeout(() => window.location.reload(), 1200);
      }
    }
  }, [currentEditorId, showToast]);

  useEffect(() => {
    if (!supabase || (!currentEditorId && !watchOnly)) return;
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    const start = async () => {
      const { data: auth } = await supabase!.auth.getUser();
      if (!active || !auth.user) return;
      authUserId.current = auth.user.id;
      await load(false);
      if (!active || !watchResults) return;
      channel = supabase!
        .channel(`editor-identity-result-${auth.user.id}`)
        .on('postgres_changes', {
          event: 'UPDATE',
          schema: 'public',
          table: 'member_editor_identity_change_requests',
          filter: `auth_user_id=eq.${auth.user.id}`,
        }, () => { void load(true); })
        .subscribe();
    };
    void start();
    const timer = watchResults ? window.setInterval(() => {
      if (document.visibilityState === 'visible') void load(true);
    }, 4000) : null;
    const onVisible = () => { if (document.visibilityState === 'visible') void load(true); };
    if (watchResults) {
      document.addEventListener('visibilitychange', onVisible);
      window.addEventListener('focus', onVisible);
    }
    return () => {
      active = false;
      if (timer) window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      if (channel) void supabase!.removeChannel(channel);
    };
  }, [currentEditorId, load, watchResults]);

  const send = async () => {
    if (!supabase || !authUserId.current || pending) return;
    const typedName = customName.trim().replace(/\s+/g, ' ');
    if (!targetId && (!typedName || typedName.split(/\s+/).length < 2)) {
      setMessage('Vui lòng chọn danh tính có sẵn hoặc nhập đầy đủ họ tên (ít nhất 2 từ).');
      return;
    }
    setPending(true);
    setMessage('');
    let requestedId = targetId;
    let requestedName = identities.find(x => x.id === targetId)?.editor_name ?? '';
    if (!requestedId && typedName) {
      if (typedName.length > 80) {
        setPending(false);
        setMessage('Họ tên không được vượt quá 80 ký tự.');
        return;
      }
      const normalized = typedName.toLocaleLowerCase('vi');
      const { data: existing, error: lookupError } = await supabase
        .from('member_editor_identities')
        .select('id,editor_name')
        .eq('auth_user_id', authUserId.current)
        .eq('normalized_editor_name', normalized)
        .maybeSingle();
      if (lookupError) {
        setPending(false);
        setMessage('Không kiểm tra được danh tính. Vui lòng thử lại.');
        return;
      }
      if (existing) {
        requestedId = existing.id;
        requestedName = existing.editor_name;
      } else {
        const { data: created, error: createError } = await supabase
          .from('member_editor_identities')
          .insert({ auth_user_id: authUserId.current, editor_name: typedName })
          .select('id,editor_name')
          .single();
        if (createError || !created) {
          setPending(false);
          setMessage('Không tạo được danh tính mới. Vui lòng kiểm tra họ tên và thử lại.');
          return;
        }
        requestedId = created.id;
        requestedName = created.editor_name;
      }
    }
    if (!requestedId) {
      setPending(false);
      setMessage('Vui lòng chọn danh tính đã lưu hoặc nhập họ tên mới.');
      return;
    }
    const { data: createdRequest, error } = await supabase.from('member_editor_identity_change_requests').insert({
      auth_user_id: authUserId.current,
      current_editor_id: currentEditorId,
      requested_editor_id: requestedId,
      requested_editor_name: requestedName,
      reason: reason.trim(),
      status: 'PENDING',
    }).select('id').single();
    if (error) {
      setPending(false);
      setMessage('Không gửi được yêu cầu. Vui lòng thử lại.');
      showToast?.('Không gửi được yêu cầu đổi người sửa.', 'error');
      return;
    }
    if (createdRequest?.id) {
      try {
        const key = 'gia_pha_member_identity_pending_requests_v1';
        const raw = localStorage.getItem(key);
        const ids = raw ? JSON.parse(raw) : [];
        const saved = Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
        if (!saved.includes(createdRequest.id)) saved.push(createdRequest.id);
        localStorage.setItem(key, JSON.stringify(saved.slice(-50)));
      } catch {}
    }
    setMessage('Đã gửi yêu cầu. Danh tính chỉ đổi sau khi Admin duyệt.');
    showToast?.('Đã gửi yêu cầu đổi người sửa đến Admin.', 'success');
    lastStatus.current = { id: 'new-request', status: 'PENDING' };
    setReason('');
    setCustomName('');
    await load(false);
  };

  if (!currentEditorId || watchOnly) return null;
  return (
    <div className="relative flex flex-col items-end">
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        className="min-h-[36px] rounded-lg border border-amber-400 bg-white px-3 py-2 text-[11px] font-extrabold text-red-900 shadow-sm hover:bg-amber-100"
      >
        {pending ? 'Đang chờ Admin duyệt' : 'Xin Admin đổi người sửa'}
      </button>
      {open && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/40 p-3 sm:p-4" onClick={() => setOpen(false)}>
          <section role="dialog" aria-modal="true" aria-label="Xin Admin đổi người sửa" onClick={event => event.stopPropagation()} className="relative my-auto max-h-[min(84dvh,42rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-2xl sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-amber-950">Xin Admin đổi người sửa</h3>
                <p className="mt-1 break-words text-xs font-semibold text-stone-700">Tên người sửa hiện tại: {editorName}</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="min-h-9 shrink-0 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-stone-700">Đóng</button>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-stone-700">Bạn có thể chọn tên đã lưu trên trình duyệt này hoặc nhập họ tên mới bên dưới. Chỉ cần dùng một trong hai cách; Admin sẽ duyệt trước khi chuyển danh tính.</p>
            <label className="mt-3 block text-xs font-bold text-stone-800">Danh tính đã có</label>
            <select value={targetId} onChange={e => { setTargetId(e.target.value); if (e.target.value) setCustomName(''); }} disabled={pending} className="mt-1 w-full min-w-0 rounded-lg border border-stone-300 bg-white p-3 text-sm">
              <option value="">{identities.length ? '— Chọn tên đã lưu trên trình duyệt này —' : '— Chưa có danh tính nào được lưu trên trình duyệt này —'}</option>
              {identities.map(x => <option key={x.id} value={x.id}>{x.editor_name}</option>)}
            </select>
            <div className="my-3 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-stone-500"><span className="h-px flex-1 bg-amber-200" />Hoặc tự nhập tên khác<span className="h-px flex-1 bg-amber-200" /></div>
            <label className="block text-xs font-bold text-stone-800">Họ và tên người sửa mới</label>
            <input value={customName} onChange={e => { setCustomName(e.target.value); if (e.target.value) setTargetId(''); }} disabled={pending} maxLength={80} placeholder="Nhập đầy đủ họ tên (ít nhất 2 từ)" className="mt-1 w-full min-w-0 rounded-lg border border-stone-300 bg-white p-3 text-sm" />
            <p className="mt-1 text-[10px] text-stone-500">Tên mới sẽ được tạo thành danh tính riêng và chỉ có hiệu lực khi Admin duyệt.</p>
            <label className="mt-3 block text-xs font-bold text-stone-800">Lý do (không bắt buộc)</label>
            <input value={reason} onChange={e => setReason(e.target.value)} disabled={pending} placeholder="Nhập lý do nếu cần" className="mt-1 w-full min-w-0 rounded-lg border border-stone-300 bg-white p-3 text-sm" />
            <button type="button" onClick={() => void send()} disabled={pending || (!targetId && !customName.trim())} className="mt-4 min-h-11 w-full rounded-lg bg-red-900 px-3 py-2.5 text-sm font-extrabold text-white disabled:opacity-50">{pending ? 'Đang gửi…' : 'Gửi yêu cầu cho Admin'}</button>
            {message && <p className="mt-3 break-words rounded-lg bg-white/80 p-2 text-xs font-semibold text-stone-700">{message}</p>}
          </section>
        </div>
      )}
    </div>
  );
}
