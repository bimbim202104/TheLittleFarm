#!/usr/bin/env node
/**
 * Pre-generates every spoken line with FPT.AI text-to-speech, so the game
 * ships plain MP3 files and the API key never reaches the browser.
 *
 *   FPT_API_KEY=sk-... npm run voice            # only missing / changed lines
 *   FPT_API_KEY=sk-... npm run voice -- --force # everything again
 *   FPT_VOICE=std_banmai npm run voice -- --force
 *
 * Voices (FPT.TTS-pro): fci_phuongan, std_banmai (female),
 * fci_vietkhoa, fci_xuantoan, std_quanganh (male).
 * Needs Node 18+ and ffmpeg (to trim silence and even out the loudness).
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = join(root, 'src', 'assets', 'voice');
const manifestPath = join(outDir, 'manifest.json');
const { lines } = JSON.parse(readFileSync(join(root, 'src', 'data', 'voice-lines.json'), 'utf8'));

const API = process.env.FPT_TTS_URL ?? 'https://token-api.fpt.ai/v1/audio/speech';
const KEY = process.env.FPT_API_KEY;
const VOICE = process.env.FPT_VOICE ?? 'std_banmai';
const SPEED = Number(process.env.FPT_SPEED ?? 0.9);
const force = process.argv.includes('--force');

if (!KEY) {
  console.error('Set FPT_API_KEY (the key from neo.fpt.ai → API Keys).');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });
const old = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};
const manifest = {};
let made = 0;

for (const [id, text] of Object.entries(lines)) {
  const sig = createHash('sha1').update(`${VOICE}|${SPEED}|${text}`).digest('hex').slice(0, 12);
  const file = join(outDir, `${id}.mp3`);
  manifest[id] = sig;
  if (!force && old[id] === sig && existsSync(file)) continue;

  const res = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-key': KEY },
    body: JSON.stringify({ model: 'FPT.TTS-pro', input: text, voice: VOICE, speed: SPEED, response_format: 'mp3' }),
  });
  if (!res.ok) {
    console.error(`${id}: HTTP ${res.status} ${await res.text()}`);
    process.exit(1);
  }
  const raw = file + '.raw.mp3';
  writeFileSync(raw, Buffer.from(await res.arrayBuffer()));
  // trim silence at both ends, same loudness for every clip, small mono MP3
  execFileSync('ffmpeg', [
    '-v', 'error', '-y', '-i', raw,
    '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-16:TP=-1.5,apad=pad_dur=0.05',
    '-ac', '1', '-ar', '22050', '-c:a', 'libmp3lame', '-b:a', '48k', file,
  ]);
  rmSync(raw);
  made++;
  console.log(`✓ ${id}  "${text}"`);
}
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(`${made} clip(s) generated, ${Object.keys(lines).length} total, voice ${VOICE}, speed ${SPEED}.`);
