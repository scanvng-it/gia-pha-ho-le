import { unzipSync, strFromU8 } from 'fflate';
import { createHoLeZipBackup, readHoLeBackupZip, restoreHoLeBackup, validateHoLeBackup, HO_LE_TABLES, type HoLeZipBackup } from '../src/utils/saoLuuZipHoLe';

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean) { if (ok) passed++; else { failed++; console.error(`KHÔNG ĐẠT: ${name}`); } }
const mediaBytes = new Uint8Array([1, 2, 3, 4]);
const rows = Object.fromEntries(HO_LE_TABLES.map((name) => [name, name === 'members' ? [{ id: 'D1_001', ho_ten: 'HỌ LÊ', vai_tro: 'xuat_dinh', doi: 1, thu_tu: 1, id_bo: '', id_me: '', id_chong: '', nam_sinh: 1900, ngay_mat: '', ngay_gio_am: '', ghi_chu: '' }] : []]));
const checks = Object.fromEntries(HO_LE_TABLES.map((name) => [name, { so_dong: name === 'members' ? 1 : 0, md5: '0123456789abcdef0123456789abcdef' }]));
const backup: HoLeZipBackup = {
  loai: 'sao-luu-gia-pha', phien_ban: 2, luc: '2026-12-28T08:00:00Z', nguon: 'fdagqsofhovegsbraxop',
  kiem: { bang: checks, anh: [{ ten: 'avatars/D1_001/a.jpg', byte: 4 }], tai_khoan: { admin: 1 } },
  tai_khoan: [{ email: 'admin@example.invalid', vai_tro: 'admin' }],
  du_lieu: rows,
};
check('định dạng JSON tác giả và đủ 19 bảng hợp lệ', validateHoLeBackup(backup).length === 0);
check('từ chối project khác', validateHoLeBackup({ ...backup, nguon: 'other' }).length > 0);
check('từ chối đường dẫn traversal', validateHoLeBackup({ ...backup, kiem: { ...backup.kiem, anh: [{ ten: '../secret', byte: 1 }] } }).length > 0);
check('từ chối số dòng sai', validateHoLeBackup({ ...backup, du_lieu: { ...backup.du_lieu, members: [] } }).length > 0);
const fake = {
  rpc: async (name: string) => name === 'sao_luu_zip_ho_le' ? { data: backup, error: null } : { data: null, error: { message: 'unknown rpc' } },
  storage: { from: (bucket: string) => ({ download: async (path: string) => bucket === 'gia-pha-media' && path === 'avatars/D1_001/a.jpg'
    ? { data: new Blob([mediaBytes], { type: 'image/jpeg' }), error: null } : { data: null, error: { message: 'not found' } } }) },
} as never;
const result = await createHoLeZipBackup(fake);
const files = unzipSync(result.bytes);
const jsonName = Object.keys(files).find((name) => /^sao-luu-.*\.json$/.test(name));
const checkName = Object.keys(files).find((name) => /^kiem-.*\.json$/.test(name));
const csvName = Object.keys(files).find((name) => /^gia-pha-.*\.csv$/.test(name));
check('ZIP có 5 file gốc và thư mục ảnh đúng tác giả', Boolean(jsonName && checkName && files['sha256.txt'] && csvName && files['DOC-TRUOC.txt'] && files['anh/danh-sach-anh.tsv']));
check('ZIP có ảnh trong thư mục anh/', files['anh/avatars/D1_001/a.jpg']?.length === 4);
check('CSV theo mẫu 17 cột', csvName ? strFromU8(files[csvName]).includes('Mã người (tự sinh)') : false);
check('kiểm kê ảnh có SHA-256', strFromU8(files['anh/danh-sach-anh.tsv']).includes('sha256'));
check('đếm thành viên và ảnh', result.people === 1 && result.mediaCount === 1);
const parsed = await readHoLeBackupZip(result.bytes);
check('đọc lại ZIP kiểm tra được đủ 19 bảng và ảnh', parsed.backup.du_lieu.members.length === 1 && parsed.media.length === 1);
const altered = { ...files, 'sha256.txt': new TextEncoder().encode('0000  fake.json') };
let rejected = false;
try { await readHoLeBackupZip((await import('fflate')).zipSync(altered)); } catch { rejected = true; }
check('từ chối ZIP sai SHA-256', rejected);
let restoreRpc = '';
let uploadedPath = '';
const restoreClient = {
  rpc: async (name: string, args: Record<string, unknown>) => { restoreRpc = name; return { data: { restored: { members: 1 } }, error: null }; },
  storage: { from: () => ({ upload: async (path: string) => { uploadedPath = path; return { error: null }; } }) },
} as never;
const restored = await restoreHoLeBackup(restoreClient, parsed, 'GHI DE 57');
check('gọi RPC khôi phục đúng tên và tải ảnh sau giao dịch', restoreRpc === 'khoi_phuc_zip_ho_le' && uploadedPath === 'avatars/D1_001/a.jpg' && restored.mediaUploaded === 1);
console.log(`test-sao-luu-zip-ho-le: ${passed} đạt, ${failed} không đạt`);
if (failed) process.exit(1);
