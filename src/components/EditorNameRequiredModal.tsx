import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { AlertTriangle, BadgeCheck, ShieldAlert, UserRound } from 'lucide-react';

interface EditorNameRequiredModalProps {
  onSave: (name: string) => void | Promise<void>;
  isReentry?: boolean;
  onSelectIdentity?: (id: string, name: string) => void | Promise<void>;
}

/**
 * Cổng khai báo họ tên thật trước khi sử dụng các chức năng dành cho người đã đăng nhập.
 * Không có nút bỏ qua/đóng để nhật ký hoạt động không tiếp tục ghi tên mặc định.
 */
export const EditorNameRequiredModal: React.FC<EditorNameRequiredModalProps> = ({ onSave, isReentry = false, onSelectIdentity }) => {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [identities, setIdentities] = useState<Array<{id:string;editor_name:string}>>([]);
  const [creatingNew, setCreatingNew] = useState(false);
  const [confirmIdentity, setConfirmIdentity] = useState<{id:string;name:string}|null>(null);
  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!supabase || isReentry) return;
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;
      // Chỉ hiển thị danh tính đã được lưu trên chính trình duyệt/thiết bị này.
      // Không tải toàn bộ danh tính theo auth_user_id, vì như vậy máy mới sẽ thấy tên từ máy khác.
      let savedIds: string[] = [];
      try {
        const raw = localStorage.getItem('gia_pha_saved_editor_identities_v1');
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) savedIds = parsed.filter((id): id is string => typeof id === 'string' && id.length > 0);
        const currentId = localStorage.getItem('gia_pha_editor_identity_id_v1');
        if (currentId && !savedIds.includes(currentId)) savedIds.push(currentId);
      } catch { savedIds = []; }
      if (!savedIds.length) {
        if (active) setIdentities([]);
        return;
      }
      const { data, error } = await supabase.from('member_editor_identities')
        .select('id,editor_name')
        .eq('auth_user_id', auth.user.id)
        .in('id', savedIds);
      if (active && !error) setIdentities((data ?? []).filter((item: {id:string;editor_name:string}) => item.editor_name.trim().split(/\s+/).length >= 2 && !/^(thành viên chưa khai báo tên|chưa nhập tên người sửa)$/i.test(item.editor_name.trim())) as Array<{id:string;editor_name:string}>);
    };
    void load();
    return () => { active = false; };
  }, [isReentry]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const fullName = name.trim().replace(/\s+/g, ' ');
    const parts = fullName.split(' ').filter(Boolean);
    if (parts.length < 2) {
      setError('Vui lòng nhập đầy đủ họ và tên thật (ít nhất 2 thành phần).');
      return;
    }
    if (fullName.length > 80) {
      setError('Họ tên không được vượt quá 80 ký tự.');
      return;
    }
    setSaving(true);
    setError('');
    Promise.resolve(onSave(fullName)).catch((err) => {
      setError(err instanceof Error ? err.message : 'Không lưu được họ tên. Vui lòng thử lại.');
    }).finally(() => setSaving(false));
  };

  return (
    <div className="fixed inset-0 z-[250] flex items-center justify-center bg-stone-950/85 backdrop-blur-md p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="editor-name-title"
        className="w-full max-w-md overflow-hidden rounded-3xl border-2 border-amber-400/80 bg-[#fffaf0] shadow-[0_24px_90px_rgba(0,0,0,0.55)]"
      >
        <div className="relative overflow-hidden bg-gradient-to-br from-red-950 via-red-900 to-stone-950 px-6 pb-6 pt-7 text-center text-white">
          <div className="absolute -right-10 -top-12 h-36 w-36 rounded-full border-[18px] border-amber-300/10" />
          <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-300/60 bg-amber-300/15 shadow-inner">
            <ShieldAlert className="h-9 w-9 text-amber-300" />
          </div>
          <p className="mt-4 text-[11px] font-extrabold tracking-[0.22em] text-amber-300">THÔNG TIN THÀNH VIÊN</p>
          <h2 id="editor-name-title" className="mt-2 text-2xl font-black leading-tight text-white">
            {isReentry ? 'Vui lòng xác nhận lại họ tên thật' : 'Vui lòng khai báo họ tên thật'}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-amber-100/90">
            {isReentry ? 'Admin gia phả đề nghị bạn xác nhận và cập nhật lại họ tên thật.' : 'Đây là bước quan trọng để xác định người đang tham gia gìn giữ gia phả dòng họ.'}
          </p>
        </div>

        {!isReentry && identities.length > 0 && !creatingNew && (
          <div className="space-y-3 px-5 pt-5 sm:px-6">
            <p className="text-sm font-extrabold text-stone-800">Chọn đúng Tên người sửa của bạn:</p>
            {identities.map((identity) => (
              <button key={identity.id} type="button" disabled={!onSelectIdentity || saving}
                onClick={() => setConfirmIdentity({ id: identity.id, name: identity.editor_name })}
                className="w-full rounded-xl border border-amber-300 bg-white px-4 py-3 text-left text-sm font-bold text-stone-900 hover:bg-amber-50">{identity.editor_name}</button>
            ))}
            {confirmIdentity && <div className="rounded-xl border border-amber-400 bg-amber-50 p-3">
              <p className="text-sm font-bold text-stone-900">Bạn xác nhận <b>{confirmIdentity.name}</b> là Tên người sửa của mình?</p>
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={() => setConfirmIdentity(null)} className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-bold">Chọn lại</button>
                <button type="button" disabled={saving || !onSelectIdentity} onClick={async () => { setSaving(true); try { await onSelectIdentity?.(confirmIdentity.id, confirmIdentity.name); } catch (e) { setError(e instanceof Error ? e.message : 'Không chọn được danh tính.'); } finally { setSaving(false); } }} className="flex-1 rounded-lg bg-red-900 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{saving ? 'ĐANG XÁC NHẬN…' : 'ĐÚNG, LÀ TÔI'}</button>
              </div>
            </div>}
            <button type="button" onClick={() => { setConfirmIdentity(null); setCreatingNew(true); }} className="w-full rounded-xl border border-dashed border-stone-400 px-4 py-3 text-sm font-bold text-stone-700">+ Tạo danh tính mới</button>
          </div>
        )}
        <form onSubmit={submit} className={`space-y-4 px-5 pb-5 pt-5 sm:px-6 ${!isReentry && identities.length > 0 && !creatingNew ? 'hidden' : ''}`}>
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
              <div>
                <p className="text-sm font-extrabold text-red-900">Không dùng biệt danh hoặc tên viết tắt</p>
                <p className="mt-1 text-xs leading-relaxed text-red-800">
                  Vui lòng cung cấp họ tên thật để ứng dụng nhận diện chính xác thành viên,
                  bảo đảm các chức năng hoạt động đúng và giúp bạn sử dụng đầy đủ tính năng của gia phả.
                </p>
              </div>
            </div>
          </div>

          {!isReentry && identities.length > 0 && creatingNew && <button type="button" onClick={() => setCreatingNew(false)} className="text-xs font-bold text-red-800">← Quay lại danh sách danh tính</button>}
          <label htmlFor="editor-real-name" className="block text-sm font-bold text-stone-800">
            Họ và tên thật của bạn
          </label>
          <div className="flex items-center gap-2 rounded-xl border-2 border-amber-600/60 bg-white px-3 py-3 shadow-sm focus-within:border-red-800 focus-within:ring-2 focus-within:ring-red-800/15">
            <UserRound className="h-5 w-5 shrink-0 text-amber-800" />
            <input
              id="editor-real-name"
              autoFocus
              autoComplete="name"
              maxLength={80}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError('');
              }}
              placeholder="Ví dụ: Nguyễn Văn An"
              className="min-w-0 flex-1 bg-transparent text-base font-semibold text-stone-900 outline-none placeholder:font-normal placeholder:text-stone-400"
            />
          </div>
          {error && <p role="alert" className="text-xs font-semibold text-red-700">{error}</p>}

          <div className="flex items-start gap-2 text-[11px] leading-relaxed text-stone-500">
            <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <span>{isReentry ? 'Tên mới chỉ được xác nhận sau khi lưu thành công. Yêu cầu của Admin sẽ được hoàn tất khi bạn xác nhận.' : 'Tên người sửa được lưu trên thiết bị này để dùng cho những lần truy cập sau.'}</span>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-gradient-to-r from-red-900 to-red-800 px-4 py-3.5 text-sm font-black tracking-wide text-white shadow-lg shadow-red-950/20 transition hover:from-red-950 hover:to-red-900 active:scale-[0.99]"
          >
            {saving ? <><Loader2 className="mr-2 inline h-4 w-4 animate-spin" /> ĐANG LƯU…</> : isReentry ? 'XÁC NHẬN HỌ TÊN MỚI' : 'XÁC NHẬN HỌ TÊN — VÀO ỨNG DỤNG'}
          </button>
          <p className="text-center text-[10px] font-medium text-stone-500">
            Cần khai báo họ tên để tiếp tục sử dụng đầy đủ chức năng.
          </p>
        </form>
      </section>
    </div>
  );
};
