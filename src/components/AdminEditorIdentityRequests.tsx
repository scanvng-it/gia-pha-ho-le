import React, { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

type RequestRow = {
  id: string;
  auth_user_id: string;
  current_editor_id: string | null;
  requested_editor_id: string | null;
  requested_editor_name: string;
  reason: string;
  requested_at: string;
  reviewed_at?: string | null;
  reviewed_by?: string | null;
  status: string;
};

interface Props {
  editorName: string;
  view?: 'PENDING' | 'HISTORY';
  embedded?: boolean;
  onCountsChange?: (pending: number, history: number) => void;
}

export function AdminEditorIdentityRequests({
  editorName,
  view = 'PENDING',
  embedded = false,
  onCountsChange,
}: Props) {
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const onCountsChangeRef = useRef(onCountsChange);
  useEffect(() => { onCountsChangeRef.current = onCountsChange; }, [onCountsChange]);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from('member_editor_identity_change_requests')
      .select('*')
      .order('requested_at', { ascending: true })
      .limit(500);
    if (error) {
      setError('Không tải được yêu cầu đổi người sửa.');
      return;
    }
    const items = (data ?? []) as RequestRow[];
    setRows(items);
    onCountsChangeRef.current?.(
      items.filter(x => x.status === 'PENDING').length,
      items.filter(x => x.status !== 'PENDING').length,
    );
    const ids = [...new Set(items.flatMap(x => [x.current_editor_id, x.requested_editor_id]).filter(Boolean) as string[])];
    if (ids.length) {
      const { data: identities } = await supabase
        .from('member_editor_identities')
        .select('id,editor_name')
        .in('id', ids);
      const map: Record<string, string> = {};
      for (const identity of identities ?? []) map[identity.id] = identity.editor_name;
      setNames(map);
    }
    setError('');
  }, []);

  useEffect(() => {
    void load();
    if (!supabase) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 5000);
    const channel = supabase
      .channel('admin-editor-identity-queue')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'member_editor_identity_change_requests',
      }, () => { void load(); })
      .subscribe();
    return () => {
      window.clearInterval(timer);
      void supabase!.removeChannel(channel);
    };
  }, [load]);

  const review = async (row: RequestRow, approve: boolean) => {
    if (!supabase || processingId) return;
    setProcessingId(row.id);
    const { error } = await supabase
      .from('member_editor_identity_change_requests')
      .update({
        status: approve ? 'APPROVED' : 'REJECTED',
        reviewed_at: new Date().toISOString(),
        reviewed_by: editorName.trim() || 'Admin',
      })
      .eq('id', row.id)
      .eq('status', 'PENDING');
    if (error) {
      setError('Không cập nhật được yêu cầu. Vui lòng tải lại và thử lại.');
    } else {
      setError('');
      await load();
    }
    setProcessingId(null);
  };

  const pendingRows = rows.filter(x => x.status === 'PENDING').sort((a, b) =>
    new Date(a.requested_at).getTime() - new Date(b.requested_at).getTime()
  );
  const historyRows = rows.filter(x => x.status !== 'PENDING').sort((a, b) =>
    new Date(b.reviewed_at || b.requested_at).getTime() - new Date(a.reviewed_at || a.requested_at).getTime()
  );
  // FIFO được áp dụng riêng cho từng danh tính người sửa, không khóa
  // các danh tính khác cùng dùng một tài khoản đăng nhập.
  const firstPendingByMember = new Map<string, string>();
  for (const row of pendingRows) {
    const memberKey = row.current_editor_id || row.auth_user_id;
    if (!firstPendingByMember.has(memberKey)) firstPendingByMember.set(memberKey, row.id);
  }
  const visibleRows = view === 'PENDING' ? pendingRows : historyRows;

  // Trong hàng chờ FIFO tổng, chỉ hiện khối đổi danh tính khi thực sự có yêu cầu.
  // Khi không có, dùng đúng một thông báo rỗng chung của hàng chờ.
  if (embedded && view === 'PENDING' && pendingRows.length === 0) return null;

  return (
    <section className={embedded
      ? 'rounded-xl border border-amber-300 bg-amber-50/70 p-3 space-y-2'
      : 'fixed bottom-24 left-3 z-[145] w-[min(22rem,calc(100vw-1.5rem))]'}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-extrabold text-red-950">
          {view === 'PENDING' ? `Yêu cầu đổi người sửa chờ duyệt (${pendingRows.length})` : `Yêu cầu đổi người sửa đã xử lý (${historyRows.length})`}
        </h3>
        {!embedded && <button type="button" onClick={() => void load()} className="text-xs font-bold text-stone-600">Làm mới</button>}
      </div>
      {error && <p className="text-xs font-semibold text-rose-700">{error}</p>}
      {visibleRows.length === 0 ? (
        <p className="py-4 text-center text-xs text-stone-500">
          {view === 'PENDING' ? 'Không có yêu cầu đổi người sửa đang chờ.' : 'Chưa có yêu cầu đổi người sửa đã xử lý.'}
        </p>
      ) : visibleRows.map((row, index) => {
        const lockedByEarlier = view === 'PENDING' && firstPendingByMember.get(row.current_editor_id || row.auth_user_id) !== row.id;
        return (
        <div key={row.id} className="rounded-lg border border-stone-200 bg-white p-3">
          <div className="flex flex-wrap items-center gap-2 text-[10px] text-stone-500">
            {view === 'PENDING' && <span className="rounded bg-red-900 px-2 py-0.5 font-bold text-white">FIFO #{index + 1}</span>}
            <span>Gửi lúc {new Date(row.requested_at).toLocaleString('vi-VN')}</span>
            {row.reviewed_at && <span>• Xử lý lúc {new Date(row.reviewed_at).toLocaleString('vi-VN')}</span>}
          </div>
          <p className="mt-1 text-xs text-stone-700">Từ danh tính: <b>{names[row.current_editor_id ?? ''] ?? 'Chưa rõ'}</b></p>
          <p className="mt-1 text-xs text-stone-700">Xin chuyển sang: <b>{names[row.requested_editor_id ?? ''] ?? row.requested_editor_name}</b></p>
          {row.reason && <p className="mt-1 text-xs text-stone-600">Lý do: {row.reason}</p>}
          {lockedByEarlier && <p className="mt-2 rounded-lg bg-stone-100 px-2 py-1.5 text-[11px] font-semibold text-stone-700">Đang khóa FIFO: xử lý yêu cầu gửi trước của thành viên này trước.</p>}
          {view === 'HISTORY' ? (
            <p className={`mt-2 text-xs font-bold ${row.status === 'APPROVED' ? 'text-emerald-700' : 'text-rose-700'}`}>
              {row.status === 'APPROVED' ? 'ĐÃ DUYỆT' : 'ĐÃ TỪ CHỐI'}
              {row.reviewed_by ? ` · Admin: ${row.reviewed_by}` : ''}
            </p>
          ) : (
            <div className="mt-2 flex gap-2">
              <button type="button" disabled={processingId !== null || lockedByEarlier} onClick={() => void review(row, true)} className="min-h-[40px] flex-1 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Đồng ý</button>
              <button type="button" disabled={processingId !== null || lockedByEarlier} onClick={() => void review(row, false)} className="min-h-[40px] flex-1 rounded-lg bg-stone-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Từ chối</button>
            </div>
          )}
        </div>
        );
      })}
    </section>
  );
}
