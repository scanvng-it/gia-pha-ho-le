import React from 'react';
import { X, Eye, EyeOff } from 'lucide-react';
import type { Member } from '../types/genealogy';

interface Props {
  open: boolean;
  members: Member[];
  onClose: () => void;
  onToggle: (member: Member, visible: boolean) => Promise<void>;
}

/** Admin-only restore list. Hidden records remain in the complete data set. */
export const AdminHiddenMembersModal: React.FC<Props> = ({ open, members, onClose, onToggle }) => {
  if (!open) return null;
  const hidden = members.filter((member) => member.hien_thi_in === false)
    .sort((a, b) => a.doi - b.doi || a.thu_tu - b.thu_tu || a.ho_ten.localeCompare(b.ho_ten, 'vi'));
  return (
    <div className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-3" onClick={onClose}>
      <section className="w-full max-w-xl max-h-[85dvh] overflow-hidden rounded-2xl bg-[#fdfaf3] shadow-2xl border border-amber-300" onClick={(event) => event.stopPropagation()}>
        <header className="flex items-center justify-between gap-3 px-4 py-3 bg-red-950 text-amber-100">
          <div>
            <h2 className="font-bold">Danh sách thành viên đang ẩn</h2>
            <p className="text-xs text-amber-200">Hồ sơ và quan hệ vẫn được lưu giữ.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="p-2 rounded-lg hover:bg-white/10"><X className="w-5 h-5" /></button>
        </header>
        <div className="p-3 overflow-y-auto max-h-[70dvh] space-y-2">
          {hidden.length === 0 ? (
            <p className="p-4 text-center text-sm text-stone-600">Hiện không có thành viên nào bị ẩn.</p>
          ) : hidden.map((member) => (
            <div key={member.id} className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-3">
              <div className="min-w-0">
                <div className="font-bold text-red-950 break-words">{member.ho_ten}</div>
                <div className="text-xs text-stone-500">Đời {member.doi} · {member.trang_thai === 'da_mat' ? 'Đã mất' : 'Còn sống'} · Mã {member.id}</div>
              </div>
              <button type="button" onClick={() => void onToggle(member, true)} className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white">
                <Eye className="w-4 h-4" /> Hiện lại
              </button>
            </div>
          ))}
        </div>
        <footer className="px-4 py-3 border-t border-stone-200 flex justify-between text-xs text-stone-500">
          <span>{hidden.length} thành viên đang ẩn</span>
          <span className="inline-flex items-center gap-1"><EyeOff className="w-3.5 h-3.5" /> Chỉ Admin quản lý</span>
        </footer>
      </section>
    </div>
  );
};
