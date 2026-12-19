let audioContext: AudioContext | null = null;
let unlockInstalled = false;
let pendingChime = false;
let pendingStorySpeech = false;
let storySpeechQueued = false;
let speechUnlockedByGesture = false;
let vietnameseSpeechVoice: SpeechSynthesisVoice | null = null;
let speechVoicesListenerInstalled = false;

function prepareSpeechEngine() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const synthesis = window.speechSynthesis;
  const loadVietnameseVoice = () => {
    const voices = synthesis.getVoices();
    vietnameseSpeechVoice =
      voices.find((voice) => voice.lang.toLowerCase() === 'vi-vn') ??
      voices.find((voice) => voice.lang.toLowerCase().startsWith('vi')) ??
      null;
  };
  // Request the available voice list as soon as the app opens so Android can
  // initialize its speech service before an actual reminder is needed.
  loadVietnameseVoice();
  if (!speechVoicesListenerInstalled) {
    speechVoicesListenerInstalled = true;
    synthesis.addEventListener('voiceschanged', loadVietnameseVoice);
  }
}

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
    pendingStorySpeech = false;
    playChimeNow();
    return;
  }
  if (storySpeechQueued) return;

  try {
    const utterance = new SpeechSynthesisUtterance(
      'Có đề xuất ký ức mới cần duyệt.',
    );
    utterance.lang = 'vi-VN';
    if (vietnameseSpeechVoice) utterance.voice = vietnameseSpeechVoice;
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.volume = 1;
    storySpeechQueued = true;
    utterance.onstart = () => {
      // Clear the pending reminder only after the browser actually starts speaking.
      pendingStorySpeech = false;
      storySpeechQueued = false;
    };
    utterance.onend = () => {
      storySpeechQueued = false;
    };
    utterance.onerror = (event) => {
      storySpeechQueued = false;
      if (event.error === 'not-allowed') {
        // Keep it pending; retry on the next real user gesture.
        pendingStorySpeech = true;
      } else if (event.error !== 'canceled' && event.error !== 'interrupted') {
        pendingStorySpeech = false;
        playChimeNow();
      }
    };
    window.speechSynthesis.speak(utterance);
  } catch {
    storySpeechQueued = false;
    pendingStorySpeech = false;
    playChimeNow();
  }
}

function unlockSpeechFromGesture() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || speechUnlockedByGesture) return;
  try {
    // Prime Android/Chrome speech synthesis during the user's actual login/tap gesture.
    // The silent utterance unlocks later asynchronous reminders after Supabase finishes loading.
    const primer = new SpeechSynthesisUtterance('.');
    primer.lang = 'vi-VN';
    primer.volume = 0;
    primer.rate = 10;
    primer.onstart = () => {
      speechUnlockedByGesture = true;
    };
    primer.onend = () => {
      speechUnlockedByGesture = true;
      if (pendingStorySpeech) speakStoryReminder();
    };
    primer.onerror = () => {
      // Keep the reminder pending; a later gesture can try again.
    };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(primer);
  } catch {
    // Browser may not support speech priming.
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
        // A queued utterance may start when Android grants audio after a gesture.
        window.speechSynthesis?.resume();
        if (!window.speechSynthesis?.speaking && !window.speechSynthesis?.pending) {
          storySpeechQueued = false;
          speakStoryReminder();
        }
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
  const unlockFromGesture = () => {
    unlockSpeechFromGesture();
    unlockAudio();
  };
  window.addEventListener('pointerdown', unlockFromGesture, { passive: true });
  window.addEventListener('touchstart', unlockFromGesture, { passive: true });
  window.addEventListener('keydown', unlockFromGesture);
  window.addEventListener('focus', unlock);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') unlockAudio();
  });
}

export function prepareNotificationAudio() {
  prepareSpeechEngine();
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
  storySpeechQueued = false;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    // A queued reminder must never be spoken as a side effect of reviewing a proposal.
    window.speechSynthesis.cancel();
  }
}

export function playStoryAdminChime() {
  installAudioUnlock();
  // Keep the reminder pending until speechSynthesis fires onstart. Android browsers
  // may accept speak() but defer playback until a user gesture unlocks speech.
  pendingStorySpeech = true;
  try {
    speakStoryReminder();
  } catch {
    // Leave it queued for the next user interaction.
  }
}
