/**
 * Picture sets. Swap `image` paths for custom artwork later – game logic only
 * ever sees symbol indices and ids.
 * Placeholder art: Twemoji (CC-BY 4.0, https://github.com/jdecked/twemoji).
 */
/**
 * Every SVG under src/assets is bundled (inlined as a data: URI by Vite, see
 * vite.config.ts), so the game is a single self-contained web build and
 * WebGL never sees a cross-origin image.
 */
const FILES = import.meta.glob('../assets/**/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export function asset(path: string): string {
  const url = FILES[`../assets/${path}`];
  if (!url) throw new Error(`Missing asset: ${path}`);
  return url;
}

export interface SymbolDef {
  id: string;
  /** Vietnamese name (for voice-over / accessibility later) */
  name: string;
  image: string;
}

export interface SymbolSet {
  id: string;
  name: string;
  symbols: SymbolDef[];
}

const set = (id: string, name: string, folder: string, items: [string, string][]): SymbolSet => ({
  id,
  name,
  symbols: items.map(([sid, sname]) => ({ id: sid, name: sname, image: asset(`${folder}/${sid}.svg`) })),
});

export const SYMBOL_SETS: Record<string, SymbolSet> = {
  fruits: set('fruits', 'Trái cây', 'fruits', [
    ['apple', 'Táo'], ['banana', 'Chuối'], ['orange', 'Cam'], ['strawberry', 'Dâu'],
    ['grapes', 'Nho'], ['watermelon', 'Dưa hấu'], ['pear', 'Lê'], ['cherries', 'Anh đào'],
    ['pineapple', 'Dứa'], ['peach', 'Đào'], ['lemon', 'Chanh'], ['kiwi', 'Kiwi'],
  ]),
  vegetables: set('vegetables', 'Rau củ', 'vegetables', [
    ['carrot', 'Cà rốt'], ['corn', 'Bắp'], ['broccoli', 'Bông cải'], ['eggplant', 'Cà tím'],
    ['tomato', 'Cà chua'], ['potato', 'Khoai tây'], ['cucumber', 'Dưa leo'], ['onion', 'Hành'],
  ]),
  animals: set('animals', 'Con vật', 'animals', [
    ['cow', 'Bò'], ['pig', 'Heo'], ['chicken', 'Gà'], ['duck', 'Vịt'], ['sheep', 'Cừu'],
    ['goat', 'Dê'], ['horse', 'Ngựa'], ['rabbit', 'Thỏ'], ['chick', 'Gà con'],
  ]),
};

/**
 * For the balance game: pictures ordered from heaviest to lightest, so the
 * scales never claim that a chick outweighs a horse.
 */
export const WEIGHT_CHAINS: Record<string, string[]> = {
  animals: ['horse', 'cow', 'pig', 'goat', 'sheep', 'rabbit', 'duck', 'chicken', 'chick'],
  fruits: ['watermelon', 'pineapple', 'pear', 'apple', 'orange', 'peach', 'lemon', 'strawberry', 'cherries'],
};

export const UI_IMAGES = {
  basket: asset('ui/basket.svg'),
  star: asset('ui/star.svg'),
  sparkle: asset('ui/glow-star.svg'),
  home: asset('ui/home.svg'),
  question: asset('ui/question.svg'),
  sunflower: asset('ui/sunflower.svg'),
  scale: asset('ui/scale.svg'),
  soundOn: asset('ui/sound-on.svg'),
  soundOff: asset('ui/sound-off.svg'),
  music: asset('ui/music.svg'),
};

export function allSymbols(): SymbolDef[] {
  return Object.values(SYMBOL_SETS).flatMap((s) => s.symbols);
}

export function findSymbol(id: string): SymbolDef | undefined {
  return allSymbols().find((s) => s.id === id);
}
