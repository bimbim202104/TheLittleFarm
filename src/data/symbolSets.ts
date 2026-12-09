/**
 * Picture sets. Swap `image` paths for custom artwork later – game logic only
 * ever sees symbol indices and ids.
 * Placeholder art: Twemoji (CC-BY 4.0, https://github.com/jdecked/twemoji).
 */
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
  symbols: items.map(([sid, sname]) => ({ id: sid, name: sname, image: `assets/${folder}/${sid}.svg` })),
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

export const UI_IMAGES = {
  basket: 'assets/ui/basket.svg',
  star: 'assets/ui/star.svg',
  sparkle: 'assets/ui/glow-star.svg',
  home: 'assets/ui/home.svg',
  question: 'assets/ui/question.svg',
  sunflower: 'assets/ui/sunflower.svg',
};

export function allSymbols(): SymbolDef[] {
  return Object.values(SYMBOL_SETS).flatMap((s) => s.symbols);
}

export function findSymbol(id: string): SymbolDef | undefined {
  return allSymbols().find((s) => s.id === id);
}
