// ============================================================
// ระบบเสียงสังเคราะห์ด้วย Web Audio API (ไม่ต้องโหลดไฟล์เสียงภายนอก)
// ============================================================

const SoundFX = (() => {
  let ctx = null;
  let sfxEnabled = true;
  let musicEnabled = false;
  let musicTimer = null;
  let noteIndex = 0;

  // ทำนองเพลงบรรเลงสดใสน่ารัก (C major pentatonic)
  const MELODY = [523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 523.25, 392.0, 440.0, 523.25, 659.25, 587.33];

  function ensureCtx() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, duration = 0.12, type = 'sine', volume = 0.12, delay = 0) {
    if (!sfxEnabled) return;
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playMusicNote() {
    if (!musicEnabled) return;
    const ac = ensureCtx();
    if (!ac) return;
    const freq = MELODY[noteIndex % MELODY.length];
    noteIndex++;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.035, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  return {
    setSfx(on) { sfxEnabled = on; },
    isSfx() { return sfxEnabled; },

    setMusic(on) {
      musicEnabled = on;
      if (musicTimer) {
        clearInterval(musicTimer);
        musicTimer = null;
      }
      if (musicEnabled) {
        ensureCtx();
        playMusicNote();
        musicTimer = setInterval(playMusicNote, 480);
      }
    },
    isMusic() { return musicEnabled; },

    dice() {
      for (let i = 0; i < 5; i++) {
        playTone(260 + Math.random() * 240, 0.06, 'triangle', 0.1, i * 0.075);
      }
    },
    hop() {
      playTone(480, 0.08, 'sine', 0.11);
      playTone(640, 0.07, 'sine', 0.08, 0.03);
    },
    coin() {
      playTone(880, 0.1, 'sine', 0.12, 0);
      playTone(1174.66, 0.18, 'sine', 0.12, 0.08);
    },
    build() {
      playTone(523.25, 0.1, 'triangle', 0.13, 0);
      playTone(659.25, 0.1, 'triangle', 0.13, 0.08);
      playTone(783.99, 0.18, 'triangle', 0.14, 0.16);
    },
    correct() {
      playTone(523.25, 0.1, 'sine', 0.13, 0);
      playTone(659.25, 0.1, 'sine', 0.13, 0.09);
      playTone(783.99, 0.12, 'sine', 0.13, 0.18);
      playTone(1046.5, 0.25, 'sine', 0.15, 0.27);
    },
    wrong() {
      playTone(300, 0.15, 'sawtooth', 0.06, 0);
      playTone(240, 0.22, 'sawtooth', 0.06, 0.12);
    },
    boom() {
      playTone(180, 0.2, 'sawtooth', 0.1, 0);
      playTone(120, 0.3, 'sawtooth', 0.1, 0.1);
    },
    win() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
      notes.forEach((n, i) => playTone(n, 0.22, 'triangle', 0.14, i * 0.12));
    },
  };
})();
