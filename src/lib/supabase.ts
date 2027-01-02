import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';


/**
 * Lưu phiên Supabase ở cả IndexedDB và localStorage.
 * IndexedDB là bản chính; localStorage giữ tương thích và làm phương án dự phòng.
 * Khi mở bản cũ, tự chuyển phiên đang có trong localStorage sang IndexedDB.
 */
function createResilientAuthStorage() {
  const databaseName = 'supabase-auth-session-v1';
  const storeName = 'sessions';
  let databasePromise: Promise<IDBDatabase | null> | null = null;

  const openDatabase = (): Promise<IDBDatabase | null> => {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    if (databasePromise) return databasePromise;
    databasePromise = new Promise((resolve) => {
      try {
        const request = indexedDB.open(databaseName, 1);
        request.onupgradeneeded = () => {
          const database = request.result;
          if (!database.objectStoreNames.contains(storeName)) database.createObjectStore(storeName);
        };
        request.onsuccess = () => {
          const database = request.result;
          database.onversionchange = () => database.close();
          resolve(database);
        };
        request.onerror = () => resolve(null);
        request.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return Promise.race([
      databasePromise,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
    ]);
  };

  const readIndexed = async (key: string): Promise<string | null> => {
    const database = await openDatabase();
    if (!database) return null;
    return new Promise((resolve) => {
      try {
        const request = database.transaction(storeName, 'readonly').objectStore(storeName).get(key);
        request.onsuccess = () => resolve(typeof request.result === 'string' ? request.result : null);
        request.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  };

  const writeIndexed = async (key: string, value: string | null): Promise<void> => {
    const database = await openDatabase();
    if (!database) return;
    await new Promise<void>((resolve) => {
      try {
        const transaction = database.transaction(storeName, 'readwrite');
        const store = transaction.objectStore(storeName);
        if (value === null) store.delete(key);
        else store.put(value, key);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => resolve();
        transaction.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  };

  return {
    getItem: async (key: string): Promise<string | null> => {
      const indexedValue = await readIndexed(key);
      if (indexedValue !== null) return indexedValue;
      try {
        const legacyValue = localStorage.getItem(key);
        if (legacyValue !== null) await writeIndexed(key, legacyValue);
        return legacyValue;
      } catch {
        return null;
      }
    },
    setItem: async (key: string, value: string): Promise<void> => {
      try { localStorage.setItem(key, value); } catch { /* IndexedDB may still work. */ }
      await writeIndexed(key, value);
    },
    removeItem: async (key: string): Promise<void> => {
      try { localStorage.removeItem(key); } catch { /* Continue clearing IndexedDB. */ }
      await writeIndexed(key, null);
    },
  };
}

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
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
        storage: createResilientAuthStorage(),
        experimental: { passkey: true },
      },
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
