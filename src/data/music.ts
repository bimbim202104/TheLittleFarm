import appleCider from '../assets/music/apple-cider.mp3?url';
import goneFishin from '../assets/music/gone-fishin.mp3?url';
import picnic from '../assets/music/picnic.mp3?url';
import fieldsOfCabbage from '../assets/music/fields-of-cabbage.mp3?url';

/**
 * Background music: CC0 (public domain) tracks from OpenGameArt.org,
 * re-encoded to mono 64 kbps MP3 and loudness-normalised (-20 LUFS).
 * Files are streamed, not bundled into the JS, so the game still opens fast.
 */
export interface MusicTrack {
  title: string;
  author: string;
  source: string;
  url: string;
}

export const MUSIC_TRACKS: MusicTrack[] = [
  { title: 'Apple Cider', author: 'Zane Little Music', source: 'https://opengameart.org/content/apple-cider', url: appleCider },
  { title: "Gone Fishin'", author: 'Memoraphile', source: 'https://opengameart.org/content/gone-fishin', url: goneFishin },
  { title: "Children's Game Music 1 – Picnic", author: 'heartade', source: 'https://opengameart.org/content/childrens-game-music-1-picnic', url: picnic },
  { title: 'Fields of Cabbage', author: 'ARoachIFoundOnMyPillow', source: 'https://opengameart.org/content/fields-of-cabbage', url: fieldsOfCabbage },
];
