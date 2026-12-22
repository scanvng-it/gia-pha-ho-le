import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { saveEditorName } from '../utils/changeLog';

type Identity = { id: string; editor_name: string };
export function MemberEditorIdentityRequest({ currentEditorId, editorName }: { currentEditorId: string; editorName: string }) {
  const [identities, setIdentities] = useState<Identity[]>([]);
  const [targetId, setTargetId] = useState('');
  const [reason, setReason] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!supabase || !currentEditorId) return;
    let active = true;
    const load = async () => {
      const { data: auth } = await supabase!.auth.getUser();
      if (!auth.user) return;
      const [{ data }, { data: requests }] = await Promise.all([
        supabase!.from('member_editor_identities').select('id,editor_name').eq('auth_user_id', auth.user.id),
        supabase!.from('member_editor_identity_change_requests').select('id,status,requested_editor_id').eq('auth_user_id', auth.user.id).order('requested_at', { ascending: false }).limit(1),
      ]);
      if (!active) return;
      setIdentities((data ?? []).filter((x: Identity) => x.id !== currentEditorId && x.editor_name.trim().split(/\s+/).length >= 2 && !/^(thành viên chưa khai báo tên|chưa nhập tên người sửa)$/i.test(x.editor_name.trim())) as Identity[]);
      const latest = requests?.[0];
      if (latest?.status === 'PENDING') { setPending(true); setMessage('Yêu cầu đổi người sửa đang chờ Admin duyệt.'); }
      if (latest?.status === 'APPROVED' && latest.requested_editor_id) {
        let handled = false;
        try { handled = localStorage.getItem('gia_pha_editor_switch_handled_v1') === latest.id; } catch {}
        if (!handled) {
          const { data: targetIdentity } = await supabase!.from('member_editor_identities').select('editor_name').eq('id', latest.requested_editor_id).eq('auth_user_id', auth.user.id).single();
          if (targetIdentity?.editor_name) {
            try { localStorage.setItem('gia_pha_editor_identity_id_v1', latest.requested_editor_id); localStorage.setItem('gia_pha_editor_switch_handled_v1', latest.id); } catch {}
            saveEditorName(targetIdentity.editor_name);
            setMessage('Admin đã duyệt. Đang chuyển sang danh tính mới…');
            window.location.reload();
          }
        }
      }
      if (latest?.status === 'REJECTED') setMessage('Admin đã từ chối yêu cầu đổi người sửa.');
    };
    void load();
    const timer = window.setInterval(load, 12000);
    return () => { active = false; window.clearInterval(timer); };
  }, [currentEditorId]);
  const send = async () => {
    if (!supabase || !targetId) return;
    setPending(true); setMessage('');
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) { setPending(false); setMessage('Phiên đăng nhập đã hết hạn.'); return; }
    const { error } = await supabase.from('member_editor_identity_change_requests').insert({
      auth_user_id: auth.user.id, current_editor_id: currentEditorId,
      requested_editor_id: targetId, requested_editor_name: identities.find(x => x.id === targetId)?.editor_name ?? '',
      reason: reason.trim(), status: 'PENDING',
    });
    if (error) { setPending(false); setMessage('Không gửi được yêu cầu. Vui lòng thử lại.'); return; }
    setMessage('Đã gửi yêu cầu. Bạn cần chờ Admin duyệt mới đổi được người sửa.');
  };
  if (!currentEditorId) return null;
  return <div className="fixed bottom-24 right-3 z-[145] w-[min(21rem,calc(100vw-1.5rem))]">
    <button type="button" onClick={() => setOpen(value => !value)} className="ml-auto flex rounded-full border border-amber-300 bg-red-950 px-4 py-3 text-xs font-extrabold text-amber-50 shadow-xl">
      {pending ? 'Đang chờ Admin duyệt' : 'Xin Admin đổi người sửa'}
    </button>
    {open && <section className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-3 shadow-2xl">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-extrabold text-amber-950">Tên người sửa hiện tại: {editorName}</p>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-2 py-1 text-xs font-bold text-stone-600">Đóng</button>
      </div>
      <p className="mt-1 text-[11px] text-stone-700">Muốn đổi sang danh tính khác, hãy gửi yêu cầu để Admin xét duyệt.</p>
      <select value={targetId} onChange={e => setTargetId(e.target.value)} disabled={pending || identities.length===0} className="mt-2 w-full rounded-lg border border-stone-300 bg-white p-2 text-sm">
        <option value="">Chọn Tên người sửa muốn chuyển sang</option>
        {identities.map(x => <option key={x.id} value={x.id}>{x.editor_name}</option>)}
      </select>
      <input value={reason} onChange={e => setReason(e.target.value)} disabled={pending} placeholder="Lý do (không bắt buộc)" className="mt-2 w-full rounded-lg border border-stone-300 bg-white p-2 text-sm" />
      <button type="button" onClick={() => void send()} disabled={pending || !targetId} className="mt-2 w-full rounded-lg bg-red-900 px-3 py-2 text-xs font-extrabold text-white disabled:opacity-50">Gửi yêu cầu cho Admin</button>
      {message && <p className="mt-2 text-xs font-semibold text-stone-700">{message}</p>}
    </section>}
  </div>;
}
