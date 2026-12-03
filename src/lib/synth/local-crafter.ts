import { sanitizePatch, type Patch } from "./types.ts";

type Base = Omit<Patch, "name" | "description">;
const BASES: [RegExp, Base, string][] = [
  [/\b(pad|string|strings|cello|violin|viola|choir|wash|swell|atmos|ambient)\b/i, { waveform: "sawtooth", detune: 14, osc2Mix: 0.55, subMix: 0.15, noiseMix: 0.03, cutoff: 1200, resonance: 0.9, filterType: "lowpass", filterEnv: 0.2, attack: 0.55, decay: 0.5, sustain: 0.8, release: 1.8 }, "pad"],
  [/\b(acid|303|squelch)\b/i, { waveform: "square", detune: 0, osc2Mix: 0, subMix: 0.25, noiseMix: 0, cutoff: 450, resonance: 11, filterType: "lowpass", filterEnv: 0.85, attack: 0.006, decay: 0.2, sustain: 0.12, release: 0.1 }, "acid"],
  [/\b(sub|bass|808|low end)\b/i, { waveform: "sawtooth", detune: 3, osc2Mix: 0.15, subMix: 0.75, noiseMix: 0, cutoff: 380, resonance: 2, filterType: "lowpass", filterEnv: 0.3, attack: 0.01, decay: 0.22, sustain: 0.85, release: 0.2 }, "bass"],
  [/\b(pluck|harp|guitar|pizz|koto|banjo|mandolin)\b/i, { waveform: "triangle", detune: 4, osc2Mix: 0.2, subMix: 0.1, noiseMix: 0.01, cutoff: 2400, resonance: 1.5, filterType: "lowpass", filterEnv: 0.72, attack: 0.005, decay: 0.26, sustain: 0.06, release: 0.18 }, "pluck"],
  [/\b(bell|glass|chime|celesta|music box|vibes)\b/i, { waveform: "sine", detune: 10, osc2Mix: 0.4, subMix: 0, noiseMix: 0.02, cutoff: 7200, resonance: 1.1, filterType: "lowpass", filterEnv: 0.18, attack: 0.003, decay: 0.85, sustain: 0.14, release: 2.4 }, "bell"],
  [/\b(keys|piano|rhodes|wurli|ep|electric piano)\b/i, { waveform: "sine", detune: 6, osc2Mix: 0.28, subMix: 0.08, noiseMix: 0.05, cutoff: 3200, resonance: 0.8, filterType: "lowpass", filterEnv: 0.32, attack: 0.012, decay: 0.55, sustain: 0.45, release: 0.7 }, "keys"],
  [/\b(organ|drawbar|hammond|church)\b/i, { waveform: "square", detune: 5, osc2Mix: 0.32, subMix: 0.22, noiseMix: 0, cutoff: 5200, resonance: 0.5, filterType: "lowpass", filterEnv: 0, attack: 0.005, decay: 0.06, sustain: 0.92, release: 0.07 }, "organ"],
  [/\b(brass|horn|lead|trumpet|sax)\b/i, { waveform: "sawtooth", detune: 8, osc2Mix: 0.42, subMix: 0.12, noiseMix: 0, cutoff: 2600, resonance: 1.6, filterType: "lowpass", filterEnv: 0.45, attack: 0.06, decay: 0.2, sustain: 0.65, release: 0.3 }, "lead"],
  [/\b(flute|breath|breathy|pan|whistle|wind|air)\b/i, { waveform: "sine", detune: 3, osc2Mix: 0.1, subMix: 0, noiseMix: 0.3, cutoff: 2600, resonance: 1.2, filterType: "bandpass", filterEnv: 0.1, attack: 0.09, decay: 0.3, sustain: 0.75, release: 0.35 }, "breath"],
  [/\b(snare|hat|hi-hat|noise|shaker|perc)\b/i, { waveform: "square", detune: 0, osc2Mix: 0, subMix: 0, noiseMix: 0.9, cutoff: 5000, resonance: 1, filterType: "highpass", filterEnv: 0, attack: 0.002, decay: 0.12, sustain: 0, release: 0.08 }, "perc"],
];

const MODS: [RegExp, (p: Base) => void][] = [
  [/\b(warm|mellow|soft|round|analog|vintage|juno)\b/i, (p) => { p.cutoff *= 0.7; p.detune = Math.max(p.detune, 9); p.resonance = Math.min(p.resonance, 1.4); }],
  [/\b(bright|crisp|shiny|sparkly|glassy)\b/i, (p) => { p.cutoff *= 1.8; }],
  [/\b(dark|muffled|distant|underwater|lo-?fi)\b/i, (p) => { p.cutoff *= 0.45; }],
  [/\b(rusty|dirty|gritty|dusty|broken|worn)\b/i, (p) => { p.noiseMix = Math.max(p.noiseMix, 0.1); p.detune += 6; }],
  [/\b(wide|huge|big|detuned|thick|lush)\b/i, (p) => { p.detune = Math.min(50, p.detune + 12); p.osc2Mix = Math.max(p.osc2Mix, 0.55); }],
  [/\b(slow|swell|bloom)\b/i, (p) => { p.attack = Math.max(p.attack, 0.6); p.release = Math.max(p.release, 1.5); }],
  [/\b(short|staccato|tight|snappy|punchy)\b/i, (p) => { p.decay = Math.min(p.decay, 0.15); p.release = Math.min(p.release, 0.12); }],
  [/\b(long|ringing|sustained|endless)\b/i, (p) => { p.release = Math.max(p.release, 2.2); p.sustain = Math.max(p.sustain, 0.6); }],
  [/\b(resonant|squelchy|screaming|nasal)\b/i, (p) => { p.resonance = Math.max(p.resonance, 8); }],
  [/\b(rubber|bouncy|funky)\b/i, (p) => { p.filterEnv = Math.max(p.filterEnv, 0.7); p.decay = 0.18; p.sustain = 0.2; }],
];

export function localCraft(prompt: string): Patch {
  const primary = prompt.split(/\b(?:with|crossed with|mixed with|layered with|dissolving into|into|plus)\b/i)[0];
  const hit = /\b(piano|rhodes|wurli|electric piano)\b/i.test(primary) ? BASES[5] : BASES.find(([re]) => re.test(primary)) ?? BASES.find(([re]) => re.test(prompt)) ?? BASES[7];
  const base: Base = { ...hit[1] };
  const used: string[] = [];
  for (const [re, fn] of MODS) if (re.test(prompt)) {
    fn(base);
    used.push(re.source.replace(/\\b|\(|\)|\|.*$/g, ""));
  }
  const words = prompt.replace(/[^a-z0-9 ]/gi, " ").split(/\s+/).filter((w) => w.length > 2 && !/^(like|with|and|the|for|that|this|some|very|sound|sounds)$/i.test(w));
  const name = words.slice(0, 3).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(" ") || "Crafted";
  return sanitizePatch({ ...base, ...expressiveChanges(prompt, base), name, description: `Local design from “${prompt.slice(0, 80)}” (${hit[2]}${used.length ? ", " + used.join(", ") : ""}).` });
}

type SoundControls = Partial<Patch>;
export function expressiveChanges(prompt: string, base: Partial<Patch> = {}): SoundControls {
  const text = prompt.toLowerCase();
  const next: SoundControls = {};
  const value = (key: keyof Patch, fallback: number) => typeof base[key] === "number" ? base[key] as number : fallback;
  const amount = (word: string, key: keyof Patch, normal: number, large: number) => {
    if (new RegExp("\\b(?:no|remove|without|zero)\\s+(?:the\\s+)?(?:"+word+")\\b").test(text)) return 0;
    if (new RegExp("\\b(?:less|reduce|lower|subtle)\\s+(?:the\\s+)?(?:"+word+")\\b").test(text)) return Math.max(0, value(key, normal) * 0.45);
    if (new RegExp("\\b(?:more|increase)\\s+(?:the\\s+)?(?:"+word+")\\b").test(text)) return Math.min(1, value(key, 0) + 0.25);
    return /\b(massive|enormous|huge|extreme|heavy|cathedral)\b/.test(text) ? large : normal;
  };
  if (/\b(reverb|cathedral|space|spacious|cavern|cave|hall|underwater)\b/.test(text)) next.reverb = amount("reverb|space", "reverb", .42, .85);
  if (/\b(delay|echo|echoes)\b/.test(text)) {
    next.delay = amount("delay|echo|echoes", "delay", .38, .75);
    if (/\b(long|slow|cathedral)\b/.test(text)) next.delayTime = .65;
    if (/\b(short|quick|slapback)\b/.test(text)) next.delayTime = .12;
  }
  if (/\b(distort|distorted|distortion|overdrive|gritty|growl|growls|growling|engine|saturation)\b/.test(text)) next.drive = amount("distortion|distorted|drive|overdrive|saturation", "drive", .42, .82);
  if (/\b(glass|metallic|metal|bell|harmonics|crystal|inharmonic|engine)\b/.test(text)) {
    next.fm = amount("fm|metallic|harmonics", "fm", .32, .65);
    next.texture = .3; next.textureType = "sine"; next.textureRatio = /metal|engine/.test(text) ? 2.73 : 2;
  }
  if (/\b(choir|ghostly|ghost|shimmer|strings|cello|organ|harmonics|layer)\b/.test(text)) {
    next.texture = amount("texture|layer|harmonics", "texture", .48, .8);
    next.textureType = /organ/.test(text) ? "square" : /strings|cello/.test(text) ? "sawtooth" : "sine";
    next.textureRatio = /cello|choir|organ/.test(text) ? 1 : 2;
    next.textureAttack = /swell|slow|dissolv|ghost/.test(text) ? 1.1 : .12;
  }
  if (/\b(breathes|breathing|pulsing|pulse|tremolo|wobble|shimmer|vibrating)\b/.test(text)) {
    next.motion = amount("motion|tremolo|pulse", "motion", .48, .85);
    next.motionRate = /slow|breath/.test(text) ? .65 : /fast|rapid/.test(text) ? 8 : 3;
  }
  return next;
}

export function refinePatch(current: Patch, prompt: string): Patch {
  const text = prompt.toLowerCase();
  const next: Partial<Patch> = expressiveChanges(text, current);
  if (/\b(darker|muffled|less bright|underwater)\b/.test(text)) next.cutoff = current.cutoff * .6;
  if (/\b(brighter|more bright|less dark)\b/.test(text)) next.cutoff = current.cutoff * 1.5;
  if (/\b(longer|long tail|long release|more sustain)\b/.test(text)) next.release = current.release * 1.8 + .2;
  if (/\b(shorter|short tail|less sustain|tighter)\b/.test(text)) next.release = current.release * .5;
  if (/\b(slower attack|softer attack|more swell)\b/.test(text)) next.attack = current.attack * 2 + .1;
  if (/\b(faster attack|sharper attack|more pluck)\b/.test(text)) next.attack = current.attack * .5;
  if (/\b(wider|more detune|thicker)\b/.test(text)) { next.detune = current.detune + 8; next.osc2Mix = Math.min(1, current.osc2Mix + .2); }
  if (/\b(less detune|narrower)\b/.test(text)) next.detune = current.detune * .5;
  if (!Object.keys(next).length) throw new Error("Try a specific change, such as darker, more reverb, less distortion, or longer tail.");
  return sanitizePatch({ ...current, ...next, description: `${current.name} · refined: ${prompt}` });
}
