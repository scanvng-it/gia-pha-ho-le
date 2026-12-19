let audioContext: AudioContext | null = null;
let unlockInstalled = false;
let pendingChime = false;
let pendingStorySpeech = false;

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

function speakStoryReminder() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    // Fallback to the working notification bell if text-to-speech is unavailable.
    playChimeNow();
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      'Có đề xuất ký ức mới cần duyệt.',
    );
    utterance.lang = 'vi-VN';
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.volume = 1;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Keep notifications working even if speech synthesis is unavailable.
    playChimeNow();
  }
}

function unlockAudio() {
  if (typeof window === 'undefined' || !window.AudioContext) return;
  try {
    audioContext ??= new window.AudioContext();
    const flushPendingNotifications = () => {
      if (audioContext?.state === 'running' && pendingChime) {
        pendingChime = false;
        playChimeNow();
      }
      if (pendingStorySpeech) {
        pendingStorySpeech = false;
        speakStoryReminder();
      }
    };
    if (audioContext.state !== 'running') {
      // Retry resume on user interaction, including interrupted mobile contexts.
      void audioContext.resume().then(flushPendingNotifications).catch(() => {
        // Keep pending notifications for the next user gesture.
      });
    } else {
      flushPendingNotifications();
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
  // Install listeners at app startup so the Admin's first interaction
  // unlocks audio and can release any notification queued by polling.
  installAudioUnlock();
}

export function playNotificationChime() {
  installAudioUnlock();
  pendingChime = true;
  unlockAudio();
}

export function cancelStoryAdminReminder() {
  pendingStorySpeech = false;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    // A queued reminder must never be spoken as a side effect of reviewing a proposal.
    window.speechSynthesis.cancel();
  }
}

export function playStoryAdminChime() {
  installAudioUnlock();
  pendingStorySpeech = true;
  // Text-to-speech is attempted immediately; if the browser blocks it,
  // retain the reminder until the next user interaction.
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      speakStoryReminder();
      pendingStorySpeech = false;
    } else {
      pendingStorySpeech = false;
      playChimeNow();
    }
  } catch {
    // Leave it queued for the next unlock gesture.
  }
}
