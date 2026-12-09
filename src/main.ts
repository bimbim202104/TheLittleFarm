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
import { LevelDef } from './data/levels';

/*
 * Composition root. Systems (rewards, levels, sound) are created once and
 * shared by every mini-game; mini-games talk to them only through the bus.
 */
const store = createStore();
const rewards = new RewardManager(bus, store);
const levels = new LevelManager(bus, store);
const sfx = new Sfx();
const engine = new Engine(document.getElementById('app')!);
engine.whenUserInteracts(() => sfx.unlock());

void preloadPictures([...allSymbols().map((s) => s.image), ...Object.values(UI_IMAGES)]);

function showMenu() {
  engine.setScreen(new MenuScreen({ engine, bus, levels, rewards, sfx, onPlay: play }));
}

function play(level: LevelDef) {
  // later: switch on level.gameId to start other mini-games (balance scale, …)
  engine.setScreen(new SudokuScreen(level, { engine, bus, levels, rewards, sfx, onHome: showMenu }));
}

showMenu();

// handy for testing in the browser console
(window as any).littleFarm = { engine, rewards, levels, bus };
