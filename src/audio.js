/**
 * Lightweight Web Audio procedural SFX synthesizer (zero external audio files).
 */
export function createSoundEngine() {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone({
    freqStart = 440,
    freqEnd = 440,
    duration = 0.14,
    type = 'sine',
    gain = 0.14,
    delay = 0
  }) {
    const c = ensureContext();
    if (!c) return;

    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const amp = c.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gain, now + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(c.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playCoin(combo = 1) {
    const pitchBoost = Math.min(combo - 1, 8) * 48;
    playTone({
      freqStart: 660 + pitchBoost,
      freqEnd: 990 + pitchBoost,
      duration: 0.12,
      type: 'triangle',
      gain: 0.16
    });
    playTone({
      freqStart: 990 + pitchBoost,
      freqEnd: 1320 + pitchBoost,
      duration: 0.14,
      type: 'sine',
      gain: 0.11,
      delay: 0.045
    });
  }

  function playBonusGem() {
    const notes = [587.3, 880, 1174.6, 1568];
    notes.forEach((f, idx) => {
      playTone({
        freqStart: f,
        freqEnd: f * 1.04,
        duration: 0.16,
        type: 'triangle',
        gain: 0.14,
        delay: idx * 0.045
      });
    });
  }

  function playJump() {
    playTone({
      freqStart: 240,
      freqEnd: 560,
      duration: 0.16,
      type: 'sine',
      gain: 0.14
    });
  }

  function playDoubleJump() {
    playTone({
      freqStart: 420,
      freqEnd: 880,
      duration: 0.15,
      type: 'triangle',
      gain: 0.14
    });
    playTone({
      freqStart: 660,
      freqEnd: 1080,
      duration: 0.12,
      type: 'sine',
      gain: 0.09,
      delay: 0.04
    });
  }

  function playLaneSwitch() {
    playTone({
      freqStart: 320,
      freqEnd: 460,
      duration: 0.075,
      type: 'sine',
      gain: 0.08
    });
  }

  function playDiveRoll() {
    playTone({
      freqStart: 420,
      freqEnd: 150,
      duration: 0.16,
      type: 'triangle',
      gain: 0.12
    });
  }

  function playCrash() {
    playTone({
      freqStart: 180,
      freqEnd: 48,
      duration: 0.34,
      type: 'sawtooth',
      gain: 0.2
    });
    playTone({
      freqStart: 110,
      freqEnd: 38,
      duration: 0.4,
      type: 'square',
      gain: 0.12,
      delay: 0.04
    });
  }

  function playStart() {
    playTone({ freqStart: 440, freqEnd: 554, duration: 0.1, type: 'triangle', gain: 0.12 });
    playTone({ freqStart: 554, freqEnd: 659, duration: 0.12, type: 'triangle', gain: 0.13, delay: 0.08 });
    playTone({ freqStart: 659, freqEnd: 880, duration: 0.18, type: 'triangle', gain: 0.15, delay: 0.16 });
  }

  return {
    playCoin,
    playBonusGem,
    playJump,
    playDoubleJump,
    playLaneSwitch,
    playDiveRoll,
    playCrash,
    playStart,
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get isMuted() {
      return muted;
    }
  };
}
