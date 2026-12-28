import { unzipSync, strFromU8 } from 'fflate';
import { createHoLeZipBackup, validateHoLeBackup, type HoLeZipBackup } from '../src/utils/saoLuuZipHoLe';

let passed = 0;
let failed = 0;
function check(name: string, ok: boolean) {
  if (ok) passed++;
  else { failed++; console.error(`KHÔNG ĐẠT: ${name}`); }
}
const bytes = new Uint8Array([1, 2, 3, 4]);
const backup: HoLeZipBackup = {
  format: 'gia-pha-ho-le-zip',
  format_version: 1,
  created_at: '2026-12-28T08:00:00Z',
  project_ref: 'fdagqsofhovegsbraxop',
  tables: {
    members: { so_dong: 1, md5: '0123456789abcdef0123456789abcdef', rows: [{ id: 'D1_001', ho_ten: 'HỌ LÊ' }] },
    pending_requests: { so_dong: 0, md5: '0123456789abcdef0123456789abcdef', rows: [] },
  },
  storage_objects: [{ path: 'avatars/D1_001/a.jpg', size: bytes.length, mimetype: 'image/jpeg' }],
};
check('backup đúng project hợp lệ', validateHoLeBackup(backup).length === 0);
check('từ chối project khác', validateHoLeBackup({ ...backup, project_ref: 'other' }).length > 0);
check('từ chối đường dẫn traversal', validateHoLeBackup({ ...backup, storage_objects: [{ path: '../secret', size: 1, mimetype: '' }] }).length > 0);
check('từ chối số dòng sai', validateHoLeBackup({ ...backup, tables: { members: { ...backup.tables.members, so_dong: 2 } } }).length > 0);

const fake = {
  rpc: async (name: string) => name === 'sao_luu_zip_ho_le' ? { data: backup, error: null } : { data: null, error: { message: 'unknown rpc' } },
  storage: { from: (bucket: string) => ({
    download: async (path: string) => bucket === 'gia-pha-media' && path === 'avatars/D1_001/a.jpg'
      ? { data: new Blob([bytes], { type: 'image/jpeg' }), error: null }
      : { data: null, error: { message: 'not found' } },
  }) },
} as never;
const result = await createHoLeZipBackup(fake);
const files = unzipSync(result.bytes);
check('ZIP có backup.json và tài liệu', Boolean(files['backup.json'] && files['DOC-TRUOC.txt']));
check('ZIP có đầy đủ ảnh', files['media/avatars/D1_001/a.jpg']?.length === 4);
check('manifest ảnh có sha256', strFromU8(files['media/manifest.json']).includes('"sha256"'));
check('đếm thành viên và ảnh', result.people === 1 && result.mediaCount === 1);
console.log(`test-sao-luu-zip-ho-le: ${passed} đạt, ${failed} không đạt`);
if (failed) process.exit(1);
