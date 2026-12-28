import React, { useState } from 'react';
import { Download, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { createHoLeZipBackup, downloadHoLeZip } from '../utils/saoLuuZipHoLe';

export const SaoLuuZipHoLePanel: React.FC = () => {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const runBackup = async () => {
    if (busy) return;
    if (!supabase) {
      setMessage({ ok: false, text: 'Chưa kết nối được cơ sở dữ liệu.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    setProgress('Đang chuẩn bị');
    try {
      const result = await createHoLeZipBackup(supabase, setProgress);
      downloadHoLeZip(result.bytes, result.fileName);
      setMessage({
        ok: true,
        text: `Đã tạo ${result.fileName}: ${result.people} thành viên, ${result.mediaCount} ảnh/tư liệu. SHA-256: ${result.sha256}. Hãy cất file ở nơi riêng tư.`,
      });
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'Không tạo được file sao lưu.' });
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  return (
    <section className="rounded-xl border border-emerald-400 bg-emerald-50/50 p-4 space-y-2.5">
      <div className="flex items-center gap-2 font-bold text-sm text-stone-900">
        <ShieldCheck className="h-4 w-4 text-emerald-700" />
        Sao lưu đầy đủ Gia Phả Họ Lê (ZIP)
      </div>
      <p className="text-xs text-stone-700">
        Gồm dữ liệu các bảng gia phả, nhật ký, đề xuất, cài đặt và toàn bộ ảnh/tư liệu trong kho.
        Không gồm mật khẩu hoặc tài khoản Supabase Auth. File có thông tin cá nhân, cần giữ riêng tư.
      </p>
      <button type="button" disabled={busy} onClick={() => void runBackup()}
        className="w-full min-h-[46px] rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-2">
        <Download className="h-4 w-4" />
        {busy ? 'ĐANG SAO LƯU…' : 'Tải bản sao lưu ZIP về máy'}
      </button>
      {progress && <p className="text-xs font-semibold text-stone-700">⏳ {progress}</p>}
      {message && <p className={`rounded-lg p-2.5 text-xs font-semibold ${message.ok ? 'bg-emerald-100 text-emerald-900' : 'bg-red-100 text-red-900'}`}>{message.text}</p>}
      <p className="text-[11px] text-stone-500">Khôi phục ZIP sẽ được mở sau khi kiểm thử riêng quy trình phục hồi và đối chiếu an toàn toàn bộ bảng dữ liệu.</p>
    </section>
  );
};
