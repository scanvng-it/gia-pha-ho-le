import { strFromU8, strToU8, zipSync, type Zippable } from 'fflate';
import type { SupabaseClient } from '@supabase/supabase-js';

export const HO_LE_MEDIA_BUCKET = 'gia-pha-media';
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

const safePath = (p: string) => Boolean(p) && !p.startsWith('/') && !p.split('/').some((part) => !part || part === '.' || part === '..') && !p.includes('\\');

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(digest)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function validateHoLeBackup(value: unknown, expectedProject = 'fdagqsofhovegsbraxop'): string[] {
  const b = value as HoLeZipBackup | null;
  if (!b || b.format !== 'gia-pha-ho-le-zip' || b.format_version !== 1) return ['File không đúng định dạng sao lưu Gia Phả Họ Lê.'];
  if (b.project_ref !== expectedProject) return ['Bản sao lưu không thuộc đúng project Gia Phả Họ Lê.'];
  if (!b.tables || !Array.isArray(b.storage_objects)) return ['File thiếu dữ liệu bảng hoặc danh sách ảnh.'];
  const errors: string[] = [];
  for (const [name, table] of Object.entries(b.tables)) {
    if (!Array.isArray(table.rows) || table.rows.length !== Number(table.so_dong)) errors.push(`Bảng ${name} thiếu dòng hoặc sai số dòng.`);
    if (!/^[a-f0-9]{32}$/i.test(String(table.md5))) errors.push(`Bảng ${name} thiếu mã kiểm hợp lệ.`);
  }
  for (const item of b.storage_objects) if (!safePath(item.path) || !Number.isFinite(item.size) || item.size < 0) errors.push('Danh sách media có đường dẫn hoặc dung lượng không hợp lệ.');
  return errors;
}

export async function createHoLeZipBackup(
  client: SupabaseClient,
  onProgress: (message: string) => void = () => {},
): Promise<HoLeZipResult> {
  onProgress('Đang lấy dữ liệu gia phả');
  const { data, error } = await client.rpc('sao_luu_zip_ho_le');
  if (error) {
    if (/function .*sao_luu_zip_ho_le|schema cache/i.test(error.message)) {
      throw new Error('Cơ sở dữ liệu chưa được bật chức năng sao lưu ZIP. Chưa có dữ liệu nào bị thay đổi.');
    }
    throw new Error(`Không lấy được dữ liệu sao lưu: ${error.message}`);
  }
  const backup = data as HoLeZipBackup;
  const issues = validateHoLeBackup(backup);
  if (issues.length) throw new Error(issues.join(' '));

  const files: Zippable = {
    'backup.json': [strToU8(JSON.stringify(backup)), { level: 6 }],
    'DOC-TRUOC.txt': [strToU8([
      'SAO LƯU ĐẦY ĐỦ GIA PHẢ HỌ LÊ',
      `Ngày tạo: ${backup.created_at}`,
      `Số thành viên: ${backup.tables.members?.so_dong ?? 0}`,
      `Số tệp media: ${backup.storage_objects.length}`,
      '',
      'File này chứa dữ liệu gia phả, nhật ký, đề xuất, thông tin thiết bị và các tệp ảnh/tư liệu.',
      'Không chứa mật khẩu hoặc tài khoản Supabase Auth.',
      'Có thể chứa thông tin cá nhân của thành viên. Chỉ lưu ở nơi riêng tư, không gửi nhóm chat.',
      'Chức năng khôi phục phải dùng đúng project Supabase nguồn.',
    ].join('\\r\\n')), { level: 6 }],
  };
  const mediaManifest: Array<{ path: string; size: number; sha256: string; mimetype: string }> = [];
  for (let i = 0; i < backup.storage_objects.length; i++) {
    const item = backup.storage_objects[i];
    onProgress(`Đang tải ảnh và tư liệu ${i + 1}/${backup.storage_objects.length}`);
    const { data: blob, error: downloadError } = await client.storage.from(HO_LE_MEDIA_BUCKET).download(item.path);
    if (downloadError || !blob) throw new Error(`Không tải được media ${item.path}: ${downloadError?.message ?? 'không có dữ liệu'}. ZIP chưa được tạo.`);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (bytes.length !== item.size) throw new Error(`Dung lượng media ${item.path} không khớp. ZIP chưa được tạo.`);
    files[`media/${item.path}`] = [bytes, { level: 0 }];
    mediaManifest.push({ path: item.path, size: bytes.length, sha256: await sha256Hex(bytes), mimetype: item.mimetype || blob.type || '' });
  }
  files['media/manifest.json'] = [strToU8(JSON.stringify(mediaManifest, null, 2)), { level: 6 }];
  onProgress('Đang đóng gói và kiểm tra ZIP');
  const bytes = zipSync(files);
  const sha256 = await sha256Hex(bytes);
  const date = new Date(backup.created_at);
  const stamp = Number.isNaN(date.getTime()) ? new Date().toISOString().slice(0, 10) : date.toISOString().slice(0, 10);
  return {
    bytes,
    fileName: `sao-luu-gia-pha-ho-le-${stamp}.zip`,
    people: backup.tables.members?.so_dong ?? 0,
    mediaCount: mediaManifest.length,
    sha256,
  };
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

export function readHoLeBackupJson(bytes: Uint8Array): HoLeZipBackup {
  const parsed = JSON.parse(strFromU8(bytes)) as HoLeZipBackup;
  const issues = validateHoLeBackup(parsed);
  if (issues.length) throw new Error(issues.join(' '));
  return parsed;
}
