import React from 'react';
import { X } from 'lucide-react';

export function NutDongTron({
  onClick,
  nhan = 'Đóng màn hình, trở về cây gia phả chính',
  className = '',
}: {
  onClick: () => void;
  nhan?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={nhan}
      title={nhan}
      className={`w-12 h-12 shrink-0 inline-flex items-center justify-center rounded-full bg-white/15 hover:bg-white/25 text-current border border-current/20 cursor-pointer touch-manipulation focus:outline-none focus:ring-2 focus:ring-amber-400 ${className}`}
    >
      <X className="w-7 h-7" />
    </button>
  );
}
