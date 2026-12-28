import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Member } from '../types/genealogy';
import { BRANCH_HEADERS, branchRowValues, collectAllMembers } from './excelBranchExport';

export const HO_LE_MEDIA_BUCKET = 'gia-pha-media';
export const DANH_SACH_ANH = 'danh-sach-anh.tsv';
export const HO_LE_TABLES = ['members','member_editor_identities','pending_requests','app_settings','print_editions','member_media','member_stories','member_changes','exports','member_confirmations','device_notifications','member_story_proposals','family_chat_messages','announcement_read_receipts','admin_contact_settings','member_login_events','member_app_open_events','member_real_name_change_requests','member_editor_identity_change_requests'] as const;
export interface HoLeStorageObject { path: string; size: number; mimetype: string }
export interface HoLeZipBackup {
  format: 'gia-pha-ho-le-zip';
  format_version: 1;
  created_at: string;
  project_ref: string;
  tables: Record<string, { so_dong: number; md5: string; rows: Record<string, unknown>[] }>;
  storage_objects: HoLeStorageObject[];
  notes?: string[];
}
export interface HoLeZipResult { bytes: Uint8Array; fileName: string; people: number; mediaCount: number; sha256: string }
export interface HoLeBackupMedia { path: string; bytes: Uint8Array; mimetype: string }
export interface HoLeParsedBackup { backup: HoLeZipBackup; media: HoLeBackupMedia[]; jsonName: string; hasMediaManifest: boolean }

const safePath = (p: string) => Boolean(p) && !p.startsWith('/') && !p.split('/').some((part) => !part || part === '.' || part === '..') && !p.includes('\\');

export async function sha256Hex(bytes: Uint8Array | string): Promise<string> {
  const data = typeof bytes === 'string' ? strToU8(bytes) : bytes;
  const digest = await crypto.subtle.digest('SHA-256', data as BufferSource);
  return [...new Uint8Array(digest)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function validateHoLeBackup(value: unknown, expectedProject = 'fdagqsofhovegsbraxop'): string[] {
  const b = value as HoLeZipBackup | null;
  if (!b || b.format !== 'gia-pha-ho-le-zip' || b.format_version !== 1) return ['File không đúng định dạng sao lưu Gia Phả Họ Lê.'];
  if (b.project_ref !== expectedProject) return ['Bản sao lưu không thuộc đúng project Gia Phả Họ Lê.'];
  if (!b.tables || !Array.isArray(b.storage_objects)) return ['File thiếu dữ liệu bảng hoặc danh sách ảnh.'];
  const errors: string[] = [];
  for (const name of HO_LE_TABLES) if (!b.tables[name]) errors.push(`File thiếu bảng ${name}.`);
  for (const [name, table] of Object.entries(b.tables)) {
    if (!Array.isArray(table.rows) || table.rows.length !== Number(table.so_dong)) errors.push(`Bảng ${name} thiếu dòng hoặc sai số dòng.`);
    if (!/^[a-f0-9]{32}$/i.test(String(table.md5))) errors.push(`Bảng ${name} thiếu mã kiểm hợp lệ.`);
  }
  for (const item of b.storage_objects) if (!safePath(item.path) || !Number.isFinite(item.size) || item.size < 0) errors.push('Danh sách media có đường dẫn hoặc dung lượng không hợp lệ.');
  return errors;
}

function csvCell(value: string | number): string {
  const s = String(value ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function createSimpleCsv(rows: Record<string, unknown>[]): string {
  const members = rows as unknown as Member[];
  const selection = collectAllMembers(members);
  const inBranch = new Map(selection.members.map((m) => [m.id, m]));
  const lines = [BRANCH_HEADERS.map(csvCell).join(',')];
  for (const member of selection.members) lines.push(branchRowValues(member, inBranch).map(csvCell).join(','));
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

function readme(backup: HoLeZipBackup, jsonName: string, csvName: string, mediaCount: number): string {
  return [
    'BẢN SAO LƯU APP GIA PHẢ HỌ LÊ',
    `Lấy lúc (giờ quốc tế UTC): ${backup.created_at}`,
    `Nguồn: ${backup.project_ref}`,
    `Số người: ${backup.tables.members?.so_dong ?? 0}. Ảnh: ${mediaCount} file.`,
    '',
    'Trong file nén này:',
    `- ${jsonName}: toàn bộ dữ liệu ứng dụng. Đây là file dùng để KHÔI PHỤC.`,
    '  Không sửa file này: sửa một chữ là app từ chối khôi phục.',
    `- ${csvName}: danh sách người mở bằng Excel theo mẫu đơn giản 17 cột.`,
    '  Đây là bản phụ để đọc/nhập Excel; không thay thế bản JSON đầy đủ.',
    '- anh/: ảnh và tư liệu; anh/danh-sach-anh.tsv ghi dung lượng và mã SHA-256 từng tệp.',
    '- kiem-...json, sha256.txt: thông tin kiểm tra tính toàn vẹn.',
    '',
    'File không chứa mật khẩu hoặc tài khoản Supabase Auth. Có thể chứa email, số điện thoại, địa chỉ và dữ liệu riêng tư của gia đình.',
    'Chỉ lưu ở nơi riêng tư, không gửi lên nhóm chat, không chia sẻ công khai.',
    '',
    'Khôi phục: đăng nhập Admin → Xuất nhập file dữ liệu → Khôi phục từ bản sao lưu → chọn nguyên file .zip này.',
  ].join('\r\n');
}

export async function createHoLeZipBackup(
  client: SupabaseClient,
  onProgress: (message: string) => void = () => {},
): Promise<HoLeZipResult> {
  onProgress('Đang lấy dữ liệu gia phả');
  const { data, error } = await client.rpc('sao_luu_zip_ho_le');
  if (error) {
    if (/function .*sao_luu_zip_ho_le|schema cache/i.test(error.message)) throw new Error('Cơ sở dữ liệu chưa được bật chức năng sao lưu ZIP. Chưa có dữ liệu nào bị thay đổi.');
    throw new Error(`Không lấy được dữ liệu sao lưu: ${error.message}`);
  }
  const backup = data as HoLeZipBackup;
  const issues = validateHoLeBackup(backup);
  if (issues.length) throw new Error(issues.join(' '));

  const media: HoLeBackupMedia[] = [];
  for (let i = 0; i < backup.storage_objects.length; i++) {
    const item = backup.storage_objects[i];
    onProgress(`Đang tải ảnh và tư liệu ${i + 1}/${backup.storage_objects.length}`);
    const { data: blob, error: downloadError } = await client.storage.from(HO_LE_MEDIA_BUCKET).download(item.path);
    if (downloadError || !blob) throw new Error(`Không tải được media ${item.path}: ${downloadError?.message ?? 'không có dữ liệu'}. ZIP chưa được tạo.`);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (bytes.length !== item.size) throw new Error(`Dung lượng media ${item.path} không khớp. ZIP chưa được tạo.`);
    media.push({ path: item.path, bytes, mimetype: item.mimetype || blob.type || '' });
  }

  onProgress('Đang đóng gói theo định dạng của tác giả');
  const date = new Date(backup.created_at);
  const day = Number.isNaN(date.getTime()) ? new Date().toISOString().slice(0, 10) : date.toISOString().slice(0, 10);
  const time = Number.isNaN(date.getTime()) ? '0000' : date.toISOString().slice(11, 16).replace(':', '');
  const jsonName = `sao-luu-${backup.project_ref}-${day}.json`;
  const checkName = `kiem-${backup.project_ref}-${day}.json`;
  const csvName = `gia-pha-${day}.csv`;
  const jsonText = JSON.stringify(backup);
  const checks = {
    bang: Object.fromEntries(Object.entries(backup.tables).map(([name, table]) => [name, { so_dong: table.so_dong, md5: table.md5 }])),
    anh: backup.storage_objects.map((item) => ({ ten: item.path, byte: item.size })),
  };
  const files: Zippable = {
    [jsonName]: [strToU8(jsonText), { level: 6 }],
    [checkName]: [strToU8(JSON.stringify(checks, null, 1)), { level: 6 }],
    'sha256.txt': [strToU8(`${await sha256Hex(jsonText)}  ${jsonName}\n`), { level: 0 }],
    [csvName]: [strToU8(createSimpleCsv(backup.tables.members?.rows ?? [])), { level: 6 }],
    'DOC-TRUOC.txt': [strToU8(readme(backup, jsonName, csvName, media.length)), { level: 6 }],
  };
  const tsv = ['duong_dan\tbyte\tsha256\tloai'];
  for (const item of media) {
    files[`anh/${item.path}`] = [item.bytes, { level: 0 }];
    tsv.push(`${item.path}\t${item.bytes.length}\t${await sha256Hex(item.bytes)}\t${item.mimetype}`);
  }
  files[`anh/${DANH_SACH_ANH}`] = [strToU8(tsv.join('\n') + '\n'), { level: 6 }];
  onProgress('Đang hoàn tất file ZIP');
  const bytes = zipSync(files);
  return { bytes, fileName: `sao-luu-gia-pha-${backup.project_ref}-${day}-${time}.zip`, people: backup.tables.members?.so_dong ?? 0, mediaCount: media.length, sha256: await sha256Hex(bytes) };
}

export function downloadHoLeZip(bytes: Uint8Array, fileName: string): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/zip' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Đọc nguyên file ZIP theo cấu trúc tác giả: sao-luu/kiem/sha256/CSV/DOC/anh. */
export async function readHoLeBackupZip(bytes: Uint8Array): Promise<HoLeParsedBackup> {
  let files: Record<string, Uint8Array>;
  try { files = unzipSync(bytes); } catch { throw new Error('File nén hỏng hoặc không phải ZIP sao lưu.'); }
  const jsonName = Object.keys(files).find((name) => /(^|\/)sao-luu-[^/]+\.json$/.test(name));
  if (!jsonName) throw new Error('Trong ZIP không có file sao-luu-....json theo cấu trúc tác giả.');
  const root = jsonName.slice(0, jsonName.lastIndexOf('/') + 1);
  const checkName = Object.keys(files).find((name) => name.startsWith(root) && /(^|\\/)kiem-[^/]+\\.json$/.test(name));
  const csvName = Object.keys(files).find((name) => name.startsWith(root) && /(^|\\/)gia-pha-[^/]+\\.csv$/.test(name));
  if (!checkName || !csvName || !files[`${root}DOC-TRUOC.txt`]) throw new Error('ZIP thiếu kiem-...json, CSV hoặc DOC-TRUOC.txt theo cấu trúc tác giả.');
  const jsonBytes = files[jsonName];
  const shaFile = files[`${root}sha256.txt`];
  if (!shaFile) throw new Error('ZIP thiếu sha256.txt.');
  const shaLine = strFromU8(shaFile).trim().split(/\s+/);
  if (shaLine[0] !== await sha256Hex(jsonBytes)) throw new Error('Mã SHA-256 của file dữ liệu không khớp; ZIP đã bị sửa hoặc hỏng.');
  let backup: HoLeZipBackup;
  try { backup = JSON.parse(strFromU8(jsonBytes)) as HoLeZipBackup; } catch { throw new Error('File JSON dữ liệu trong ZIP bị hỏng.'); }
  const issues = validateHoLeBackup(backup);
  if (issues.length) throw new Error(issues.join(' '));
  let checkData: { bang?: Record<string, { so_dong: number; md5: string }>; anh?: { ten: string; byte: number }[] };
  try { checkData = JSON.parse(strFromU8(files[checkName])) as typeof checkData; } catch { throw new Error('File kiem-...json bị hỏng.'); }
  for (const tableName of HO_LE_TABLES) {
    const expected = checkData.bang?.[tableName];
    const actual = backup.tables[tableName];
    if (!expected || expected.so_dong !== actual.so_dong || expected.md5 !== actual.md5) throw new Error(`File kiểm tra không khớp bảng ${tableName}.`);
  }
  const manifest = files[`${root}anh/${DANH_SACH_ANH}`];
  if (!manifest) throw new Error('ZIP thiếu anh/danh-sach-anh.tsv.');
  const lines = strFromU8(manifest).trim().split(/\r?\n/);
  const media: HoLeBackupMedia[] = [];
  const declared = new Set<string>();
  for (const line of lines.slice(1)) {
    if (!line.trim()) continue;
    const [path, byteText, hash, mimetype = ''] = line.split('\t');
    if (!safePath(path) || declared.has(path)) throw new Error(`Đường dẫn media không hợp lệ hoặc trùng: ${path}.`);
    declared.add(path);
    const content = files[`${root}anh/${path}`];
    if (!content) throw new Error(`ZIP thiếu ảnh/tư liệu: ${path}.`);
    if (content.length !== Number(byteText) || await sha256Hex(content) !== hash) throw new Error(`Ảnh/tư liệu sai dung lượng hoặc SHA-256: ${path}.`);
    media.push({ path, bytes: content, mimetype });
  }
  if (media.length !== backup.storage_objects.length) throw new Error('Số ảnh trong ZIP không khớp danh sách dữ liệu.');
  for (const item of backup.storage_objects) if (!declared.has(item.path)) throw new Error(`ZIP thiếu media theo dữ liệu: ${item.path}.`);
  return { backup, media, jsonName, hasMediaManifest: true };
}


export async function demNguoiHienCo(client: SupabaseClient): Promise<number> {
  const { count, error } = await client.from('members').select('id', { count: 'exact', head: true });
  if (error) throw new Error(`Không đếm được số người hiện có: ${error.message}`);
  return count ?? 0;
}

export interface HoLeRestoreResult {
  restored: Record<string, number>;
  mediaUploaded: number;
  mediaErrors: string[];
}

/** Khôi phục snapshot 19 bảng trong một RPC transaction, sau đó đẩy ảnh như luồng của tác giả. */
export async function restoreHoLeBackup(
  client: SupabaseClient,
  parsed: HoLeParsedBackup,
  confirmation: string,
  onProgress: (message: string) => void = () => {},
): Promise<HoLeRestoreResult> {
  onProgress('Đang khôi phục dữ liệu gia phả');
  const { data, error } = await client.rpc('khoi_phuc_zip_ho_le', {
    p_backup: parsed.backup,
    p_xac_nhan: confirmation,
  });
  if (error) {
    const message = error.message || 'Không rõ nguyên nhân';
    if (/function .*khoi_phuc_zip_ho_le|schema cache/i.test(message)) {
      throw new Error('Database chưa có hàm khôi phục ZIP. Migration cần được Admin cho phép áp dụng trước khi khôi phục.');
    }
    throw new Error(`Khôi phục dữ liệu bị hủy; giao dịch database đã được rollback. Lý do: ${message}`);
  }
  const result = data as { restored?: Record<string, number> };
  const mediaErrors: string[] = [];
  let mediaUploaded = 0;
  for (let i = 0; i < parsed.media.length; i++) {
    const item = parsed.media[i];
    onProgress(`Đang phục hồi ảnh/tư liệu ${i + 1}/${parsed.media.length}`);
    const { error: uploadError } = await client.storage.from(HO_LE_MEDIA_BUCKET).upload(item.path, item.bytes, {
      upsert: true,
      contentType: item.mimetype || undefined,
      cacheControl: '31536000',
    });
    if (uploadError) mediaErrors.push(`${item.path}: ${uploadError.message}`);
    else mediaUploaded++;
  }
  return { restored: result?.restored ?? {}, mediaUploaded, mediaErrors };
}
