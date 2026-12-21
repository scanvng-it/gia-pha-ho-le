import { deviceIdentity, getDeviceTokenHash, supabase } from '../lib/supabase';

/**
 * Bản Nâng cấp: nén ảnh phía trình duyệt + tải file lên Supabase Storage
 * bucket riêng tư `gia-pha-media` (link ký hạn 6 giờ). Mọi hàm đều ném lỗi có thông điệp tiếng
 * Việt khi chưa nối Supabase / bucket chưa tồn tại — nơi gọi phải bắt lỗi và
 * suy giảm nhẹ nhàng (ẩn tính năng), không làm crash app.
 */
export const MEDIA_BUCKET = 'gia-pha-media';

/**
 * Thu nhỏ ảnh xuống tối đa `maxSize` px (cạnh dài nhất) và nén JPEG.
 * Ảnh đại diện dùng 512px, ảnh tư liệu dùng 1600px.
 */
export async function compressImage(file: File, maxSize: number, quality = 0.85): Promise<Blob> {
  const bitmap = await loadBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
  // Nền trắng cho ảnh PNG trong suốt (JPEG không có kênh alpha).
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  if ('close' in bitmap) bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', quality),
  );
  if (!blob) throw new Error('Không nén được ảnh. Vui lòng thử ảnh khác.');
  return blob;
}

async function loadBitmap(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file);
    } catch {
      // Một số định dạng (HEIC trên vài trình duyệt) createImageBitmap không đọc
      // được — thử qua thẻ <img> trước khi báo lỗi.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không đọc được file ảnh này.'));
      el.src = url;
    });
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function extForBlob(blob: Blob, fallback: string): string {
  const type = blob.type || '';
  if (type.includes('jpeg') || type.includes('jpg')) return 'jpg';
  if (type.includes('png')) return 'png';
  if (type.includes('webp')) return 'webp';
  if (type.includes('webm')) return 'webm';
  if (type.includes('mp4') || type.includes('m4a')) return 'm4a';
  if (type.includes('mpeg') || type.includes('mp3')) return 'mp3';
  if (type.includes('ogg')) return 'ogg';
  if (type.includes('wav')) return 'wav';
  return fallback;
}

/**
 * Tải 1 file (ảnh đã nén / audio) lên bucket riêng tư, trả về đường dẫn file.
 * Ảnh đại diện: `avatars/<memberId>/avatar-<timestamp>-<ngẫu nhiên>.<ext>`
 * — policy Storage chỉ cho Thành viên tải vào thư mục `avatars/`
 * ((storage.foldername(name))[1] = 'avatars'), nên avatar bắt buộc nằm
 * dưới tiền tố này. Ảnh tư liệu/audio (chỉ Admin tải):
 * `<memberId>/<kind>-<timestamp>-<ngẫu nhiên>.<ext>`.
 * Tên file kèm thời gian + ngẫu nhiên để không ghi đè file cũ.
 * Hàm đọc link ký (signedMediaUrl/resolveMediaUrls) nhận đường dẫn thuần
 * nên chạy nguyên với đường dẫn avatar mới.
 */
export async function uploadMediaFile(
  memberId: string,
  kind: 'avatar' | 'photo' | 'audio' | 'mo',
  blob: Blob,
): Promise<string> {
  if (!supabase) throw new Error('Chưa nối Supabase nên chưa tải được file.');
  const ext = extForBlob(blob, kind === 'audio' ? 'webm' : 'jpg');
  const fileName = `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  // Lệnh 013: ảnh mộ nằm dưới mo/ — policy cho Thành viên tải vào thư mục này.
  const path =
    kind === 'avatar'
      ? `avatars/${memberId}/${fileName}`
      : kind === 'mo'
        ? `mo/${memberId}/${fileName}`
        : `${memberId}/${fileName}`;
  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, blob, {
    contentType: blob.type || (kind === 'audio' ? 'audio/webm' : 'image/jpeg'),
    cacheControl: '31536000',
    upsert: false,
  });
  if (error) {
    throw new Error(
      `Không tải được file lên kho lưu trữ: ${error.message}. ` +
        'Nếu là lần đầu tải ảnh, Admin cần chạy lại supabase/schema.sql để tạo kho ảnh gia-pha-media.',
    );
  }
  // Bucket riêng tư: lưu đường dẫn file vào DB, hiển thị bằng link ký.
  return path;
}

/** Thành viên chỉ tải ghi âm vào thư mục đề xuất riêng của đúng thiết bị gửi. */
export async function uploadStoryProposalAudio(memberId: string, blob: Blob): Promise<string> {
  if (!supabase) throw new Error('Chưa nối Supabase nên chưa tải được file ghi âm.');
  const ext = extForBlob(blob, 'webm');
  const fileName = `audio-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const tokenHash = await getDeviceTokenHash();
  const path = `story-proposals/${deviceIdentity.id}/${tokenHash}/${memberId}/${fileName}`;
  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, blob, {
    contentType: blob.type || 'audio/webm', cacheControl: '31536000', upsert: false,
  });
  if (error) throw new Error(`Không tải được ghi âm đề xuất: ${error.message}`);
  return path;
}

/** Lệnh 013: ảnh mộ nén tới ≤ 200KB (thử giảm cỡ/chất lượng dần). */
export const GRAVE_PHOTO_MAX_BYTES = 200 * 1024;
export async function compressGravePhoto(file: File): Promise<Blob> {
  const tries: [number, number][] = [
    [1280, 0.8],
    [1024, 0.72],
    [900, 0.65],
    [720, 0.6],
    [600, 0.5],
  ];
  let last: Blob | null = null;
  for (const [size, q] of tries) {
    last = await compressImage(file, size, q);
    if (last.size <= GRAVE_PHOTO_MAX_BYTES) return last;
  }
  if (last && last.size <= GRAVE_PHOTO_MAX_BYTES * 1.5) return last;
  throw new Error('Ảnh quá lớn, không nén xuống 200KB được. Hãy chụp lại hoặc chọn ảnh khác.');
}

/** Lấy đường dẫn trong bucket từ URL công khai/link ký/đường dẫn thuần. */
export function storagePathFromUrl(url: string): string | null {
  if (!url) return null;
  if (!url.startsWith('http')) return url;
  for (const kind of ['public', 'sign', 'authenticated']) {
    const marker = `/storage/v1/object/${kind}/${MEDIA_BUCKET}/`;
    const idx = url.indexOf(marker);
    if (idx !== -1) return decodeURIComponent(url.slice(idx + marker.length).split('?')[0]);
  }
  return null;
}

/**
 * Tái sử dụng signed URL trong bộ nhớ của tab. Trước đây mỗi lần đồng bộ
 * member_media (90 giây/lần) đều ký lại tất cả ảnh, dù URL cũ còn hạn 6 giờ.
 * Chừa 15 phút trước hạn để tránh ảnh hết hạn trong lúc người dùng đang xem.
 */
const SIGNED_URL_TTL_SECONDS = 6 * 60 * 60;
const SIGNED_URL_RENEW_BEFORE_MS = 15 * 60 * 1000;
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();
// Giữ URL ký trên chính thiết bị để sau khi tải lại trang vẫn dùng URL cũ.
// Nhờ đó Service Worker có thể nhận đúng URL và tái sử dụng ảnh đã lưu,
// thay vì mỗi lần mở app lại tạo token mới khiến cache ảnh bị bỏ qua.
const SIGNED_URL_STORAGE_KEY = 'gia-pha-signed-media-urls-v1';

function readPersistedSignedUrl(path: string): { url: string; expiresAt: number } | undefined {
  try {
    if (typeof window === 'undefined') return undefined;
    const raw = window.localStorage.getItem(SIGNED_URL_STORAGE_KEY);
    if (!raw) return undefined;
    const entries = JSON.parse(raw) as Record<string, { url?: unknown; expiresAt?: unknown }>;
    const entry = entries[path];
    if (typeof entry?.url !== 'string' || typeof entry.expiresAt !== 'number') return undefined;
    if (entry.expiresAt - Date.now() <= SIGNED_URL_RENEW_BEFORE_MS) {
      delete entries[path];
      window.localStorage.setItem(SIGNED_URL_STORAGE_KEY, JSON.stringify(entries));
      return undefined;
    }
    return { url: entry.url, expiresAt: entry.expiresAt };
  } catch {
    // Private browsing / storage đầy / JSON lỗi: quay về cache trong bộ nhớ.
    return undefined;
  }
}

function getCachedSignedUrl(path: string): string | undefined {
  const cached = signedUrlCache.get(path) ?? readPersistedSignedUrl(path);
  if (!cached) return undefined;
  if (cached.expiresAt - Date.now() <= SIGNED_URL_RENEW_BEFORE_MS) {
    signedUrlCache.delete(path);
    return undefined;
  }
  signedUrlCache.set(path, cached);
  return cached.url;
}

function rememberSignedUrl(path: string, url: string): void {
  const entry = {
    url,
    // Chừa 15 phút trước hạn ký 6 giờ để tránh URL hết hạn khi đang xem.
    expiresAt: Date.now() + SIGNED_URL_TTL_SECONDS * 1000,
  };
  signedUrlCache.set(path, entry);
  try {
    if (typeof window === 'undefined') return;
    const raw = window.localStorage.getItem(SIGNED_URL_STORAGE_KEY);
    const entries = raw
      ? JSON.parse(raw) as Record<string, { url: string; expiresAt: number }>
      : {};
    // Dọn URL hết hạn và giới hạn số mục để localStorage luôn gọn nhẹ.
    const now = Date.now();
    for (const [key, value] of Object.entries(entries)) {
      if (!value || typeof value.url !== 'string' || typeof value.expiresAt !== 'number' ||
          value.expiresAt - now <= SIGNED_URL_RENEW_BEFORE_MS) {
        delete entries[key];
      }
    }
    entries[path] = entry;
    const keys = Object.keys(entries);
    for (const key of keys.slice(0, Math.max(0, keys.length - 300))) delete entries[key];
    window.localStorage.setItem(SIGNED_URL_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Nếu không ghi được localStorage, app vẫn hoạt động với cache trong bộ nhớ.
  }
}

/** Link ký hạn 6 giờ cho 1 file trong bucket riêng tư; tái dùng link còn hạn. */
export async function signedMediaUrl(pathOrUrl: string): Promise<string> {
  const path = storagePathFromUrl(pathOrUrl);
  if (!supabase || !path) return pathOrUrl;
  const cached = getCachedSignedUrl(path);
  if (cached) return cached;
  const { data, error } = await supabase.storage
    .from(MEDIA_BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  if (error || !data) return pathOrUrl;
  rememberSignedUrl(path, data.signedUrl);
  return data.signedUrl;
}

/** Đổi URL của nhiều hàng media thành link ký; chỉ ký các đường dẫn chưa có cache hợp lệ. */
export async function resolveMediaUrls<T extends { url: string }>(rows: T[]): Promise<T[]> {
  if (!supabase || rows.length === 0) return rows;
  const paths = rows.map((r) => storagePathFromUrl(r.url));
  const missing = [...new Set(
    paths.filter((path): path is string => Boolean(path))
      .filter((path) => !getCachedSignedUrl(path)),
  )];
  if (missing.length > 0) {
    const { data, error } = await supabase.storage
      .from(MEDIA_BUCKET)
      .createSignedUrls(missing, SIGNED_URL_TTL_SECONDS);
    if (!error && data) {
      for (const item of data) {
        if (item.path && item.signedUrl) rememberSignedUrl(item.path, item.signedUrl);
      }
    }
  }
  return rows.map((row, index) => {
    const path = paths[index];
    if (!path) return row;
    const signed = getCachedSignedUrl(path);
    return signed ? { ...row, url: signed } : row;
  });
}

/** Xóa file trong bucket theo đường dẫn/link ký. Lỗi được bỏ qua (best effort). */
export async function deleteMediaFile(url: string): Promise<void> {
  if (!supabase || !url) return;
  const path = storagePathFromUrl(url);
  if (!path) return;
  try {
    await supabase.storage.from(MEDIA_BUCKET).remove([path]);
  } catch {
    // File mồ côi trong bucket không ảnh hưởng app — bỏ qua.
  }
}
