// Sound-driven lip sync for the 3D avatar. Like the speech timeline in useCoachSpeaking, every chunk of the
// counterpart's voice is analysed when it is queued for playback, so the mouth shape for each 20 ms is known
// in AudioContext time before it is heard. It works from the sound alone, so it suits every language and
// voice provider (none of them sends word timings).
//
// Each frame gets one viseme (the mouth shapes the 3D models carry: viseme_aa, viseme_O, ...) and a weight:
//   quiet            -> lips closed (viseme_sil)
//   hiss / friction  -> viseme_SS, or viseme_FF when it is softer
//   voiced sound     -> a vowel shape from where the energy sits in the spectrum compared with this voice's
//                       own average (voices differ a lot): low (o, u), middle (a), high (e, i).
//                       Louder opens the mouth more.

const FRAME_SEC = 0.02;
const FFT_SIZE = 512;
const SILENCE_RMS = 0.012;
const KEEP_SEC = 1; // frames older than this are dropped

const hann = new Float32Array(FFT_SIZE).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FFT_SIZE - 1)));

// In-place radix-2 FFT.
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const step = (-2 * Math.PI) / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < size / 2; k += 1) {
        const wr = Math.cos(step * k);
        const wi = Math.sin(step * k);
        const a = start + k;
        const b = a + size / 2;
        const tr = re[b] * wr - im[b] * wi;
        const ti = re[b] * wi + im[b] * wr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
}

const re = new Float32Array(FFT_SIZE);
const im = new Float32Array(FFT_SIZE);

// Spectral features of one frame: how much of it is hiss, and where its voiced energy sits (log2 Hz).
function features(samples, from, to, sampleRate) {
  re.fill(0);
  im.fill(0);
  for (let i = from, k = 0; i < to && k < FFT_SIZE; i += 1, k += 1) re[k] = samples[i] * hann[k];
  fft(re, im);

  const hz = sampleRate / FFT_SIZE;
  let low = 0; // below 300 Hz: mostly the pitch itself, which says nothing about the mouth
  let voiced = 0; // 300-4000 Hz: where vowels differ
  let weighted = 0;
  let hiss = 0; // above 4000 Hz: s, sh, f
  for (let bin = 1; bin < FFT_SIZE / 2; bin += 1) {
    const f = bin * hz;
    const power = re[bin] * re[bin] + im[bin] * im[bin];
    if (f < 300) {
      low += power;
    } else if (f < 4000) {
      voiced += power;
      weighted += power * f;
    } else {
      hiss += power;
    }
  }
  return {
    hiss: hiss / (low + voiced + hiss || 1),
    pitch: voiced ? Math.log2(weighted / voiced) : null,
  };
}

export function createLipSyncTimeline() {
  let frames = []; // [{ t, viseme, weight }] in AudioContext time, ordered
  let peak = 0.1; // running loudness reference, so quiet and loud voices both open the mouth fully
  // Running average and spread of where this voice's energy sits (log2 Hz), over about the last second.
  let mean = 9.3;
  let variance = 0.8;

  const classify = (samples, from, to, sampleRate, level) => {
    const { hiss, pitch } = features(samples, from, to, sampleRate);
    if (hiss > 0.7) return { viseme: 'viseme_SS', weight: 0.8 };
    if (hiss > 0.45) return { viseme: 'viseme_FF', weight: 0.7 };
    const open = Math.min(0.85, 0.3 + level * 0.7); // full-strength shapes look exaggerated
    if (pitch === null) return { viseme: 'viseme_aa', weight: open * 0.6 };
    const z = (pitch - mean) / Math.sqrt(Math.max(variance, 0.05));
    mean += (pitch - mean) * 0.02;
    variance += ((pitch - mean) ** 2 - variance) * 0.02;
    if (z < -0.45) return { viseme: level > 0.6 ? 'viseme_O' : 'viseme_U', weight: open };
    if (z > 0.6) return { viseme: level > 0.6 ? 'viseme_E' : 'viseme_I', weight: open };
    return { viseme: 'viseme_aa', weight: open };
  };

  return {
    // samples: Float32Array of the chunk, scheduled to start at startTime (AudioContext seconds).
    add(startTime, samples, sampleRate) {
      const frame = Math.max(1, Math.round(sampleRate * FRAME_SEC));
      for (let i = 0; i < samples.length; i += frame) {
        const end = Math.min(samples.length, i + frame);
        let sum = 0;
        for (let j = i; j < end; j += 1) sum += samples[j] * samples[j];
        const rms = Math.sqrt(sum / (end - i));
        peak = Math.max(rms, peak * 0.995);
        const t = startTime + i / sampleRate;
        if (rms < SILENCE_RMS) {
          frames.push({ t, viseme: 'viseme_sil', weight: 1 });
        } else {
          frames.push({ t, ...classify(samples, i, end, sampleRate, Math.min(1, rms / (peak * 0.8))) });
        }
      }
      const last = frames[frames.length - 1];
      if (last) frames.push({ t: startTime + samples.length / sampleRate, viseme: 'viseme_sil', weight: 1 });
    },
    clear() {
      frames = [];
    },
    // The mouth shape heard at time t, or null when nothing is playing.
    at(t) {
      if (frames.length && frames[0].t < t - KEEP_SEC) frames = frames.filter((f) => f.t >= t - KEEP_SEC);
      let current = null;
      for (const f of frames) {
        if (f.t > t) break;
        current = f;
      }
      return current;
    },
  };
}
