import * as THREE from 'three';
import { EventBus, GameEvents } from '../../../core/events';
import { BalanceLevel } from '../../../data/levels';
import { Engine, Screen, Vec2 } from '../../../render/engine';
import { circle, dispose, panel, picture, setOpacity, text } from '../../../render/shapes';
import { Ease } from '../../../render/tween';
import { hit, pop, worldPos } from '../../../render/ui';
import { BalanceRound, LevelManager } from '../../../systems/levelManager';
import { RewardManager } from '../../../systems/rewardManager';
import { Sfx } from '../../../systems/sfx';
import { GameHud, HudLayout } from '../../shared/GameHud';
import { BalanceSession } from '../session';
import { COMPACT_SCALE, ScaleView } from './ScaleView';

export interface BalanceDeps {
  engine: Engine;
  bus: EventBus<GameEvents>;
  levels: LevelManager;
  rewards: RewardManager;
  sfx: Sfx;
  onHome: () => void;
}

interface Layout extends HudLayout {
  /** base of the big question scale */
  scale: Vec2;
  /** clue cards: first position and step between them */
  clues: Vec2;
  clueStep: Vec2;
  tray: Vec2;
}

const LANDSCAPE: Layout = {
  home: { x: -455, y: 320 },
  title: { x: 0, y: 330 },
  basket: { x: 415, y: 230 },
  basketScale: 0.85,
  check: { x: 405, y: -280 },
  attempts: { x: 405, y: -168 },
  clues: { x: -345, y: 185 },
  clueStep: { x: 0, y: -186 },
  scale: { x: 115, y: -160 },
  tray: { x: 160, y: -295 },
};

const PORTRAIT: Layout = {
  home: { x: -320, y: 445 },
  title: { x: 0, y: 450 },
  basket: { x: 292, y: 430 },
  basketScale: 0.68,
  check: { x: 0, y: -428 },
  attempts: { x: 0, y: -334 },
  clues: { x: -245, y: 262 },
  clueStep: { x: 245, y: 0 },
  scale: { x: 0, y: -105 },
  tray: { x: 40, y: -232 },
};

const CLUE_W = 236;
const CLUE_H = 168;
const CLUE_SCALE = 0.7;
const TRAY_CARD = 124;
const MAX_ON_PAN = 10;
const TILT = 0.2;

interface DragState {
  pointerId: number;
  ghost: THREE.Mesh;
  start: Vec2;
  moved: boolean;
  offsetY: number;
  fromPan: boolean;
}

export class BalanceScreen implements Screen {
  readonly root = new THREE.Group();
  private hud!: GameHud;
  private round!: BalanceRound;
  private session!: BalanceSession;

  /** everything that slides out / in between questions */
  private stage = new THREE.Group();
  private cluesRoot = new THREE.Group();
  private clueCards: { card: THREE.Group; border: THREE.Mesh }[] = [];
  private scale!: ScaleView;
  private trayCard = new THREE.Group();
  private minusBtn = new THREE.Group();
  private countBadge: THREE.Object3D | null = null;
  private dragLayer = new THREE.Group();
  private drag: DragState | null = null;
  private busy = false;
  private highlighted: number[] = [];
  private time = 0;

  constructor(private level: BalanceLevel, private deps: BalanceDeps) {}

  private get L(): Layout {
    return this.deps.engine.portrait ? PORTRAIT : LANDSCAPE;
  }

  /* ---------------- lifecycle ---------------- */

  enter() {
    const { engine, bus, rewards } = this.deps;
    this.hud = new GameHud(engine, bus, rewards.total, this.level.title, this.level.maxAttempts, this);
    this.stage.add(this.cluesRoot);
    this.root.add(this.hud.root, this.stage, this.hud.fx, this.dragLayer);
    this.relayout();
    void this.startRound(true);
  }

  exit() {
    this.hud.destroy();
  }

  relayout() {
    if (!this.hud) return;
    const L = this.L;
    this.hud.layout(L);
    this.clueCards.forEach((c, i) => c.card.position.set(L.clues.x + L.clueStep.x * i, L.clues.y + L.clueStep.y * i, 0));
    this.scale?.root.position.set(L.scale.x, L.scale.y, 0);
    this.trayCard.position.set(L.tray.x, L.tray.y, 0);
    this.minusBtn.position.set(L.tray.x - 140, L.tray.y, 0);
    this.updateCount();
  }

  update(dt: number) {
    this.time += dt;
    this.hud.update(dt, !!this.session?.canCheck() && !this.busy);
    for (const i of this.highlighted) {
      const b = this.clueCards[i]?.border.material as THREE.MeshBasicMaterial | undefined;
      b?.color.setHSL(0.12, 1, 0.5 + 0.12 * Math.sin(this.time * 6));
    }
  }

  /* ---------------- building ---------------- */

  private async startRound(first: boolean) {
    this.busy = true;
    const tw = this.deps.engine.tweens;
    if (!first) await tw.run(0.35, (k) => (this.stage.position.x = -1000 * k), { ease: Ease.inQuad, owner: this });
    this.clearStage();
    this.round = this.deps.levels.nextBalanceRound(this.level);
    this.session = new BalanceSession(this.round.puzzle, this.level.maxAttempts, MAX_ON_PAN);
    this.build();
    this.relayout();
    this.hud.setAttemptsLeft(this.level.maxAttempts);
    this.hud.setCheckEnabled(false);
    this.stage.position.x = first ? 0 : 1000;
    await tw.run(
      0.5,
      (k) => {
        if (first) setOpacity(this.stage, k);
        else this.stage.position.x = 1000 * (1 - k);
      },
      { ease: first ? Ease.outQuad : Ease.outBack, owner: this },
    );
    this.stage.position.x = 0;
    this.busy = false;
  }

  private clearStage() {
    [...this.stage.children].forEach((c) => {
      this.stage.remove(c);
      dispose(c);
    });
    this.cluesRoot = new THREE.Group();
    this.trayCard = new THREE.Group();
    this.minusBtn = new THREE.Group();
    this.countBadge = null;
    this.clueCards = [];
    this.highlighted = [];
  }

  private build() {
    const { puzzle, items } = this.round;
    // clue cards: small balanced scales
    this.stage.add(this.cluesRoot);
    puzzle.clues.forEach((c) => {
      const card = panel(CLUE_W, CLUE_H, 22, 0xffffff, 0xc5e1a5, 6);
      const border = card.getObjectByName('border') as THREE.Mesh;
      const sv = new ScaleView(COMPACT_SCALE);
      sv.setItems('left', items[c.left.item].image, c.left.count);
      sv.setItems('right', items[c.right.item].image, c.right.count);
      sv.root.scale.setScalar(CLUE_SCALE);
      sv.root.position.y = -CLUE_H / 2 + 12;
      card.add(sv.root);
      this.cluesRoot.add(card);
      this.clueCards.push({ card, border });
    });

    // the question scale
    this.scale = new ScaleView({ arm: 175, panW: 200, itemSize: 60 });
    const { left, ask } = puzzle.question;
    this.scale.setItems('left', items[left.item].image, left.count);
    this.scale.setPlaceholder('right', items[ask].image);
    this.stage.add(this.scale.root);

    // tray: the item to put on the pan (tap = +1) and a minus button
    this.trayCard.add(panel(TRAY_CARD, TRAY_CARD, 24, 0xffffff, 0x9ccc65, 7), picture(items[ask].image, TRAY_CARD * 0.76));
    const plus = new THREE.Group();
    plus.add(circle(22, 0xffffff), circle(19, 0x7cb342));
    const plusT = text('+', { size: 34, color: '#ffffff', weight: 900 });
    plusT.position.y = 2;
    plus.add(plusT);
    plus.position.set(TRAY_CARD / 2 - 6, TRAY_CARD / 2 - 6, 0);
    this.trayCard.add(plus);
    this.minusBtn.add(circle(46, 0xffffff), circle(41, 0xef9a9a));
    const minusT = text('−', { size: 60, color: '#ffffff', weight: 900 });
    minusT.position.y = 4;
    this.minusBtn.add(minusT);
    this.stage.add(this.trayCard, this.minusBtn);
  }

  /** Number shown next to the right pan, so children practise counting. */
  private updateCount() {
    if (!this.scale) return;
    if (this.countBadge) {
      this.stage.remove(this.countBadge);
      dispose(this.countBadge);
      this.countBadge = null;
    }
    const n = this.session?.count ?? 0;
    this.minusBtn.visible = n > 0;
    if (n === 0) return;
    const g = new THREE.Group();
    g.add(circle(30, 0xffffff), circle(26, 0xff8f00));
    g.add(text(String(n), { size: 32, color: '#ffffff' }));
    const p = this.scale.root.position;
    g.position.set(p.x + this.scale.arm + this.scale.panW / 2 + 40, p.y + 50, 0);
    this.stage.add(g);
    this.countBadge = g;
  }

  private refreshPan() {
    const { items, puzzle } = this.round;
    this.scale.setItems('right', items[puzzle.question.ask].image, this.session.count);
    this.scale.setPlaceholderVisible(this.session.count === 0);
    this.updateCount();
    this.hud.setCheckEnabled(this.session.canCheck());
  }

  /* ---------------- input ---------------- */

  pointerDown(p: Vec2, e: PointerEvent) {
    this.deps.sfx.unlock();
    if (this.drag) return;
    if (this.hud.hitHome(p)) {
      this.deps.sfx.play('tap');
      this.deps.onHome();
      return;
    }
    if (this.busy) return;
    if (this.hud.hitCheck(p)) {
      if (this.session.canCheck()) void this.doCheck();
      else {
        this.deps.sfx.play('tap');
        void pop(this.deps.engine.tweens, this.trayCard, 0.12, 0.35, this);
      }
      return;
    }
    if (this.minusBtn.visible && hit(this.minusBtn, 92, 92, p, 8)) {
      void this.removeOne();
      return;
    }
    const offsetY = e.pointerType === 'touch' ? 46 : 0;
    const image = this.round.items[this.round.puzzle.question.ask].image;
    if (hit(this.trayCard, TRAY_CARD, TRAY_CARD, p, 10)) {
      this.startDrag(e.pointerId, image, p, worldPos(this.trayCard), offsetY, false);
      return;
    }
    // touching the pile on the right pan picks one item up
    const panPos = this.scale.panWorld('right');
    if (this.session.count > 0 && Math.abs(p.x - panPos.x) < 110 && p.y > panPos.y - 70 && p.y < panPos.y + 150) {
      this.session.change(-1);
      this.changed();
      this.startDrag(e.pointerId, image, p, panPos, offsetY, true);
    }
  }

  pointerMove(p: Vec2, e: PointerEvent) {
    const d = this.drag;
    if (!d || d.pointerId !== e.pointerId) return;
    if (!d.moved && Math.hypot(p.x - d.start.x, p.y - d.start.y) > 14) d.moved = true;
    if (d.moved) d.ghost.position.set(p.x, p.y + d.offsetY, 0);
  }

  pointerUp(p: Vec2, e: PointerEvent) {
    const d = this.drag;
    if (!d || d.pointerId !== e.pointerId) return;
    this.drag = null;
    if (!d.moved) {
      if (d.fromPan) {
        // tap on the pan = take one off
        void this.flyGhost(d.ghost, worldPos(this.trayCard), false);
        this.deps.sfx.play('pick');
      } else {
        // tap on the tray = put one on
        void this.flyGhost(d.ghost, this.scale.panWorld('right'), true);
      }
      return;
    }
    const pan = this.scale.panWorld('right');
    const drop = new THREE.Vector3(p.x, p.y + d.offsetY, 0);
    if (drop.distanceTo(pan) < 150) void this.flyGhost(d.ghost, pan, true);
    else void this.flyGhost(d.ghost, worldPos(this.trayCard), false);
  }

  pointerCancel(e: PointerEvent) {
    const d = this.drag;
    if (!d || d.pointerId !== e.pointerId) return;
    this.drag = null;
    this.dragLayer.remove(d.ghost);
    dispose(d.ghost);
  }

  private startDrag(pointerId: number, image: string, p: Vec2, from: THREE.Vector3, offsetY: number, fromPan: boolean) {
    const ghost = picture(image, 64);
    ghost.position.copy(from);
    this.dragLayer.add(ghost);
    this.drag = { pointerId, ghost, start: p, moved: false, offsetY, fromPan };
    this.deps.sfx.play('pick');
    void this.deps.engine.tweens.run(0.15, (k) => ghost.scale.setScalar(1 + 0.2 * k), { owner: this });
  }

  /** Animate a dragged/tapped item to the pan (adds one) or back to the tray. */
  private async flyGhost(ghost: THREE.Mesh, to: THREE.Vector3, add: boolean) {
    if (add && this.session.count >= MAX_ON_PAN) {
      add = false;
      to = worldPos(this.trayCard);
      void pop(this.deps.engine.tweens, this.scale.root, 0.04, 0.3, this);
    }
    if (add) {
      // count immediately so fast taps are never lost
      this.session.change(1);
      this.deps.sfx.play('drop');
    }
    const from = ghost.position.clone();
    await this.deps.engine.tweens.run(
      0.22,
      (k) => {
        ghost.position.lerpVectors(from, to, k);
        if (!add) setOpacity(ghost, 1 - k * 0.8);
      },
      { owner: this },
    );
    this.dragLayer.remove(ghost);
    dispose(ghost);
    if (add) this.changed();
  }

  private async removeOne() {
    if (!this.session.change(-1)) return;
    this.deps.sfx.play('pick');
    const from = this.scale.panWorld('right');
    this.changed();
    const ghost = picture(this.round.items[this.round.puzzle.question.ask].image, 64);
    ghost.position.copy(from);
    this.dragLayer.add(ghost);
    await this.flyGhost(ghost, worldPos(this.trayCard), false);
  }

  /** Answer changed: the scale goes back to level (it only moves on Check). */
  private changed() {
    this.refreshPan();
    this.clearHighlight();
    if (this.scale.tilt !== 0) this.tiltTo(0, 0.35);
  }

  /* ---------------- check & feedback ---------------- */

  private tiltTo(target: number, duration = 0.9) {
    const from = this.scale.tilt;
    return this.deps.engine.tweens.run(duration, (k) => this.scale.setTilt(from + (target - from) * k), {
      ease: Ease.outElastic,
      owner: this,
    });
  }

  private async doCheck() {
    this.busy = true;
    const o = this.session.check();
    this.hud.setAttemptsLeft(o.attemptsLeft);
    const tw = this.deps.engine.tweens;
    const { items, puzzle } = this.round;

    if (o.feedback === 'solved') {
      this.deps.sfx.play('correct');
      // a little wobble, then perfectly level
      await tw.run(0.6, (_k, t) => this.scale.setTilt(Math.sin(t * Math.PI * 3) * 0.06 * (1 - t)), { ease: Ease.linear, owner: this });
      const center = worldPos(this.scale.root).add(new THREE.Vector3(0, 120, 0));
      const leftItem = items[puzzle.question.left.item];
      await Promise.all([
        this.hud.sparkles(center, 260),
        this.hud.flyToBasket(leftItem.image, this.scale.panWorld('left'), 60, 0.2, () => this.deps.sfx.play('reward')),
      ]);
      this.deps.bus.emit('puzzle:solved', {
        gameId: 'balance',
        levelId: this.level.id,
        rewardItems: [leftItem.id],
        attemptsUsed: this.level.maxAttempts - o.attemptsLeft + 1,
      });
      await this.hud.banner('Giỏi quá!', '#ff8f00', this.bannerPos());
      await this.startRound(false);
      return;
    }

    // wrong: the scale tips towards the heavier side (too few → left down)
    this.deps.sfx.play(o.feedback === 'failed' ? 'fail' : 'wrong');
    await this.tiltTo(o.tilt === -1 ? TILT : -TILT);
    if (o.feedback === 'highlight') this.highlightClues(puzzle.path);
    if (o.feedback === 'failed') {
      this.deps.bus.emit('puzzle:failed', { gameId: 'balance', levelId: this.level.id });
      await tw.wait(0.4);
      await this.hud.banner('Mình thử câu khác nhé!', '#5c9ce6', this.bannerPos());
      await this.startRound(false);
      return;
    }
    this.busy = false;
  }

  /** Second wrong try: glow the clue scales that lead to the answer. */
  private highlightClues(idx: number[]) {
    this.clearHighlight();
    this.highlighted = idx;
    idx.forEach((i) => void pop(this.deps.engine.tweens, this.clueCards[i].card, 0.08, 0.4, this));
  }

  private clearHighlight() {
    for (const i of this.highlighted) (this.clueCards[i]?.border.material as THREE.MeshBasicMaterial | undefined)?.color.set(0xc5e1a5);
    this.highlighted = [];
  }

  private bannerPos(): Vec2 {
    return { x: this.L.scale.x, y: this.L.scale.y + 160 };
  }
}
