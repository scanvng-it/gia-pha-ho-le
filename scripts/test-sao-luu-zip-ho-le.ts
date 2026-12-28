import { unzipSync, strFromU8 } from 'fflate';
import { createHoLeZipBackup, readHoLeBackupZip, validateHoLeBackup, HO_LE_TABLES, type HoLeZipBackup } from '../src/utils/saoLuuZipHoLe';

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean) {
  if (ok) passed++;
  else { failed++; console.error(`KHÔNG ĐẠT: ${name}`); }
}
const mediaBytes = new Uint8Array([1, 2, 3, 4]);
const backup: HoLeZipBackup = {
  format: 'gia-pha-ho-le-zip',
  format_version: 1,
  created_at: '2026-12-28T08:00:00Z',
  project_ref: 'fdagqsofhovegsbraxop',
  tables: Object.fromEntries(HO_LE_TABLES.map((name) => [name, { so_dong: name === 'members' ? 1 : 0, md5: '0123456789abcdef0123456789abcdef', rows: name === 'members' ? [{ id: 'D1_001', ho_ten: 'HỌ LÊ', vai_tro: 'xuat_dinh', doi: 1, thu_tu: 1, id_bo: '', id_me: '', id_chong: '', nam_sinh: 1900, ngay_mat: '', ngay_gio_am: '', ghi_chu: '' }] : [] }])),
  storage_objects: [{ path: 'avatars/D1_001/a.jpg', size: mediaBytes.length, mimetype: 'image/jpeg' }],
};
check('backup đúng project hợp lệ', validateHoLeBackup(backup).length === 0);
check('từ chối project khác', validateHoLeBackup({ ...backup, project_ref: 'other' }).length > 0);
check('từ chối đường dẫn traversal', validateHoLeBackup({ ...backup, storage_objects: [{ path: '../secret', size: 1, mimetype: '' }] }).length > 0);
check('từ chối số dòng sai', validateHoLeBackup({ ...backup, tables: { members: { ...backup.tables.members, so_dong: 2 } } }).length > 0);

const fake = {
  rpc: async (name: string) => name === 'sao_luu_zip_ho_le' ? { data: backup, error: null } : { data: null, error: { message: 'unknown rpc' } },
  storage: { from: (bucket: string) => ({
    download: async (path: string) => bucket === 'gia-pha-media' && path === 'avatars/D1_001/a.jpg'
      ? { data: new Blob([mediaBytes], { type: 'image/jpeg' }), error: null }
      : { data: null, error: { message: 'not found' } },
  }) },
} as never;
const result = await createHoLeZipBackup(fake);
const files = unzipSync(result.bytes);
const jsonName = Object.keys(files).find((name) => /^sao-luu-.*\\.json$/.test(name));
const checkName = Object.keys(files).find((name) => /^kiem-.*\\.json$/.test(name));
const csvName = Object.keys(files).find((name) => /^gia-pha-.*\\.csv$/.test(name));
check('ZIP có đúng bộ file chính của tác giả', Boolean(jsonName && checkName && files['sha256.txt'] && csvName && files['DOC-TRUOC.txt']));
check('ZIP có thư mục anh và manifest TSV', Boolean(files['anh/danh-sach-anh.tsv']));
check('ZIP có đúng ảnh trong anh/', files['anh/avatars/D1_001/a.jpg']?.length === 4);
check('CSV có tiêu đề 17 cột', csvName ? strFromU8(files[csvName]).includes('Mã người (tự sinh)') : false);
check('manifest ảnh có SHA-256', strFromU8(files['anh/danh-sach-anh.tsv']).includes('sha256'));
check('đếm thành viên và ảnh', result.people === 1 && result.mediaCount === 1);
const parsed = await readHoLeBackupZip(result.bytes);
check('đọc lại ZIP xác minh được dữ liệu và ảnh', parsed.backup.tables.members.so_dong === 1 && parsed.media.length === 1);
const tampered = { ...files, 'sha256.txt': new TextEncoder().encode('0000  fake.json') };
let rejected = false;
try { await readHoLeBackupZip((await import('fflate')).zipSync(tampered)); } catch { rejected = true; }
check('từ chối ZIP sai SHA-256', rejected);
console.log(`test-sao-luu-zip-ho-le: ${passed} đạt, ${failed} không đạt`);
if (failed) process.exit(1);
