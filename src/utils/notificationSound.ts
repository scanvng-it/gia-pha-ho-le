let audioContext: AudioContext | null = null;
let unlockInstalled = false;
let pendingChime = false;
let pendingStoryChime = false;

function playChimeNow() {
  if (!audioContext || audioContext.state !== 'running') return;
  try {
    const now = audioContext.currentTime;
    const notes = [
      { frequency: 784, start: 0, duration: 0.22 },
      { frequency: 988, start: 0.2, duration: 0.22 },
      { frequency: 1318.5, start: 0.4, duration: 0.32 },
    ];
    for (const note of notes) {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = 'triangle';
      oscillator.frequency.setValueAtTime(note.frequency, now + note.start);
      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.85, now + note.start + 0.025);
      gain.gain.setValueAtTime(0.85, now + note.start + note.duration * 0.55);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(now + note.start);
      oscillator.stop(now + note.start + note.duration + 0.01);
    }
  } catch {
    // Never let an unavailable sound interrupt notifications.
  }
}

function playStoryChimeNow() {
  // Dùng đúng chuông chung đã hoạt động: cùng AudioContext, waveform,
  // ba nốt triangle và mức gain; tránh một đường phát âm riêng dễ lỗi.
  playChimeNow();
}

function unlockAudio() {
  if (typeof window === 'undefined' || !window.AudioContext) return;
  try {
    audioContext ??= new window.AudioContext();
    const flushPendingChimes = () => {
      if (audioContext?.state !== 'running') return;
      if (pendingChime) {
        pendingChime = false;
        playChimeNow();
      }
      if (pendingStoryChime) {
        pendingStoryChime = false;
        playStoryChimeNow();
      }
    };
    if (audioContext.state !== 'running') {
      // Thử resume với mọi trạng thái chưa chạy (kể cả trạng thái interrupted
      // trên một số trình duyệt di động), đặc biệt khi được gọi từ thao tác chạm.
      void audioContext.resume().then(flushPendingChimes).catch(() => {
        // Giữ âm đang chờ để lần chạm tiếp theo thử mở khóa lại.
      });
    } else {
      flushPendingChimes();
    }
  } catch {
    // Audio may be unavailable or blocked by the browser.
  }
}

function installAudioUnlock() {
  if (unlockInstalled || typeof window === 'undefined') return;
  unlockInstalled = true;
  const unlock = () => unlockAudio();
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
  window.addEventListener('keydown', unlock);
  window.addEventListener('focus', unlock);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') unlockAudio();
  });
}

export function prepareNotificationAudio() {
  // Cài listener ngay khi app khởi tạo để thao tác chạm/click của Admin
  // mở khóa AudioContext trước khi có đề xuất mới đến qua polling.
  installAudioUnlock();
}

export function playNotificationChime() {
  installAudioUnlock();
  pendingChime = true;
  unlockAudio();
}

export function playStoryAdminChime() {
  installAudioUnlock();
  pendingStoryChime = true;
  unlockAudio();
}
