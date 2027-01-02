import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Laptop, RefreshCw, Smartphone, Tablet, Users, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

type LoginEvent = { user_id: string; role: 'member' | 'admin'; editor_id?: string | null; device_id?: string | null; member_name: string; device_model: string; created_at: string; latitude?: number | null; longitude?: number | null; location_label?: string | null }; // tên người sửa lấy từ ô nhập khi đăng nhập hoặc mở app.

export function AdminMonthlyLoginStats({ editorName }: { editorName: string }) {
  const [events, setEvents] = useState<LoginEvent[]>([]);
  const [openEvents, setOpenEvents] = useState<LoginEvent[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmTarget, setConfirmTarget] = useState<{ userId: string; editorId: string; deviceId: string; name: string } | null>(null);
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    if (!supabase) { setLoading(false); setError('Chưa kết nối Supabase.'); return; }
    setLoading(true);
    setError('');
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const [{ data, error: queryError }, { data: opened, error: openError }] = await Promise.all([supabase
      .from('member_login_events')
      .select('user_id,role,editor_id,device_id,member_name,device_model,created_at,latitude,longitude,location_label')
      .gte('created_at', monthStart)
      .order('created_at', { ascending: false })
      .limit(3000), supabase
      .from('member_app_open_events')
      .select('user_id,role,editor_id,device_id,member_name,device_model,created_at,latitude,longitude,location_label')
      .gte('created_at', monthStart)
      .order('created_at', { ascending: false })
      .limit(5000)]);
    if (queryError || openError) {
      setError('Chưa tải được thống kê đăng nhập. Có thể cần cập nhật cơ sở dữ liệu.');
      setEvents([]);
    } else {
      setEvents((data ?? []) as LoginEvent[]);
      setOpenEvents((opened ?? []) as LoginEvent[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!open || !supabase) return;
    const sb = supabase;
    void load();
    const channel = sb
      .channel('admin-monthly-member-logins')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'member_login_events' }, () => { void load(); })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'member_app_open_events' }, () => { void load(); })
      .subscribe();
    return () => { void sb.removeChannel(channel); };
  }, [load, open]);

  const rows = useMemo(() => {
    const grouped = new Map<string, { key: string; userId: string; editorId: string; deviceId: string; role: 'member' | 'admin'; name: string; count: number; opens: number; devices: Map<string, { lastSeen: string; latitude: number | null; longitude: number | null; locationLabel: string | null }>; latest: string }>();
    const addDevice = (row: { devices: Map<string, { lastSeen: string; latitude: number | null; longitude: number | null; locationLabel: string | null }> }, event: LoginEvent) => {
      const model = event.device_model?.trim() || 'Chưa nhận diện được model điện thoại';
      const previous = row.devices.get(model);
      if (!previous || event.created_at > previous.lastSeen) {
        const hasCoordinates = Number.isFinite(event.latitude) && Number.isFinite(event.longitude);
        row.devices.set(model, {
          lastSeen: event.created_at,
          latitude: hasCoordinates ? event.latitude! : (previous?.latitude ?? null),
          longitude: hasCoordinates ? event.longitude! : (previous?.longitude ?? null),
          locationLabel: hasCoordinates ? (event.location_label || null) : (previous?.locationLabel ?? null),
        });
      }
    };
    for (const event of events) {
      const name = event.member_name?.trim() || 'Chưa nhập tên người sửa';
      const normalizedName = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
      const key = `${event.role || 'member'}:${event.device_id ? `device:${event.device_id}` : `legacy:${event.editor_id || `${normalizedName}|${event.user_id || ''}`}`}`;
      const row = grouped.get(key) ?? { key, userId: event.user_id, editorId: event.editor_id || '', deviceId: event.device_id || '', role: event.role || 'member', name, count: 0, opens: 0, devices: new Map<string, { lastSeen: string; latitude: number | null; longitude: number | null; locationLabel: string | null }>(), latest: event.created_at };
      row.count += 1;
      addDevice(row, event);
      if (event.created_at > row.latest) row.latest = event.created_at;
      grouped.set(key, row);
    }
    for (const event of openEvents) {
      const name = event.member_name?.trim() || 'Chưa nhập tên người sửa';
      const normalizedName = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
      const key = `${event.role || 'member'}:${event.device_id ? `device:${event.device_id}` : `legacy:${event.editor_id || `${normalizedName}|${event.user_id || ''}`}`}`;
      const row = grouped.get(key) ?? { key, userId: event.user_id || '', editorId: event.editor_id || '', deviceId: event.device_id || '', role: event.role || 'member', name, count: 0, opens: 0, devices: new Map<string, { lastSeen: string; latitude: number | null; longitude: number | null; locationLabel: string | null }>(), latest: event.created_at };
      row.opens += 1;
      addDevice(row, event);
      if (event.created_at > row.latest) row.latest = event.created_at;
      grouped.set(key, row);
    }
    const normalize = (value: string) => value.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().replace(/\\s+/g, ' ').trim();
    // Ẩn các thiết bị Admin của chính người đang xem; vẫn giữ Admin khác và toàn bộ thành viên.
    const currentAdminName = normalize(editorName || '');
    return [...grouped.values()]
      .filter((row) => !(row.role === 'admin' && currentAdminName && normalize(row.name) === currentAdminName))
      .sort((a, b) => b.latest.localeCompare(a.latest) || b.opens - a.opens || a.name.localeCompare(b.name, 'vi'))
      .slice(0, 50);
  }, [events, openEvents, editorName]);

  const requestRename = async (row: { userId: string; editorId: string; deviceId: string; name: string }) => {
    if (!supabase || !row.userId || !row.editorId || !row.deviceId || sending) return;
    setSending(true);
    const { data: pending, error: checkError } = await supabase
      .from('member_real_name_change_requests')
      .select('id')
      .eq('user_id', row.userId)
      .eq('editor_id', row.editorId)
      .eq('device_id', row.deviceId)
      .eq('status', 'PENDING')
      .limit(1);
    if (checkError) { setError('Chưa kiểm tra được yêu cầu đổi họ tên. Cần cập nhật cơ sở dữ liệu.'); setSending(false); return; }
    if (pending?.length) { setError('Thành viên này đã có yêu cầu khai báo lại đang chờ.'); setSending(false); return; }
    const { error: insertError } = await supabase.from('member_real_name_change_requests').insert({
      user_id: row.userId,
      target_editor_name: row.name,
      editor_id: row.editorId,
      device_id: row.deviceId,
      requested_by: editorName.trim() || 'Admin',
    });
    if (insertError) setError('Không gửi được yêu cầu. Vui lòng kiểm tra cập nhật cơ sở dữ liệu.');
    else { setError(`Đã gửi yêu cầu khai báo lại họ tên cho ${row.name}.`); setConfirmTarget(null); }
    setSending(false);
  };

  const monthLabel = new Intl.DateTimeFormat('vi-VN', { month: 'long', year: 'numeric' }).format(new Date());
  return (
    <>
      <button type="button" onClick={() => setOpen((value) => !value)} className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300 bg-red-950 px-4 py-3 text-xs font-extrabold text-amber-50 shadow-sm">
        <Users className="h-4 w-4" /> Hoạt động tháng này
      </button>
      {open && <section className="mt-3 w-full overflow-hidden rounded-xl border border-amber-300 bg-[#fffaf0] shadow-sm">
      <header className="flex items-center justify-between gap-2 bg-red-950 px-4 py-3 text-amber-50">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5" />
          <div><h2 className="text-sm font-extrabold">Thống kê hoạt động tháng này</h2><p className="text-[11px] text-amber-200 capitalize">{monthLabel}</p></div>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => void load()} disabled={loading} aria-label="Làm mới" title="Làm mới" className="rounded-lg p-2 hover:bg-white/10 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
          <button type="button" onClick={() => setOpen(false)} aria-label="Đóng" title="Đóng" className="rounded-lg p-2 hover:bg-white/10"><X className="h-4 w-4" /></button>
        </div>
      </header>
      <div className="max-h-[min(55vh,26rem)] overflow-y-auto p-3">
        <div className="mb-3 rounded-xl bg-amber-100 px-3 py-2 text-sm font-bold text-amber-950">Tổng đăng nhập thành công: {events.length} · Tổng lượt mở ứng dụng: {openEvents.length}</div>
        {loading && <p className="py-4 text-center text-xs text-stone-500">Đang tải…</p>}
        {!loading && error && <p className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
        {!loading && !error && rows.length === 0 && <p className="py-5 text-center text-xs text-stone-500">Chưa ghi nhận hoạt động nào trong tháng này.</p>}
        {!loading && !error && rows.map((row) => (
          <div key={row.key} className="mb-3 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className={`flex min-w-0 flex-wrap items-center justify-between gap-2 px-3 py-3 ${row.role === 'admin' ? 'bg-gradient-to-r from-indigo-100 to-violet-50' : 'bg-gradient-to-r from-sky-100 to-cyan-50'}`}>
              <div className="min-w-0">
                <div className={`text-[10px] font-black uppercase tracking-wider ${row.role === 'admin' ? 'text-indigo-700' : 'text-sky-700'}`}>{row.role === 'admin' ? 'Admin' : 'Thành viên'}</div>
                <div className="break-words text-sm font-extrabold leading-snug text-slate-900">{row.name}</div>
                <span className="mt-1 inline-flex rounded-full border border-white/80 bg-white/85 px-2 py-0.5 text-[10px] font-bold text-slate-700">{row.deviceId ? `Thiết bị ${row.deviceId.slice(0, 6).toUpperCase()}` : 'Thiết bị cũ · chưa có mã'}</span>
              </div>
              {row.role === 'member' && <button type="button" onClick={() => { setError(''); setConfirmTarget({ userId: row.userId, editorId: row.editorId, deviceId: row.deviceId, name: row.name }); }} disabled={!row.userId || !row.editorId || !row.deviceId || row.name.trim().split(/\\s+/).length < 2 || /^(thành viên chưa khai báo tên|chưa nhập tên người sửa)$/i.test(row.name.trim())} title={!row.deviceId ? "Lịch sử cũ chưa có mã thiết bị; không thể gửi yêu cầu riêng an toàn" : "Yêu cầu đúng thiết bị này khai báo lại họ tên"} className="shrink-0 rounded-lg border border-amber-300 bg-white px-2.5 py-2 text-[10px] font-extrabold text-amber-900 shadow-sm hover:bg-amber-50">Yêu cầu khai báo lại</button>}
            </div>
            <div className="grid grid-cols-2 gap-2 p-3">
              <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2"><div className="text-[10px] font-bold text-emerald-700">Đăng nhập</div><div className="text-lg font-black tabular-nums text-emerald-900">{row.count} <span className="text-[11px] font-bold">lượt</span></div></div>
              <div className="rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-2"><div className="text-[10px] font-bold text-indigo-700">Mở ứng dụng</div><div className="text-lg font-black tabular-nums text-indigo-900">{row.opens} <span className="text-[11px] font-bold">lượt</span></div></div>
            </div>
            <div className="mt-2 space-y-1.5 text-xs text-stone-600">
              {[...row.devices.entries()].sort((a, b) => b[1].lastSeen.localeCompare(a[1].lastSeen)).map(([model, locationInfo]) => {
                const legacyLabel = /Windows/i.test(model) ? 'Máy tính · Windows · Trình duyệt cũ' :
                  /Macintosh|Mac OS|Máy Mac/i.test(model) ? 'Máy tính · macOS · Trình duyệt cũ' :
                  /Android/i.test(model) ? 'Điện thoại · Android · Trình duyệt cũ' :
                  /iPad/i.test(model) ? 'Máy tính bảng · iOS · Trình duyệt cũ' :
                  /iPhone|iPod/i.test(model) ? 'Điện thoại · iOS · Trình duyệt cũ' :
                  'Thiết bị cũ · Chưa xác định hệ điều hành · Trình duyệt cũ';
                const label = model.includes('·') ? model : legacyLabel;
                const Icon = label.startsWith('Máy tính bảng') ? Tablet : label.startsWith('Máy tính') ? Laptop : Smartphone;
                return (
                <div key={model} className="flex min-w-0 items-start gap-2 rounded-lg bg-stone-50 px-2.5 py-2">
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-stone-500" />
                  <div className="min-w-0 flex-1">
                    <div className="break-words font-semibold text-stone-700">{label}</div>
                    <div className="mt-0.5 text-[11px] text-stone-500">Phát hiện lần cuối: {new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(locationInfo.lastSeen))}</div>
                    <div className="mt-1 text-[11px] text-stone-600">
                      {locationInfo.latitude !== null && locationInfo.longitude !== null ? (
                        <>
                          <div>{locationInfo.locationLabel || 'Đã chia sẻ vị trí GPS'}</div>
                          <a
                            href={`https://www.google.com/maps?q=${locationInfo.latitude},${locationInfo.longitude}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-blue-700 underline underline-offset-2"
                          >
                            {locationInfo.latitude.toFixed(6)}, {locationInfo.longitude.toFixed(6)}
                          </a>
                        </>
                      ) : 'Chưa chia sẻ vị trí'}
                    </div>
                  </div>
                </div>
              );})}
            </div>
          </div>
        ))}
        <p className="mt-2 text-[10px] leading-relaxed text-stone-500">Mỗi mã thiết bị là một dòng riêng, kể cả khi trùng tên người sửa, tài khoản hoặc cùng loại Android/Chrome. Dòng lịch sử cũ chưa có mã được đánh dấu riêng và không cho gửi yêu cầu vì không thể xác định chính xác TV.</p>
      </div>
      </section>}
      {confirmTarget && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-stone-950/75 p-4 backdrop-blur-sm">
          <section role="alertdialog" aria-modal="true" aria-labelledby="rename-confirm-title" className="w-full max-w-sm overflow-hidden rounded-2xl border border-amber-300 bg-[#fffaf0] shadow-2xl">
            <div className="bg-red-950 px-5 py-4 text-amber-50"><h3 id="rename-confirm-title" className="text-base font-black">XÁC NHẬN YÊU CẦU ĐẶT LẠI HỌ TÊN</h3></div>
            <div className="space-y-3 p-5"><p className="text-sm leading-relaxed text-stone-800">Bạn có chắc chắn muốn yêu cầu <strong>{confirmTarget.name}</strong> trên thiết bị {confirmTarget.deviceId.slice(0, 6).toUpperCase()} khai báo lại họ tên thật không?</p><p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">Thành viên sẽ nhận được thông báo bắt buộc nhập lại họ tên khi mở ứng dụng. Tên hiện tại không bị xóa trước khi thành viên xác nhận tên mới.</p>
              <div className="flex gap-2"><button type="button" onClick={() => setConfirmTarget(null)} disabled={sending} className="flex-1 rounded-xl border border-stone-300 bg-white px-3 py-3 text-sm font-extrabold text-stone-700">HỦY</button><button type="button" onClick={() => void requestRename(confirmTarget)} disabled={sending} className="flex-1 rounded-xl bg-amber-700 px-3 py-3 text-sm font-extrabold text-white disabled:opacity-60">{sending ? 'ĐANG GỬI…' : 'THỰC THI'}</button></div>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
