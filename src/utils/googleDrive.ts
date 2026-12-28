// Google Drive OAuth và tải bản sao lưu theo đúng tiện ích của tác giả v1.3.0.
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GIS_SRC = 'https://accounts.google.com/gsi/client';
export const THU_MUC_DRIVE = 'Sao lưu gia phả';
export const googleClientId = ((import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '').trim();
export const coDrive = /\\.apps\\.googleusercontent\\.com$/.test(googleClientId);
interface TokenResponse { access_token?: string; error?: string; error_description?: string }
interface TokenClient { requestAccessToken: (o?: { prompt?: string }) => void }
interface GoogleOAuth2 { initTokenClient: (cfg: { client_id: string; scope: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type?: string; message?: string }) => void }) => TokenClient }
declare global { interface Window { google?: { accounts?: { oauth2?: GoogleOAuth2 } } } }
let napScript: Promise<void> | null = null;
function napGoogle(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (!napScript) napScript = new Promise<void>((resolve, reject) => {
    const s = document.createElement('script'); s.src = GIS_SRC; s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { napScript = null; reject(new Error('Không tải được phần đăng nhập Google (kiểm tra mạng).')); };
    document.head.appendChild(s);
  });
  return napScript;
}
export function napTruocGoogle(): void { if (coDrive) void napGoogle().catch(() => {}); }
export async function xinQuyenDrive(): Promise<string> {
  if (!coDrive) throw new Error('Bản cài này chưa có khóa đăng nhập Google (VITE_GOOGLE_CLIENT_ID).');
  await napGoogle();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) throw new Error('Không mở được đăng nhập Google.');
  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: googleClientId, scope: SCOPE,
      callback: (r) => r.access_token ? resolve(r.access_token) : reject(new Error(`Google từ chối: ${r.error_description || r.error || 'không rõ'}`)),
      error_callback: (e) => reject(new Error(e.type === 'popup_closed' ? 'Anh/chị đã đóng cửa sổ Google.' : e.type === 'popup_failed_to_open' ? 'Trình duyệt chặn cửa sổ Google: cho phép cửa sổ bật lên rồi bấm lại.' : `Đăng nhập Google lỗi: ${e.message || e.type || ''}`)),
    });
    client.requestAccessToken({ prompt: '' });
  });
}
async function goi(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, { ...init, headers: { ...(init.headers || {}), authorization: `Bearer ${token}` } });
  if (!res.ok) { const t = await res.text().catch(() => ''); throw new Error(`Drive trả lỗi ${res.status}: ${t.slice(0, 200)}`); }
  return res;
}
export async function layThuMuc(token: string): Promise<string> {
  const q = encodeURIComponent(`name = '${THU_MUC_DRIVE}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`);
  const r = await goi(token, `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&spaces=drive`);
  const { files } = await r.json() as { files?: { id: string }[] };
  if (files?.length) return files[0].id;
  const c = await goi(token, 'https://www.googleapis.com/drive/v3/files?fields=id', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: THU_MUC_DRIVE, mimeType: 'application/vnd.google-apps.folder' }) });
  return (await c.json() as { id: string }).id;
}
export interface FileDrive { id: string; name: string; size: number; sha256: string | null; link: string }
export async function taiLenDrive(token: string, folder: string, name: string, bytes: Uint8Array): Promise<FileDrive> {
  const start = await goi(token, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', {
    method: 'POST', headers: { 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-type': 'application/zip', 'x-upload-content-length': String(bytes.length) },
    body: JSON.stringify({ name, parents: [folder], mimeType: 'application/zip' }),
  });
  const location = start.headers.get('location'); if (!location) throw new Error('Drive không trả địa chỉ tải lên.');
  const uploaded = await goi(token, location, { method: 'PUT', headers: { 'content-type': 'application/zip' }, body: bytes as BodyInit });
  const { id } = await uploaded.json() as { id: string };
  let meta: { name: string; size?: string; sha256Checksum?: string; webViewLink?: string } = { name };
  for (let i = 0; i < 4; i++) {
    const response = await goi(token, `https://www.googleapis.com/drive/v3/files/${id}?fields=name,size,sha256Checksum,webViewLink`);
    meta = await response.json();
    if (meta.sha256Checksum) break;
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  return { id, name: meta.name, size: Number(meta.size ?? 0), sha256: meta.sha256Checksum ?? null, link: meta.webViewLink ?? '' };
}
