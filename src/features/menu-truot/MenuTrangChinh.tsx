import { NutDongTron } from './NutDongTron';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Menu, FolderTree, Wrench, Filter, Calendar, BarChart3, Users, Printer, Database, KeyRound, History, HelpCircle, Smartphone, ShieldCheck, CalendarPlus } from 'lucide-react';

type Role = 'admin' | 'member' | 'guest';
type Item = { id: string; title: string; detail: string };
const COMMON: Item[] = [
  { id: 'tree', title: 'Sơ đồ gia phả chính', detail: 'Trở về cây gia phả chính' },
  { id: 'filter', title: 'Bộ lọc gia phả', detail: 'Lọc theo đời, tình trạng và thông tin' },
  { id: 'calendar', title: 'Lịch giỗ âm lịch', detail: 'Theo dõi ngày giỗ trong năm' },
  { id: 'stats', title: 'Thống kê', detail: 'Thống kê thành viên và các đời' },
  { id: 'kinship', title: 'Tra cứu xưng hô', detail: 'Danh xưng giữa các thành viên' },
  { id: 'print', title: 'In ấn gia phả', detail: 'Xuất ảnh và bản in' },
  { id: 'pwa', title: 'Cài ứng dụng', detail: 'Cài ra màn hình điện thoại / máy tính' },
  { id: 'shared-anniversary', title: 'Giỗ chung tổ tiên', detail: 'Xem ngày giỗ chung; Admin được thêm, sửa và xóa' },
  { id: 'confirmations', title: 'Xác nhận thành viên', detail: 'Xem danh sách đã xác nhận và chưa xác nhận' },
];
const ADMIN: Item[] = [
  { id: 'tree', title: 'Sơ đồ gia phả chính', detail: 'Trở về cây gia phả' },
  { id: 'editor', title: 'Sửa thông tin & Nối nhánh', detail: 'Quản trị hồ sơ và quan hệ' },
  { id: 'print', title: 'In ấn gia phả', detail: 'Xuất ảnh và bản in' },
  { id: 'pwa', title: 'Cài ứng dụng', detail: 'Cài ra màn hình điện thoại / máy tính' },
  { id: 'backup', title: 'Sao lưu CSV / JSON', detail: 'Xuất và nhập dữ liệu' },
  { id: 'password', title: 'Đổi mật khẩu', detail: 'Quản lý mật khẩu tài khoản' },
  { id: 'history', title: 'Lịch sử thay đổi', detail: 'Nhật ký chỉnh sửa' },
  { id: 'guide', title: 'Hướng dẫn', detail: 'Cách sử dụng ứng dụng' },
];
const ICONS: Record<string, React.ComponentType<{className?: string}>> = {
  tree: FolderTree, editor: Wrench, filter: Filter, calendar: Calendar, stats: BarChart3,
  kinship: Users, print: Printer, backup: Database,
  password: KeyRound, history: History, guide: HelpCircle, pwa: Smartphone, confirmations: ShieldCheck, 'shared-anniversary': CalendarPlus,
};
export function MenuTrangChinh({ role, onSelect, memberName, confirmationCount, memberTotal }: { role: Role; onSelect: (id: string) => void; memberName?: string; confirmationCount: number; memberTotal: number }) {
  const [open, setOpen] = useState(false);
  const avatarStorageKey = `app_nhac_gio_menu_avatar_v1_${role}`;
  const [menuAvatar, setMenuAvatar] = useState<string>(() => {
    try { return localStorage.getItem(avatarStorageKey) || ''; } catch { return ''; }
  });
  const panel = useRef<HTMLDivElement>(null);
  const avatarInput = useRef<HTMLInputElement>(null);
  const handleAvatarChange = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    if (file.size > 2 * 1024 * 1024) {
      window.alert('Ảnh menu vui lòng chọn file không quá 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const value = typeof reader.result === 'string' ? reader.result : '';
      if (!value) return;
      try {
        localStorage.setItem(avatarStorageKey, value);
        setMenuAvatar(value);
      } catch {
        window.alert('Không lưu được ảnh trên thiết bị. Vui lòng chọn ảnh nhỏ hơn.');
      }
    };
    reader.readAsDataURL(file);
  };
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', key);
    panel.current?.focus();
    return () => window.removeEventListener('keydown', key);
  }, [open]);
  const groups = role === 'admin'
    ? [{ name: 'Màn hình quản trị', items: ADMIN.slice(0, 2) }, { name: 'Chức năng gia phả', items: COMMON.filter((item) => item.id !== 'print' && item.id !== 'pwa') }, { name: 'Quản trị dữ liệu', items: ADMIN.slice(2) }, { name: 'Tài khoản', items: [{ id: 'account', title: 'Tài khoản / Đăng nhập', detail: 'Đổi tài khoản hoặc đăng xuất' }] }]
    : [{ name: 'Chức năng gia phả', items: COMMON }, { name: 'Tài khoản', items: [{ id: 'account', title: 'Đăng nhập / tài khoản', detail: 'Đổi vai trò hoặc đăng xuất' }] }];
  return <>
    <button type="button" data-nut-menu aria-label="Mở menu chức năng" aria-expanded={open}
      onClick={() => setOpen(true)}
      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-amber-950 border border-amber-200 text-xs font-extrabold">
      <Menu className="w-5 h-5"/><span>Menu</span>
    </button>
    {createPortal(<>
      <button type="button" aria-label="Đóng menu" onClick={() => setOpen(false)}
        className={`fixed inset-0 z-[70] bg-black/50 transition-opacity ${open ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}/>
      <aside ref={panel} role="dialog" aria-modal="true" aria-label="Menu chức năng" tabIndex={-1}
        aria-hidden={!open}
        className={`fixed inset-y-0 left-0 z-[71] w-[min(82vw,360px)] flex flex-col bg-[#fdf8ef] text-stone-900 shadow-2xl border-r-2 border-amber-500 transition-transform duration-200 ${open ? 'translate-x-0' : '-translate-x-full pointer-events-none'}`}>
        <div className="px-3 py-3 bg-gradient-to-r from-red-950 to-red-800 text-amber-100 border-b-2 border-amber-500">
          <div className="flex items-center justify-between">
            <div className="font-extrabold">MENU CHỨC NĂNG</div>
            <NutDongTron onClick={() => { setOpen(false); onSelect('tree'); }} className="bg-white/15 text-amber-100 hover:bg-white/25" />
          </div>
          <div className="mt-3 flex flex-col items-center gap-1.5">
            <button type="button" onClick={() => avatarInput.current?.click()} className="flex flex-col items-center gap-1.5" aria-label="Tải ảnh đại diện lên">
              {menuAvatar ? <img src={menuAvatar} alt="Ảnh đại diện" className="h-20 w-20 rounded-full object-cover border-4 border-amber-300 shadow-lg" /> : <span className="h-20 w-20 rounded-full border-4 border-amber-300 bg-white/15 flex items-center justify-center text-3xl font-bold">{(memberName || (role === 'admin' ? 'A' : 'T')).trim().charAt(0).toLocaleUpperCase('vi')}</span>}
              <span className="rounded-full bg-amber-300 px-4 py-1 text-xs font-black tracking-widest text-red-950">{role === 'admin' ? 'ADMIN' : 'THÀNH VIÊN'}</span>
              <span className="text-[10px] text-amber-100/80">{memberName ? `Người sửa: ${memberName}` : 'Chưa có tên người sửa'}</span>
            </button>
            <input ref={avatarInput} type="file" accept="image/*" className="hidden" onChange={e => { handleAvatarChange(e.target.files?.[0]); e.currentTarget.value=''; }} />
            <div className="text-xs font-semibold text-amber-100">Xác nhận: {confirmationCount} / {memberTotal}</div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto p-2">
          {groups.map(g => <section key={g.name} className="mb-3">
            <h2 className="px-2 py-2 text-[11px] font-extrabold uppercase tracking-wide text-red-900/70">{g.name}</h2>
            {g.items.map(item => { const Icon = ICONS[item.id] || KeyRound; const title = item.id === 'confirmations' ? `Xác nhận: ${confirmationCount} / ${memberTotal}` : item.title; return <button key={item.id} type="button"
              onClick={() => { setOpen(false); onSelect(item.id); }}
              className="w-full min-h-[54px] flex items-center gap-3 px-3 py-2 rounded-xl text-left hover:bg-amber-100 active:bg-amber-200 border border-transparent hover:border-amber-300">
              <Icon className="w-5 h-5 text-red-800 shrink-0"/>
              <span className="min-w-0"><span className="block text-sm font-bold">{title}</span><span className="block text-[11px] text-stone-500">{item.detail}</span></span>
            </button>; })}
          </section>)}
        </nav>
      </aside>
    </>, document.body)}
  </>;
}
