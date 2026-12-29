import React, { useEffect, useRef, useState } from 'react';
import { CloudUpload, Download, RotateCcw, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  createHoLeZipBackup, demNguoiHienCo, downloadHoLeZip, readHoLeBackupZip, restoreHoLeBackup,
  type HoLeParsedBackup,
} from '../utils/saoLuuZipHoLe';
import { coDrive, layThuMuc, napTruocGoogle, taiLenDrive, THU_MUC_DRIVE, xinQuyenDrive } from '../utils/googleDrive';

const MB = (n: number) => `${(n / 1024 / 1024).toFixed(2)} MB`;

export const SaoLuuZipHoLePanel: React.FC = () => {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [parsedBackup, setParsedBackup] = useState<HoLeParsedBackup | null>(null);
  const [restoreName, setRestoreName] = useState('');
  const [currentPeople, setCurrentPeople] = useState(0);
  const [confirmation, setConfirmation] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => napTruocGoogle(), []);

  const runBackup = async (destination: 'device' | 'drive') => {
    if (busy) return;
    if (!supabase) { setMessage({ ok: false, text: 'Chưa kết nối được cơ sở dữ liệu.' }); return; }
    setBusy(true); setMessage(null);
    try {
      let token = '';
      if (destination === 'drive') {
        setProgress('Đang mở đăng nhập Google');
        token = await xinQuyenDrive();
      }
      const result = await createHoLeZipBackup(supabase, setProgress);
      if (destination === 'device') {
        downloadHoLeZip(result.bytes, result.fileName);
        setMessage({ ok: true, text: `✅ Đã tải ${result.fileName} (${MB(result.bytes.length)}, ${result.people} người, ${result.mediaCount} ảnh/tư liệu).` });
      } else {
        setProgress('Đang tải lên Google Drive');
        const folder = await layThuMuc(token);
        const uploaded = await taiLenDrive(token, folder, result.fileName, result.bytes);
        if (uploaded.size !== result.bytes.length) throw new Error(`Drive nhận ${uploaded.size} byte, bản trên máy ${result.bytes.length} byte.`);
        const shaMatches = uploaded.sha256 === result.sha256;
        setMessage({ ok: shaMatches || !uploaded.sha256, text: `✅ Đã lưu lên Drive, thư mục "${THU_MUC_DRIVE}": ${uploaded.name} (${MB(uploaded.size)}, ${result.people} người, ${result.mediaCount} ảnh/tư liệu). ${shaMatches ? 'Mã SHA-256 trên Drive khớp.' : uploaded.sha256 ? 'Mã SHA-256 trên Drive KHÔNG khớp, hãy sao lưu lại.' : 'Drive chưa cung cấp mã SHA-256; dung lượng file khớp.'}` });
      }
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'Không tạo được file sao lưu.' });
    } finally { setBusy(false); setProgress(''); }
  };

  const chooseRestoreFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file || busy) return;
    setBusy(true); setMessage(null); setParsedBackup(null); setConfirmation('');
    try {
      if (!supabase) throw new Error('Chưa kết nối được cơ sở dữ liệu.');
      setProgress('Đang kiểm tra file sao lưu');
      const parsed = await readHoLeBackupZip(new Uint8Array(await file.arrayBuffer()));
      const people = await demNguoiHienCo(supabase);
      setParsedBackup(parsed);
      setRestoreName(file.name);
      setCurrentPeople(people);
      setMessage({ ok: true, text: `File ${file.name} đạt kiểm tra SHA-256, đủ 19 bảng, ${parsed.media.length} ảnh/tư liệu và ${parsed.backup.kiem.bang.members?.so_dong ?? 0} người trong bản sao lưu.` });
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'File sao lưu không hợp lệ.' });
    } finally { setBusy(false); setProgress(''); }
  };

  const confirmationText = currentPeople > 0 ? `GHI DE ${currentPeople}` : '';
  const restore = async () => {
    if (!supabase || !parsedBackup || busy) return;
    if (confirmationText && confirmation.trim() !== confirmationText) return;
    setBusy(true); setMessage(null);
    try {
      if (currentPeople > 0) {
        setProgress('Đang sao lưu dữ liệu hiện tại trước khi ghi đè');
        const current = await createHoLeZipBackup(supabase, setProgress);
        downloadHoLeZip(current.bytes, current.fileName.replace('sao-luu-gia-pha-', 'truoc-khoi-phuc-'));
      }
      const result = await restoreHoLeBackup(supabase, parsedBackup, confirmationText, setProgress);
      // ZIP thay toàn bộ 19 bảng, không tạo nhật ký xóa cho từng hồ sơ.
      // Xóa snapshot tại máy để lần Tải lại app đọc lại toàn bộ members từ Supabase.
      try {
        localStorage.removeItem('gia_pha_remote_members_cache_v1');
        localStorage.removeItem('gia_pha_remote_members_cache_v2');
      } catch { /* cache optional */ }
      setParsedBackup(null); setConfirmation('');
      const tableCount = Object.values(result.restored).reduce((sum, count) => sum + count, 0);
      setMessage({
        ok: result.mediaErrors.length === 0,
        text: `Đã khôi phục ${result.restored.members ?? 0} người và ${tableCount} dòng trên 19 bảng; phục hồi ${result.mediaUploaded}/${parsedBackup.media.length} ảnh/tư liệu.${result.mediaErrors.length ? ` Có ${result.mediaErrors.length} tệp lỗi: ${result.mediaErrors.slice(0, 2).join('; ')}.` : ''} Bấm Tải lại app để nạp dữ liệu mới.`,
      });
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'Khôi phục không thành công.' });
    } finally { setBusy(false); setProgress(''); }
  };

  return (
    <div className="bg-white rounded-xl border border-emerald-400 p-4 space-y-2.5">
      <div className="font-bold text-stone-900 text-sm flex items-center gap-1.5">
        <ShieldCheck className="w-4 h-4 text-emerald-700" /> Sao lưu đầy đủ (dữ liệu + ảnh)
      </div>
      <p className="text-stone-600">Một file .zip có toàn bộ người, nhật ký sửa, xác nhận, đề xuất, ảnh, cài đặt và một file CSV mở bằng Excel. Không chứa mật khẩu. Nên sao lưu mỗi tuần và trước mỗi lần cập nhật app.</p>
      {coDrive && <button type="button" disabled={busy} onClick={() => void runBackup('drive')} className="w-full min-h-[48px] p-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-2 cursor-pointer"><CloudUpload className="w-4 h-4" /> Sao lưu lên Google Drive</button>}
      <button type="button" disabled={busy} onClick={() => void runBackup('device')} className={`w-full min-h-[48px] p-3 rounded-xl font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${coDrive ? 'border border-emerald-600 text-emerald-900 bg-white hover:bg-emerald-50' : 'bg-emerald-700 hover:bg-emerald-800 text-white'}`}><Download className="w-4 h-4" /> Tải file sao lưu về máy</button>
      <input ref={fileRef} type="file" accept=".zip,application/zip" onChange={(e) => void chooseRestoreFile(e)} className="hidden" />
      <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className="w-full min-h-[44px] p-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"><RotateCcw className="w-4 h-4" /> Khôi phục từ bản sao lưu</button>
      {parsedBackup && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-400 space-y-2 text-amber-950">
          <p>File <strong>{restoreName}</strong> hợp lệ: {parsedBackup.backup.kiem.bang.members?.so_dong ?? 0} người, {parsedBackup.media.length} ảnh/tư liệu.</p>
          {currentPeople > 0 ? (
            <>
              <p className="font-bold text-red-800">App hiện có {currentPeople} người. Khôi phục sẽ THAY TOÀN BỘ dữ liệu 19 bảng. Trước khi thay, app tự tải bản hiện tại về máy.</p>
              <p>Gõ đúng <code className="font-bold">{confirmationText}</code> để xác nhận:</p>
              <input value={confirmation} onChange={(e) => setConfirmation(e.target.value)} placeholder={confirmationText} className="w-full min-h-[44px] px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-sm" aria-label="Câu xác nhận ghi đè" />
            </>
          ) : <p>Project đang trống; khôi phục sẽ nạp toàn bộ dữ liệu trong file.</p>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} onClick={() => { setParsedBackup(null); setConfirmation(''); }} className="min-h-[44px] rounded-xl border border-stone-300 bg-white font-bold cursor-pointer">Hủy</button>
            <button type="button" disabled={busy || Boolean(confirmationText && confirmation.trim() !== confirmationText)} onClick={() => void restore()} className="min-h-[44px] rounded-xl bg-red-800 hover:bg-red-900 disabled:opacity-50 text-white font-bold cursor-pointer">Khôi phục</button>
          </div>
        </div>
      )}
      {progress && <p className="text-stone-700 font-bold">⏳ {progress}…</p>}
      {message && <div className={`p-2.5 rounded-lg ${message.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-900'}`}><p>{message.text}</p>{message.text.includes('Tải lại app') && <button type="button" onClick={() => window.location.reload()} className="mt-2 px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold cursor-pointer">Tải lại app</button>}</div>}
    </div>
  );
};
