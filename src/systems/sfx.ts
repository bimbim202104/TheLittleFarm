import type { KeyValueStore } from '../core/storage';

/**
 * All sound for the game, synthesized with Web Audio (no audio files, no
 * licensing) plus the browser's own Vietnamese voice for short spoken lines.
 * Games only call play()/say()/sayNumber(); swapping in real recordings later
 * means changing only this module.
 */
export type SfxName =
  | 'pick' // lift a picture / number card
  | 'drop' // put it down
  | 'pop' // bubbly pop (number filled, card appears)
  | 'tap' // button / generic tap
  | 'select' // choose a cell or blank
  | 'nope' // tap on Check too early
  | 'correct' // fanfare
  | 'wrong' // cartoon "boing"
  | 'hint' // magic chime when hints light up
  | 'fail' // gentle sad trombone
  | 'whoosh' // something flies
  | 'reward' // lands in the basket
  | 'lose' // a fruit leaves the basket
  | 'twinkle' // sparkles
  | 'banner'; // big text appears

export type VoiceLine = 'praise' | 'tryAgain' | 'hint' | 'newPage' | 'welcome' | 'fillAll';

const LINES: Record<VoiceLine, string[]> = {
  praise: ['Giỏi quá!', 'Tuyệt vời!', 'Đúng rồi, giỏi lắm!', 'Hoan hô!', 'Con làm đúng rồi!'],
  tryAgain: ['Chưa đúng rồi, thử lại nhé!', 'Gần đúng rồi, nhìn kỹ nhé!', 'Ồ, thử lại xem nào!'],
  hint: ['Nhìn vào chỗ sáng nhé!', 'Xem lại chỗ có màu nhé!'],
  newPage: ['Không sao, mình thử bài khác nhé!', 'Mình chơi bài mới nhé!'],
  welcome: ['Chào mừng đến nông trại nhỏ!'],
  fillAll: ['Điền hết các ô trước nhé!'],
};

const NUMBER_WORDS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười'];

/** C major pentatonic, used for every melodic bit so everything sounds "in tune" together. */
const PENTA = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

/** A cheerful 8-bar loop (indices into PENTA, -1 = rest), two eighth notes per beat. */
const MELODY = [
  5, -1, 7, 5, 4, -1, 2, -1, 3, 4, 5, -1, 4, -1, -1, -1,
  5, -1, 7, 8, 7, -1, 5, -1, 4, 3, 2, -1, 3, -1, -1, -1,
  2, -1, 3, 4, 5, -1, 7, -1, 8, 7, 5, -1, 4, -1, 5, -1,
  7, -1, 5, 4, 3, -1, 2, -1, 4, 3, 2, -1, 0, -1, -1, -1,
];
/** bass root per bar (Hz) */
const BASS = [130.81, 98.0, 110.0, 98.0, 130.81, 87.31, 98.0, 130.81];
const BPM = 104;

export class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private fx!: GainNode;
  private music!: GainNode;
  private noise!: AudioBuffer;
  private musicTimer: number | null = null;
  private nextNoteTime = 0;
  private step = 0;
  private voice: SpeechSynthesisVoice | null = null;
  private lastSay = '';

  soundOn: boolean;
  musicOn: boolean;

  constructor(private store?: KeyValueStore) {
    this.soundOn = store?.get('soundOn', true) ?? true;
    this.musicOn = store?.get('musicOn', true) ?? true;
    this.findVoice();
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.onvoiceschanged = () => this.findVoice();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) void this.ctx.suspend();
        else void this.ctx.resume();
      });
    }
  }

  /** Call from a user gesture (iOS requirement). Starts the music the first time. */
  unlock() {
    try {
      if (!this.ctx) {
        const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
        this.ctx = ctx;
        const comp = ctx.createDynamicsCompressor();
        comp.connect(ctx.destination);
        this.master = ctx.createGain();
        this.master.gain.value = this.soundOn ? 1 : 0;
        this.master.connect(comp);
        this.fx = ctx.createGain();
        this.fx.gain.value = 0.9;
        this.fx.connect(this.master);
        this.music = ctx.createGain();
        this.music.gain.value = this.musicOn ? 0.32 : 0;
        this.music.connect(this.master);
        this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        // iOS: a silent utterance inside the gesture enables speech later
        if (typeof speechSynthesis !== 'undefined') {
          const u = new SpeechSynthesisUtterance(' ');
          u.volume = 0;
          speechSynthesis.speak(u);
        }
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      this.startMusic();
    } catch {
      this.ctx = null;
    }
  }

  /** The speaker button cycles: everything on → music off → all off → everything on. */
  cycleSound(): 'all' | 'noMusic' | 'off' {
    if (this.soundOn && this.musicOn) this.musicOn = false;
    else if (this.soundOn) this.soundOn = false;
    else {
      this.soundOn = true;
      this.musicOn = true;
    }
    this.store?.set('soundOn', this.soundOn);
    this.store?.set('musicOn', this.musicOn);
    if (this.ctx) {
      const t = this.ctx.currentTime;
      this.master.gain.setTargetAtTime(this.soundOn ? 1 : 0, t, 0.05);
      this.music.gain.setTargetAtTime(this.musicOn ? 0.32 : 0, t, 0.1);
    }
    if (!this.soundOn && typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
    return this.mode;
  }

  get mode(): 'all' | 'noMusic' | 'off' {
    return !this.soundOn ? 'off' : this.musicOn ? 'all' : 'noMusic';
  }

  /* ------------------------------------------------------------ */
  /*  sound effects                                                */
  /* ------------------------------------------------------------ */

  play(name: SfxName) {
    if (!this.soundOn || !this.ctx) return;
    const t = this.ctx.currentTime + 0.005;
    const v = 1 + (Math.random() - 0.5) * 0.06; // tiny pitch variety so repeats don't sound robotic
    switch (name) {
      case 'pick':
        this.tone(480 * v, 0.12, t, 'sine', 0.22, 900 * v);
        return;
      case 'drop':
        this.tone(900 * v, 0.09, t, 'sine', 0.26, 380 * v);
        this.noiseBurst(t, 0.05, 0.08, 1800);
        return;
      case 'pop':
        this.tone(320 * v, 0.07, t, 'sine', 0.3, 1100 * v);
        this.tone(1320 * v, 0.06, t + 0.05, 'triangle', 0.1);
        return;
      case 'tap':
        this.tone(1046 * v, 0.06, t, 'triangle', 0.14);
        this.noiseBurst(t, 0.02, 0.05, 4000);
        return;
      case 'select':
        this.tone(784 * v, 0.07, t, 'triangle', 0.15);
        this.tone(1175 * v, 0.08, t + 0.05, 'triangle', 0.12);
        return;
      case 'nope':
        this.tone(220, 0.08, t, 'square', 0.06);
        this.tone(220, 0.1, t + 0.11, 'square', 0.06);
        return;
      case 'correct': {
        // rising arpeggio + held major chord + shimmering bells + little drum roll
        [523, 659, 784, 1047].forEach((f, i) => this.bell(f, t + i * 0.08, 0.5, 0.2));
        [523, 659, 784].forEach((f) => this.tone(f, 0.7, t + 0.34, 'triangle', 0.1));
        this.tone(1047, 0.8, t + 0.34, 'sine', 0.12, 1050);
        for (let i = 0; i < 6; i++) this.bell(1568 + i * 220, t + 0.4 + i * 0.06, 0.25, 0.05);
        for (let i = 0; i < 4; i++) this.noiseBurst(t + i * 0.08, 0.06, 0.07, 900);
        this.kick(t + 0.34);
        this.duckMusic(1.4);
        return;
      }
      case 'wrong':
        // cartoon "boi-oing" with vibrato
        this.wobbly(300, 0.45, t, 0.22);
        return;
      case 'hint':
        [1319, 1568, 1760, 2093, 2637].forEach((f, i) => this.bell(f, t + i * 0.07, 0.5, 0.08));
        return;
      case 'fail':
        [392, 370, 349].forEach((f, i) => this.tone(f, 0.28, t + i * 0.26, 'triangle', 0.16, f * 0.97));
        this.wobbly(330, 0.7, t + 0.78, 0.15, 247);
        this.duckMusic(1.8);
        return;
      case 'whoosh':
        this.sweepNoise(t, 0.45, 600, 3500, 0.12);
        return;
      case 'reward':
        // coin-like "ka-ching"
        this.tone(988, 0.08, t, 'square', 0.07);
        this.tone(1319, 0.35, t + 0.07, 'square', 0.07);
        this.bell(2637, t + 0.07, 0.4, 0.06);
        return;
      case 'lose':
        this.sweepNoise(t, 0.3, 2500, 500, 0.08);
        this.tone(520, 0.35, t, 'sine', 0.14, 180);
        return;
      case 'twinkle':
        for (let i = 0; i < 7; i++) this.bell(PENTA[5 + ((i * 3) % 6)] * 2, t + i * 0.07 + Math.random() * 0.03, 0.35, 0.05);
        return;
      case 'banner':
        this.tone(392, 0.12, t, 'triangle', 0.1, 784);
        return;
    }
  }

  /** A short tuned note for number cards: 1 is low, 9 is high – kids hear "bigger". */
  playNumber(n: number) {
    if (!this.soundOn || !this.ctx) return;
    const f = PENTA[Math.max(0, Math.min(PENTA.length - 1, n))];
    this.bell(f * 2, this.ctx.currentTime + 0.005, 0.4, 0.16);
  }

  /* ------------------------------------------------------------ */
  /*  voice                                                        */
  /* ------------------------------------------------------------ */

  /** Speak a random line of the given kind (only if a Vietnamese voice exists). */
  say(line: VoiceLine) {
    const options = LINES[line].filter((s) => s !== this.lastSay);
    const text = options[Math.floor(Math.random() * options.length)];
    this.lastSay = text;
    this.speak(text);
  }

  sayNumber(n: number) {
    this.speak(NUMBER_WORDS[n] ?? String(n), 1.05);
  }

  private speak(text: string, rate = 0.95) {
    if (!this.soundOn || !this.voice || typeof speechSynthesis === 'undefined') return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = this.voice;
    u.lang = this.voice.lang;
    u.rate = rate;
    u.pitch = 1.15;
    u.volume = 1;
    if (this.ctx) {
      // music steps back while someone is talking
      u.onstart = () => this.duckMusic(1.5);
    }
    speechSynthesis.speak(u);
  }

  private findVoice() {
    if (typeof speechSynthesis === 'undefined') return;
    const vi = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('vi'));
    // prefer a female/child-friendly voice when the name tells us (iOS "Linh")
    this.voice = vi.find((v) => /linh|female|nữ|an\b/i.test(v.name)) ?? vi[0] ?? null;
  }

  /* ------------------------------------------------------------ */
  /*  background music                                             */
  /* ------------------------------------------------------------ */

  private startMusic() {
    if (this.musicTimer != null || !this.ctx) return;
    this.nextNoteTime = this.ctx.currentTime + 0.3;
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 50);
  }

  private scheduleMusic() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const eighth = 60 / BPM / 2;
    // after a long pause (tab hidden), jump to now instead of playing a burst
    if (this.nextNoteTime < ctx.currentTime - 0.2) this.nextNoteTime = ctx.currentTime + 0.05;
    while (this.nextNoteTime < ctx.currentTime + 0.25) {
      const t = this.nextNoteTime;
      const s = this.step % MELODY.length;
      const bar = Math.floor(s / 8);
      const note = MELODY[s];
      if (this.musicOn) {
        if (note >= 0) this.marimba(PENTA[note], t, 0.5, 0.16);
        if (s % 8 === 0) this.marimba(BASS[bar], t, 0.9, 0.22);
        if (s % 8 === 4) this.marimba(BASS[bar] * 1.5, t, 0.6, 0.14);
        if (s % 2 === 1) this.noiseBurst(t, 0.03, 0.025, 6000, this.music);
        // every second time round, a little bird chirps
        if (s === 30 && Math.floor(this.step / MELODY.length) % 2 === 1) this.chirp(t);
      }
      this.nextNoteTime += eighth;
      this.step++;
    }
  }

  private duckMusic(seconds: number) {
    if (!this.ctx || !this.musicOn) return;
    const t = this.ctx.currentTime;
    const g = this.music.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(0.1, t, 0.05);
    g.setTargetAtTime(0.32, t + seconds, 0.4);
  }

  /* ------------------------------------------------------------ */
  /*  instruments                                                  */
  /* ------------------------------------------------------------ */

  private env(at: number, dur: number, vol: number, out: AudioNode = this.fx, attack = 0.012) {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    g.connect(out);
    return g;
  }

  private tone(freq: number, dur: number, at: number, type: OscillatorType, vol: number, slideTo?: number, out: AudioNode = this.fx) {
    const osc = this.ctx!.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
    osc.connect(this.env(at, dur, vol, out));
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  /** Bright bell: sine + inharmonic partial, long decay. */
  private bell(freq: number, at: number, dur: number, vol: number) {
    this.tone(freq, dur, at, 'sine', vol);
    this.tone(freq * 2.76, dur * 0.4, at, 'sine', vol * 0.25);
  }

  /** Soft wooden marimba for the music. */
  private marimba(freq: number, at: number, dur: number, vol: number) {
    this.tone(freq, dur, at, 'sine', vol, undefined, this.music);
    this.tone(freq * 4, dur * 0.15, at, 'sine', vol * 0.18, undefined, this.music);
  }

  private wobbly(freq: number, dur: number, at: number, vol: number, slideTo = freq * 0.6) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, at);
    osc.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 14;
    const depth = ctx.createGain();
    depth.gain.value = freq * 0.08;
    lfo.connect(depth).connect(osc.frequency);
    osc.connect(this.env(at, dur, vol));
    osc.start(at);
    lfo.start(at);
    osc.stop(at + dur + 0.05);
    lfo.stop(at + dur + 0.05);
  }

  private chirp(at: number) {
    for (let i = 0; i < 3; i++) this.tone(2800, 0.07, at + i * 0.11, 'sine', 0.05, 4200, this.music);
  }

  private kick(at: number) {
    this.tone(150, 0.25, at, 'sine', 0.35, 45);
  }

  private noiseBurst(at: number, dur: number, vol: number, cutoff: number, out: AudioNode = this.fx) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = cutoff;
    src.connect(f).connect(this.env(at, dur, vol, out, 0.003));
    src.start(at, Math.random() * 0.5);
    src.stop(at + dur + 0.05);
  }

  private sweepNoise(at: number, dur: number, from: number, to: number, vol: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 2;
    f.frequency.setValueAtTime(from, at);
    f.frequency.exponentialRampToValueAtTime(to, at + dur);
    src.connect(f).connect(this.env(at, dur, vol, this.fx, dur * 0.4));
    src.start(at, Math.random() * 0.4);
    src.stop(at + dur + 0.05);
  }
}
