import * as THREE from 'three';
import { EventBus, GameEvents } from '../core/events';
import { LevelDef } from '../data/levels';
import { SYMBOL_SETS, UI_IMAGES } from '../data/symbolSets';
import { Engine, Screen, Vec2 } from '../render/engine';
import { panel, picture, roundedRect, setOpacity, text } from '../render/shapes';
import { Ease } from '../render/tween';
import { BasketHud, hit, pop } from '../render/ui';
import { LevelManager } from '../systems/levelManager';
import { RewardManager } from '../systems/rewardManager';
import { Sfx } from '../systems/sfx';

const CARD_W = 214;
const CARD_H = 280;

export interface MenuDeps {
  engine: Engine;
  bus: EventBus<GameEvents>;
  levels: LevelManager;
  rewards: RewardManager;
  sfx: Sfx;
  onPlay: (level: LevelDef) => void;
}

/** Level picker. Big picture cards so children who cannot read yet can choose. */
export class MenuScreen implements Screen {
  readonly root = new THREE.Group();
  private cards: { level: LevelDef; group: THREE.Group }[] = [];
  private basket!: BasketHud;
  private busy = false;
  private flower!: THREE.Mesh;
  private title!: THREE.Mesh;
  private sub!: THREE.Mesh;
  private credit!: THREE.Mesh;

  constructor(private deps: MenuDeps) {}

  enter() {
    const { engine, bus, rewards, levels } = this.deps;
    this.flower = picture(UI_IMAGES.sunflower, 84);
    this.title = text('The Little Farm', { size: 64, color: '#ffffff', stroke: '#5d8a2f', strokeWidth: 14 });
    this.sub = text('Sudoku hình – Tìm hình còn thiếu', { size: 28, color: '#3e6b23', weight: 800 });
    this.root.add(this.flower, this.title, this.sub);

    this.basket = new BasketHud(engine.tweens, bus, rewards.total, this);
    this.root.add(this.basket.root);

    for (const level of levels.levels) {
      const g = this.buildCard(level);
      this.root.add(g);
      this.cards.push({ level, group: g });
    }

    this.credit = text('Hình minh hoạ tạm: Twemoji © Twitter/X & contributors, CC-BY 4.0', { size: 14, color: '#4f7a35', weight: 600 });
    this.root.add(this.credit);
    this.relayout();

    // entrance
    this.cards.forEach((c, i) => {
      c.group.scale.setScalar(0.01);
      void engine.tweens.run(0.45, (k) => c.group.scale.setScalar(Math.max(0.01, k)), { ease: Ease.outBack, delay: 0.08 * i, owner: this });
    });
  }

  exit() {
    this.basket.destroy();
  }

  /** Landscape: one row of cards. Portrait: a 2-column grid. */
  relayout() {
    if (!this.title) return;
    const portrait = this.deps.engine.portrait;
    if (portrait) {
      this.flower.position.set(-300, 425, 0);
      this.title.position.set(0, 425, 0);
      this.sub.position.set(0, 358, 0);
      this.basket.root.position.set(312, 440, 0);
      this.basket.root.scale.setScalar(0.52);
      this.credit.position.set(0, -480, 0);
    } else {
      this.flower.position.set(-300, 300, 0);
      this.title.position.set(0, 305, 0);
      this.sub.position.set(0, 240, 0);
      this.basket.root.position.set(420, 300, 0);
      this.basket.root.scale.setScalar(0.7);
      this.credit.position.set(0, -360, 0);
    }
    const n = this.cards.length;
    const cols = portrait ? 2 : n;
    const rows = Math.ceil(n / cols);
    this.cards.forEach((c, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = (col - (cols - 1) / 2) * (CARD_W + 30);
      const y = portrait ? 120 - (row - (rows - 1) / 2) * (CARD_H + 34) - 155 : -20;
      c.group.position.set(x, y, 0);
    });
  }

  private buildCard(level: LevelDef): THREE.Group {
    const g = new THREE.Group();
    g.add(panel(CARD_W, CARD_H, 28, 0xffffff, 0x9ccc65, 8));

    // mini board preview
    const n = level.sudoku.size;
    const preview = new THREE.Group();
    const cs = 132 / n;
    preview.add(roundedRect(cs * n + 12, cs * n + 12, 14, 0x8d6e63));
    const sample = SYMBOL_SETS[level.symbolSets[0]].symbols;
    const blanks = level.sudoku.mode === 'single_target' ? [[n - 1, 1]] : n === 2 ? [[1, 1]] : [[0, 1], [1, 2], [2, 0]];
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) {
        const x = (c - (n - 1) / 2) * cs;
        const y = ((n - 1) / 2 - r) * cs;
        const isBlank = blanks.some(([br, bc]) => br === r && bc === c);
        const bg = roundedRect(cs - 6, cs - 6, 8, isBlank ? 0xfff1b8 : 0xffffff);
        bg.position.set(x, y, 0);
        preview.add(bg);
        if (isBlank) {
          const q = text('?', { size: cs * 0.55, color: '#a33b6d', weight: 900 });
          q.position.set(x, y, 0);
          preview.add(q);
        } else if (level.sudoku.mode === 'fill_all' || (r + c) % 2 === 0) {
          const pic = picture(sample[(r + c) % n].image, cs * 0.7);
          pic.position.set(x, y, 0);
          preview.add(pic);
        }
      }
    preview.position.set(0, 46, 0);
    g.add(preview);

    const title = text(level.title, { size: 30, color: '#3e6b23', maxWidth: CARD_W - 20 });
    title.position.set(0, -60, 0);
    const sub = text(level.subtitle, { size: 17, color: '#6d8b58', weight: 700, maxWidth: CARD_W - 24 });
    sub.position.set(0, -94, 0);
    const solved = this.deps.levels.progressOf(level.id).solved;
    const star = picture(UI_IMAGES.star, 26);
    star.position.set(-22, -124, 0);
    const count = text(String(solved), { size: 22, color: '#ff8f00' });
    count.position.set(14, -124, 0);
    g.add(title, sub, star, count);
    return g;
  }

  pointerDown(p: Vec2) {
    this.deps.sfx.unlock();
    if (this.busy) return;
    const card = this.cards.find((c) => hit(c.group, CARD_W, CARD_H, p, 6));
    if (!card) return;
    this.busy = true;
    this.deps.sfx.play('tap');
    void pop(this.deps.engine.tweens, card.group, 0.08, 0.25, this).then(async () => {
      await this.deps.engine.tweens.run(0.2, (k) => setOpacity(this.root, 1 - k), { owner: this });
      this.deps.onPlay(card.level);
    });
  }
}
