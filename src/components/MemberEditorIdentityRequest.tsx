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
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [open, setOpen] = useState(false);
  const authUserId = useRef('');
  const lastStatus = useRef<{ id: string; status: string } | null>(null);
  const switching = useRef(false);

  const load = useCallback(async (notify = true) => {
    if (!supabase || !currentEditorId) return;
    const userId = authUserId.current;
    if (!userId) return;
    const [{ data: identityRows }, { data: requestRows }] = await Promise.all([
      supabase.from('member_editor_identities').select('id,editor_name').eq('auth_user_id', userId),
      supabase.from('member_editor_identity_change_requests').select('id,status,requested_editor_id').eq('auth_user_id', userId).order('requested_at', { ascending: false }).limit(1),
    ]);
    setIdentities((identityRows ?? []).filter((x: Identity) =>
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
        const { data: targetIdentity } = await supabase
          .from('member_editor_identities')
          .select('editor_name')
          .eq('id', latest.requested_editor_id)
          .eq('auth_user_id', userId)
          .single();
        if (targetIdentity?.editor_name) {
          switching.current = true;
          try {
            localStorage.setItem('gia_pha_editor_identity_id_v1', latest.requested_editor_id);
            localStorage.setItem('gia_pha_editor_switch_handled_v1', latest.id);
          } catch {}
          saveEditorName(targetIdentity.editor_name);
          setMessage('Admin đã duyệt. Đang chuyển sang danh tính mới…');
          showToast?.('Admin đã duyệt. Đang chuyển sang danh tính mới…', 'success');
          window.setTimeout(() => window.location.reload(), 1200);
        }
      }
    }
  }, [currentEditorId, showToast]);

  useEffect(() => {
    if (!supabase || !currentEditorId) return;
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
    if (!supabase || !targetId || !authUserId.current || pending) return;
    setPending(true);
    setMessage('');
    const { error } = await supabase.from('member_editor_identity_change_requests').insert({
      auth_user_id: authUserId.current,
      current_editor_id: currentEditorId,
      requested_editor_id: targetId,
      requested_editor_name: identities.find(x => x.id === targetId)?.editor_name ?? '',
      reason: reason.trim(),
      status: 'PENDING',
    });
    if (error) {
      setPending(false);
      setMessage('Không gửi được yêu cầu. Vui lòng thử lại.');
      showToast?.('Không gửi được yêu cầu đổi người sửa.', 'error');
      return;
    }
    setMessage('Đã gửi yêu cầu. Danh tính chỉ đổi sau khi Admin duyệt.');
    showToast?.('Đã gửi yêu cầu đổi người sửa đến Admin.', 'success');
    lastStatus.current = { id: 'new-request', status: 'PENDING' };
    setReason('');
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
        <section className="absolute right-0 top-full z-[100] mt-2 w-[min(21rem,calc(100vw-2.5rem))] rounded-xl border border-amber-300 bg-amber-50 p-3 shadow-2xl">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-extrabold text-amber-950">Tên người sửa hiện tại: {editorName}</p>
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-2 py-1 text-xs font-bold text-stone-600">Đóng</button>
          </div>
          <p className="mt-1 text-[11px] text-stone-700">Chọn danh tính muốn chuyển sang. Admin sẽ xét duyệt trước khi thay đổi.</p>
          <select value={targetId} onChange={e => setTargetId(e.target.value)} disabled={pending || identities.length === 0} className="mt-2 w-full rounded-lg border border-stone-300 bg-white p-2 text-sm">
            <option value="">Chọn Tên người sửa muốn chuyển sang</option>
            {identities.map(x => <option key={x.id} value={x.id}>{x.editor_name}</option>)}
          </select>
          <input value={reason} onChange={e => setReason(e.target.value)} disabled={pending} placeholder="Lý do (không bắt buộc)" className="mt-2 w-full rounded-lg border border-stone-300 bg-white p-2 text-sm" />
          <button type="button" onClick={() => void send()} disabled={pending || !targetId} className="mt-2 w-full rounded-lg bg-red-900 px-3 py-2 text-xs font-extrabold text-white disabled:opacity-50">Gửi yêu cầu cho Admin</button>
          {message && <p className="mt-2 text-xs font-semibold text-stone-700">{message}</p>}
        </section>
      )}
    </div>
  );
}
