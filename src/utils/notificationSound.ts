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
  if (!audioContext || audioContext.state !== 'running') return;
  try {
    const now = audioContext.currentTime;
    // Âm báo riêng khi Admin nhận đề xuất Ký ức & lời kể: hai tiếng ting ngắn,
    // trầm hơn âm báo chung của thành viên để dễ phân biệt.
    const notes = [
      { frequency: 659.25, start: 0, duration: 0.16 },
      { frequency: 523.25, start: 0.19, duration: 0.22 },
    ];
    for (const note of notes) {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(note.frequency, now + note.start);
      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.55, now + note.start + 0.018);
      gain.gain.setValueAtTime(0.55, now + note.start + note.duration * 0.45);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(now + note.start);
      oscillator.stop(now + note.start + note.duration + 0.01);
    }
  } catch { /* Âm thanh không được làm gián đoạn thao tác duyệt. */ }
}

function unlockAudio() {
  if (typeof window === 'undefined' || !window.AudioContext) return;
  try {
    audioContext ??= new window.AudioContext();
    if (audioContext.state === 'suspended') {
      void audioContext.resume().then(() => {
        if (pendingChime && audioContext?.state === 'running') {
          pendingChime = false;
          playChimeNow();
        }
        if (pendingStoryChime && audioContext?.state === 'running') {
          pendingStoryChime = false;
          playStoryChimeNow();
        }
      }).catch(() => {
        // Keep the pending chime; the next user gesture can unlock audio.
      });
    } else if (pendingChime && audioContext.state === 'running') {
      pendingChime = false;
      playChimeNow();
    }
    if (pendingStoryChime && audioContext.state === 'running') {
      pendingStoryChime = false;
      playStoryChimeNow();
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
