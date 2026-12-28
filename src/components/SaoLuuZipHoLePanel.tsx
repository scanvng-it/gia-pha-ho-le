import React, { useRef, useState } from 'react';
import { Download, RotateCcw, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { createHoLeZipBackup, downloadHoLeZip, readHoLeBackupJson } from '../utils/saoLuuZipHoLe';

/**
 * Giao diện Sao lưu đầy đủ được port theo SaoLuuPanel.tsx của tác giả v1.5.1.
 * Giữ các hành động ghi dữ liệu an toàn: không khôi phục nếu RPC/migration chưa có.
 */
export const SaoLuuZipHoLePanel: React.FC = () => {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [restoreFile, setRestoreFile] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const runBackup = async () => {
    if (busy) return;
    if (!supabase) {
      setMessage({ ok: false, text: 'Chưa kết nối được cơ sở dữ liệu.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    setProgress('Đang lấy dữ liệu');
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

  const chooseRestoreFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || busy) return;
    setBusy(true);
    setMessage(null);
    setRestoreFile(null);
    try {
      setProgress('Đang kiểm tra file sao lưu');
      // Chỉ đọc/kiểm tra file. Không ghi bất kỳ dữ liệu nào vào Supabase ở bước này.
      const bytes = new Uint8Array(await file.arrayBuffer());
      const parsed = readHoLeBackupJson(bytes);
      setRestoreFile(file.name);
      setMessage({
        ok: true,
        text: `File ${file.name} đã đọc được và thuộc đúng bản sao lưu Họ Lê (${parsed.tables.members?.so_dong ?? 0} người). Bước khôi phục sẽ chỉ được bật sau khi migration phục hồi được Admin cho phép áp dụng và kiểm thử an toàn.`,
      });
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'File sao lưu không hợp lệ.' });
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
        <Download className="w-4 h-4" /> Tải file sao lưu về máy
      </button>

      <input ref={fileRef} type="file" accept=".zip,application/zip" onChange={(e) => void chooseRestoreFile(e)} className="hidden" />
      <button type="button" disabled={busy} onClick={() => fileRef.current?.click()}
        className="w-full min-h-[44px] p-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50">
        <RotateCcw className="w-4 h-4" /> Khôi phục từ bản sao lưu
      </button>

      {progress && <p className="text-stone-700 font-bold">⏳ {progress}…</p>}
      {message && (
        <div className={`p-2.5 rounded-lg ${message.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-900'}`}>
          <p>{message.text}</p>
        </div>
      )}
    </div>
  );
};
