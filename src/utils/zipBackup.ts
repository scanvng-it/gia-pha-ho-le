// Sao lưu ZIP đầy đủ cho Gia Phả Họ Lê.
// Dữ liệu DB lấy qua RPC an toàn; media được tải từng tệp và đóng gói ở trình duyệt.
// Khôi phục chỉ gọi RPC sau khi đã xác thực ZIP, tải media lên và kiểm tra lại.
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Member } from '../types/genealogy';
import { BRANCH_HEADERS, branchRowValues, collectAllMembers } from './excelBranchExport';

export const ZIP_BACKUP_BUCKET = 'gia-pha-media';
export const ZIP_BACKUP_PROJECT_REF = 'fdagqsofhovegsbraxop';
export const ZIP_BACKUP_TABLES = [
  'members', 'member_editor_identities', 'pending_requests', 'app_settings',
  'print_editions', 'member_media', 'member_stories', 'member_changes',
  'exports', 'member_confirmations', 'device_notifications',
  'member_story_proposals', 'family_chat_messages', 'announcement_read_receipts',
  'admin_contact_settings', 'member_login_events', 'member_app_open_events',
  'member_real_name_change_requests', 'member_editor_identity_change_requests',
] as const;
type BackupTable = (typeof ZIP_BACKUP_TABLES)[number];

export interface ZipBackupTable {
  so_dong: number;
  md5: string;
  rows: Record<string, unknown>[];
}
export interface ZipBackupData {
  format: 'gia-pha-ho-le-zip';
  format_version: 1;
  created_at: string;
  project_ref: string;
  tables: Record<BackupTable, ZipBackupTable>;
  storage_objects: { path: string; size: number; mimetype?: string | null }[];
  notes?: string[];
}
export interface ZipMediaFile {
  path: string;
  bytes: Uint8Array;
  mime: string;
  sha256: string;
}
export interface ZipBackupPackage {
  bytes: Uint8Array;
  fileName: string;
  memberCount: number;
  mediaCount: number;
  data: ZipBackupData;
}
export interface ZipBackupRead {
  data: ZipBackupData;
  media: ZipMediaFile[];
  fileName: string;
}
export type ZipProgress = (label: string, done?: number, total?: number) => void;

export async function sha256Hex(data: Uint8Array | string): Promise<string> {
  const bytes = typeof data === 'string' ? strToU8(data) : data;
  const hash = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function validateBackupData(input: unknown): ZipBackupData {
  const b = input as ZipBackupData | null;
  if (!b || b.format !== 'gia-pha-ho-le-zip' || b.format_version !== 1) {
    throw new Error('File không đúng định dạng sao lưu Gia Phả Họ Lê.');
  }
  if (b.project_ref !== ZIP_BACKUP_PROJECT_REF) {
    throw new Error('Bản sao lưu không thuộc đúng project Supabase Gia Phả Họ Lê.');
  }
  if (!b.tables || !Array.isArray(b.storage_objects)) {
    throw new Error('File sao lưu thiếu danh sách bảng hoặc ảnh.');
  }
  for (const name of ZIP_BACKUP_TABLES) {
    const t = b.tables[name];
    if (!t || !Array.isArray(t.rows) || t.rows.length !== Number(t.so_dong) || !t.md5) {
      throw new Error(`Bảng ${name} thiếu dữ liệu hoặc sai số dòng trong file sao lưu.`);
    }
  }
  return b;
}

function simpleCsv(members: Member[]): string {
  const sel = collectAllMembers(members);
  const inside = new Map(sel.members.map((m) => [m.id, m]));
  const cell = (v: string | number) => {
    const x = String(v ?? '');
    return /[",\n\r]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x;
  };
  return '\uFEFF' + [
    BRANCH_HEADERS.map(cell).join(','),
    ...sel.members.map((m) => branchRowValues(m, inside).map(cell).join(',')),
  ].join('\r\n') + '\r\n';
}

function readManifest(text: string): { path: string; size: number; sha256: string; mime: string }[] {
  const lines = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  if (!lines.length || lines[0] !== 'path\tsize\tsha256\tmimetype') {
    throw new Error('Danh sách ảnh trong ZIP không đúng định dạng.');
  }
  return lines.slice(1).filter(Boolean).map((line) => {
    const [path, size, sha256, mime = ''] = line.split('\t');
    if (!path || !/^\d+$/.test(size) || !/^[a-f0-9]{64}$/i.test(sha256)) {
      throw new Error('Danh sách ảnh có dòng sai định dạng.');
    }
    return { path, size: Number(size), sha256, mime };
  });
}

export async function createZipBackup(
  sb: SupabaseClient,
  progress: ZipProgress = () => {},
): Promise<ZipBackupPackage> {
  progress('Đang lấy dữ liệu gia phả');
  const { data, error } = await sb.rpc('sao_luu_zip_ho_le');
  if (error) {
    if (/Could not find the function|schema cache|sao_luu_zip_ho_le.*does not exist/i.test(error.message)) {
      throw new Error('Database chưa có chức năng sao lưu ZIP. Chưa có dữ liệu nào bị thay đổi; cần Admin duyệt và chạy migration sao lưu trước.');
    }
    if (/Chi Admin/i.test(error.message)) throw new Error('Chỉ tài khoản Admin được sao lưu.');
    throw new Error(`Không lấy được dữ liệu: ${error.message}`);
  }
  const backup = validateBackupData(data);
  const media: ZipMediaFile[] = [];
  const mediaErrors: string[] = [];
  for (let i = 0; i < backup.storage_objects.length; i++) {
    const item = backup.storage_objects[i];
    progress('Đang tải ảnh và tệp media', i, backup.storage_objects.length);
    const { data: blob, error: downloadError } = await sb.storage.from(ZIP_BACKUP_BUCKET).download(item.path);
    if (downloadError || !blob) {
      mediaErrors.push(`${item.path}: ${downloadError?.message ?? 'không tải được'}`);
      continue;
    }
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (Number(item.size) !== bytes.length) {
      mediaErrors.push(`${item.path}: dung lượng ${bytes.length}, kho ghi ${item.size}`);
      continue;
    }
    media.push({ path: item.path, bytes, mime: blob.type || item.mimetype || '', sha256: await sha256Hex(bytes) });
  }
  if (mediaErrors.length) {
    throw new Error(`Sao lưu chưa đạt: lỗi tải ${mediaErrors.length}/${backup.storage_objects.length} tệp. ${mediaErrors.slice(0, 3).join('; ')}`);
  }

  progress('Đang đóng gói ZIP');
  const json = JSON.stringify(backup);
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}`;
  const manifest = [
    'path\tsize\tsha256\tmimetype',
    ...media.map((m) => `${m.path}\t${m.bytes.length}\t${m.sha256}\t${m.mime.replace(/[\t\r\n]/g, '')}`),
  ].join('\n') + '\n';
  const csv = simpleCsv(backup.tables.members.rows as unknown as Member[]);
  const readme = [
    'BẢN SAO LƯU ĐẦY ĐỦ — GIA PHẢ HỌ LÊ',
    `Thời điểm: ${backup.created_at}`,
    `Project Supabase: ${backup.project_ref}`,
    `Số người: ${backup.tables.members.so_dong}; số tệp media: ${media.length}`,
    '',
    'backup.json: toàn bộ dữ liệu các bảng ứng dụng; dùng để khôi phục, không chỉnh sửa.',
    'gia-pha.csv: bản đọc bằng Excel, không thay thế backup.json.',
    'media/: ảnh và tệp gốc; manifest.tsv có dung lượng và SHA-256 để kiểm tra.',
    'sha256.txt: mã kiểm của backup.json.',
    '',
    'Không chứa mật khẩu hoặc khóa API. File có thể chứa thông tin riêng tư của gia đình.',
    'Chỉ lưu ở nơi riêng tư của Admin, không gửi nhóm chat và không chia sẻ công khai.',
    'Khôi phục chỉ trên đúng project Supabase Gia Phả Họ Lê.',
  ].join('\r\n');
  const files: Zippable = {
    'backup.json': [strToU8(json), { level: 6 }],
    'sha256.txt': [strToU8(`${await sha256Hex(json)}  backup.json\n`), { level: 0 }],
    'manifest.tsv': [strToU8(manifest), { level: 6 }],
    'gia-pha.csv': [strToU8(csv), { level: 6 }],
    'DOC-TRUOC.txt': [strToU8(readme), { level: 6 }],
  };
  for (const item of media) files[`media/${item.path}`] = [item.bytes, { level: 0 }];
  return {
    bytes: zipSync(files),
    fileName: `sao-luu-gia-pha-ho-le-${date}-${time}.zip`,
    memberCount: backup.tables.members.so_dong,
    mediaCount: media.length,
    data: backup,
  };
}

export async function readZipBackup(fileName: string, bytes: Uint8Array): Promise<ZipBackupRead> {
  let files: Record<string, Uint8Array>;
  try { files = unzipSync(bytes); } catch { throw new Error('File ZIP hỏng hoặc không đọc được.'); }
  const jsonName = Object.keys(files).find((x) => /(^|\/)backup\.json$/.test(x));
  if (!jsonName) throw new Error('Trong ZIP không có backup.json.');
  const root = jsonName.slice(0, jsonName.lastIndexOf('/') + 1);
  const jsonText = strFromU8(files[jsonName]);
  const shaName = `${root}sha256.txt`;
  if (!files[shaName]) throw new Error('ZIP thiếu sha256.txt.');
  const expectedSha = strFromU8(files[shaName]).trim().split(/\s+/)[0];
  if (expectedSha !== await sha256Hex(jsonText)) throw new Error('SHA-256 backup.json không khớp; file có thể đã hỏng hoặc bị sửa.');
  let parsed: unknown;
  try { parsed = JSON.parse(jsonText); } catch { throw new Error('backup.json không phải JSON hợp lệ.'); }
  const backup = validateBackupData(parsed);
  const manifestName = `${root}manifest.tsv`;
  if (!files[manifestName]) throw new Error('ZIP thiếu manifest.tsv.');
  const manifest = readManifest(strFromU8(files[manifestName]));
  if (manifest.length !== backup.storage_objects.length) throw new Error('Số ảnh trong manifest không khớp danh sách media trong backup.');
  const expected = new Map(backup.storage_objects.map((x) => [x.path, Number(x.size)]));
  const media: ZipMediaFile[] = [];
  for (const item of manifest) {
    if (expected.get(item.path) !== item.size) throw new Error(`Dung lượng trong manifest không khớp: ${item.path}`);
    const path = `${root}media/${item.path}`;
    const data = files[path];
    if (!data) throw new Error(`ZIP thiếu tệp media: ${item.path}`);
    if (data.length !== item.size || await sha256Hex(data) !== item.sha256) {
      throw new Error(`Tệp media sai dung lượng hoặc SHA-256: ${item.path}`);
    }
    media.push({ path: item.path, bytes: data, mime: item.mime, sha256: item.sha256 });
  }
  return { data: backup, media, fileName };
}

export async function countCurrentMembers(sb: SupabaseClient): Promise<number> {
  const { count, error } = await sb.from('members').select('id', { count: 'exact', head: true });
  if (error) throw new Error(`Không đếm được số người hiện có: ${error.message}`);
  return count ?? 0;
}

async function rollbackMedia(
  sb: SupabaseClient,
  changed: string[],
  previous: ZipBackupRead | null,
): Promise<void> {
  const old = new Map((previous?.media ?? []).map((m) => [m.path, m]));
  for (const path of changed.reverse()) {
    const oldFile = old.get(path);
    if (oldFile) {
      await sb.storage.from(ZIP_BACKUP_BUCKET).upload(path, oldFile.bytes, {
        upsert: true, contentType: oldFile.mime || undefined, cacheControl: '31536000',
      });
    } else {
      await sb.storage.from(ZIP_BACKUP_BUCKET).remove([path]);
    }
  }
}

export async function restoreZipBackup(
  sb: SupabaseClient,
  archive: ZipBackupRead,
  confirmation: string,
  previous: ZipBackupRead | null,
  progress: ZipProgress = () => {},
): Promise<{ restored: Record<string, number>; mediaCount: number; previousMembers: number }> {
  const currentCount = await countCurrentMembers(sb);
  const required = currentCount > 0 ? `KHOI PHUC TOAN BO ${currentCount}` : '';
  if (required && confirmation.trim() !== required) throw new Error(`Cần gõ đúng câu xác nhận: ${required}`);
  const changed: string[] = [];
  try {
    for (let i = 0; i < archive.media.length; i++) {
      const item = archive.media[i];
      progress('Đang tải media vào kho', i, archive.media.length);
      const { error } = await sb.storage.from(ZIP_BACKUP_BUCKET).upload(item.path, item.bytes, {
        upsert: true, contentType: item.mime || undefined, cacheControl: '31536000',
      });
      if (error) throw new Error(`${item.path}: ${error.message}`);
      changed.push(item.path);
      const { data: checkBlob, error: checkError } = await sb.storage.from(ZIP_BACKUP_BUCKET).download(item.path);
      if (checkError || !checkBlob) throw new Error(`Không kiểm tra lại được ${item.path}: ${checkError?.message ?? 'không tải được'}`);
      const checkBytes = new Uint8Array(await checkBlob.arrayBuffer());
      if (checkBytes.length !== item.bytes.length || await sha256Hex(checkBytes) !== item.sha256) {
        throw new Error(`Media tải lên chưa khớp SHA-256: ${item.path}`);
      }
    }
    progress('Đang khôi phục dữ liệu trong giao dịch');
    const { data, error } = await sb.rpc('khoi_phuc_zip_ho_le', {
      p_backup: archive.data,
      p_xac_nhan: confirmation,
    });
    if (error) throw new Error(error.message);
    return {
      restored: (data as { restored: Record<string, number> }).restored,
      mediaCount: archive.media.length,
      previousMembers: currentCount,
    };
  } catch (error) {
    progress('Đang hoàn nguyên media cũ');
    await rollbackMedia(sb, changed, previous);
    const message = (error as Error).message;
    if (/Could not find the function|schema cache|khoi_phuc_zip_ho_le.*does not exist/i.test(message)) {
      throw new Error('Database chưa có chức năng khôi phục ZIP. Media cũ đã được hoàn nguyên; dữ liệu bảng chưa bị thay đổi. Cần Admin duyệt và chạy migration trước.');
    }
    throw new Error(`Khôi phục bị hủy: ${message}. Dữ liệu bảng hiện tại vẫn giữ nguyên.`);
  }
}

export function downloadZip(bytes: Uint8Array, fileName: string): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/zip' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
