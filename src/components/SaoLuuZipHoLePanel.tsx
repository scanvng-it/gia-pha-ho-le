import React, { useState } from 'react';
import { Download, RotateCcw, ShieldCheck } from 'lucide-react';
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
        text: `✅ Đã tải ${result.fileName} (${(result.bytes.length / 1024 / 1024).toFixed(2)} MB, ${result.people} người, ${result.mediaCount} ảnh/tư liệu). Hãy lưu file ở nơi riêng tư, không chỉnh sửa hoặc giải nén rồi nén lại.`,
      });
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'Không tạo được file sao lưu.' });
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  return (
    <div className="bg-white rounded-xl border border-emerald-400 p-4 space-y-2.5">
      <div className="font-bold text-stone-900 text-sm flex items-center gap-1.5">
        <ShieldCheck className="w-4 h-4 text-emerald-700" /> Sao lưu đầy đủ (dữ liệu + ảnh)
      </div>
      <p className="text-stone-600">
        Một file .zip có toàn bộ người, nhật ký sửa, xác nhận, đề xuất, ảnh, cài đặt và một file CSV mở bằng Excel.
        Không chứa mật khẩu. Nên sao lưu mỗi tuần và trước mỗi lần cập nhật app.
      </p>
      <button type="button" disabled={busy} onClick={() => void runBackup()}
        className="w-full min-h-[48px] p-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-2 cursor-pointer">
        <Download className="w-4 h-4" /> {busy ? 'ĐANG SAO LƯU…' : 'Tải file sao lưu về máy'}
      </button>
      <button type="button" disabled
        title="Chưa bật khôi phục: cần hoàn tất kiểm thử an toàn và được phép áp dụng migration trên Supabase."
        className="w-full min-h-[44px] p-2.5 rounded-xl border border-stone-300 bg-white text-stone-400 font-bold flex items-center justify-center gap-2 cursor-not-allowed">
        <RotateCcw className="w-4 h-4" /> Khôi phục từ bản sao lưu
      </button>
      <p className="text-[11px] text-stone-500">Khôi phục hiện tạm khóa để tránh ghi đè dữ liệu thật khi quy trình phục hồi chưa được kiểm thử và migration chưa được Admin cho phép chạy.</p>
      {progress && <p className="text-stone-700 font-bold">⏳ {progress}</p>}
      {message && (
        <div className={`p-2.5 rounded-lg ${message.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-900'}`}>
          <p>{message.text}</p>
        </div>
      )}
    </div>
  );
};
