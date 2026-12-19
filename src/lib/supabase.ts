import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

function loadDeviceIdentity(): { id: string; token: string } {
  const key = 'gia_pha_device_identity_v1';
  try {
    const saved = localStorage.getItem(key);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (typeof parsed?.id === 'string' && typeof parsed?.token === 'string' && parsed.id && parsed.token) {
        return parsed;
      }
    }
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    const id = typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : Array.from(bytes.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
    const identity = { id, token };
    localStorage.setItem(key, JSON.stringify(identity));
    return identity;
  } catch {
    // Nếu trình duyệt chặn localStorage, phiên hiện tại vẫn có mã tạm.
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return { id: token.slice(0, 32), token };
  }
}

/** Mã và khóa bí mật riêng của trình duyệt; khóa không hiển thị trong giao diện. */
export const deviceIdentity = loadDeviceIdentity();

export async function getDeviceTokenHash(): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(deviceIdentity.token));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

export const isVercelPasskeyHost =
  typeof window !== 'undefined' && window.location.hostname === 'gia-pha-ho-le-iota.vercel.app';

export const isSupabaseConfigured =
  Boolean(supabaseUrl) &&
  Boolean(supabaseAnonKey) &&
  supabaseUrl.startsWith('http') &&
  !supabaseUrl.includes('your-project-id') &&
  !supabaseAnonKey.includes('your-anon-public-key');

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: { experimental: { passkey: true } },
      global: {
        headers: {
          'x-device-token': deviceIdentity.token,
          'x-device-id': deviceIdentity.id,
        },
      },
      realtime: {
        params: {
          eventsPerSecond: 20,
        },
      },
    })
  : null;
