import { bus } from './core/events';
import { createStore } from './core/storage';
import { preloadPictures } from './render/assets';
import { Engine } from './render/engine';
import { allSymbols, UI_IMAGES } from './data/symbolSets';
import { LevelManager } from './systems/levelManager';
import { RewardManager } from './systems/rewardManager';
import { Sfx } from './systems/sfx';
import { MenuScreen } from './scenes/MenuScreen';
import { SudokuScreen } from './games/sudoku/view/SudokuScreen';
import { BalanceScreen } from './games/balance/view/BalanceScreen';
import { LevelDef } from './data/levels';

/*
 * Composition root. Systems (rewards, levels, sound) are created once and
 * shared by every mini-game; mini-games talk to them only through the bus.
 */
const store = createStore();
const rewards = new RewardManager(bus, store);
const levels = new LevelManager(bus, store);
const sfx = new Sfx(store);
// a fruit leaving the basket (3rd wrong try) gets its own little sound
bus.on('inventory:changed', (e) => {
  if (e.delta < 0) setTimeout(() => sfx.play('lose'), 300);
});
const engine = new Engine(document.getElementById('app')!);
engine.whenUserInteracts(() => sfx.unlock());

void preloadPictures([...allSymbols().map((s) => s.image), ...Object.values(UI_IMAGES)]);

function showMenu() {
  engine.setScreen(new MenuScreen({ engine, bus, levels, rewards, sfx, onPlay: play }));
}

function play(level: LevelDef) {
  const deps = { engine, bus, levels, rewards, sfx, onHome: showMenu };
  switch (level.gameId) {
    case 'sudoku':
      return engine.setScreen(new SudokuScreen(level, deps));
    case 'balance':
      return engine.setScreen(new BalanceScreen(level, deps));
  }
}

showMenu();

// handy for testing in the browser console
(window as any).littleFarm = { engine, rewards, levels, bus };
