import * as THREE from 'three';
import { EventBus, GameEvents } from '../../../core/events';
import { BalanceLevel } from '../../../data/levels';
import { Engine, Screen, Vec2 } from '../../../render/engine';
import { dispose, panel, picture, roundedRect, setOpacity, text } from '../../../render/shapes';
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

/**
 * Workbook page: balanced clue scales on one side, "A nặng bằng … B"
 * questions on the other, number cards to write the answers.
 */
interface Layout extends HudLayout {
  clues: Vec2;
  clueStep: Vec2;
  /** centre of the question rows, and the vertical space they may use */
  questions: Vec2;
  questionsHeight: number;
  numbers: Vec2;
}

const LANDSCAPE: Layout = {
  home: { x: -455, y: 320 },
  title: { x: 0, y: 330 },
  basket: { x: 425, y: 300 },
  basketScale: 0.62,
  check: { x: 405, y: -280 },
  attempts: { x: 405, y: -168 },
  clues: { x: -345, y: 176 },
  clueStep: { x: 0, y: -170 },
  questions: { x: 130, y: 60 },
  questionsHeight: 440,
  numbers: { x: -40, y: -300 },
};

const PORTRAIT: Layout = {
  home: { x: -320, y: 445 },
  title: { x: 0, y: 450 },
  basket: { x: 292, y: 430 },
  basketScale: 0.68,
  check: { x: 0, y: -432 },
  attempts: { x: 0, y: -340 },
  clues: { x: -245, y: 262 },
  clueStep: { x: 245, y: 0 },
  questions: { x: 0, y: -40 },
  questionsHeight: 400,
  numbers: { x: 0, y: -280 },
};

const CLUE_W = 236;
const CLUE_H = 156;
const ROW_W = 440;
const ROW_H = 76;
const BLANK_W = 84;
const NUM = 66;
const COLORS = { row: 0xffffff, rowWrong: 0xffe0b2, blank: 0xfff8e1, blankBorder: 0xbcaaa4, selected: 0xff9800, clue: 0xc5e1a5 };

interface QuestionRow {
  group: THREE.Group;
  bg: THREE.Mesh;
  heavy: THREE.Mesh;
  blank: THREE.Group;
  blankBorder: THREE.Mesh;
  value: THREE.Object3D | null;
}

interface DragState {
  pointerId: number;
  value: number;
  ghost: THREE.Object3D;
  start: Vec2;
  moved: boolean;
  offsetY: number;
}

export class BalanceScreen implements Screen {
  readonly root = new THREE.Group();
  private hud!: GameHud;
  private round!: BalanceRound;
  private session!: BalanceSession;

  /** everything that slides out / in between pages */
  private stage = new THREE.Group();
  private clueCards: { card: THREE.Group; border: THREE.Mesh }[] = [];
  private rows: QuestionRow[] = [];
  private numbers: { value: number; group: THREE.Group }[] = [];
  private dragLayer = new THREE.Group();
  private drag: DragState | null = null;
  private selected: number | null = null;
  private busy = false;
  private glowing: number[] = [];
  private time = 0;

  constructor(private level: BalanceLevel, private deps: BalanceDeps) {}

  private get L(): Layout {
    return this.deps.engine.portrait ? PORTRAIT : LANDSCAPE;
  }

  /* ---------------- lifecycle ---------------- */

  enter() {
    const { engine, bus, rewards } = this.deps;
    this.hud = new GameHud(engine, bus, rewards.total, this.level.title, this.level.maxAttempts, this, this.deps.sfx);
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
    const n = this.rows.length;
    const step = Math.min(ROW_H + 24, L.questionsHeight / Math.max(1, n));
    this.rows.forEach((r, i) => r.group.position.set(L.questions.x, L.questions.y + ((n - 1) / 2 - i) * step, 0));
    const m = this.numbers.length;
    const gap = NUM + 8;
    this.numbers.forEach((b, i) => b.group.position.set(L.numbers.x + (i - (m - 1) / 2) * gap, L.numbers.y, 0));
  }

  update(dt: number) {
    this.time += dt;
    this.hud.update(dt, !!this.session?.canCheck() && !this.busy);
    for (const i of this.glowing) {
      (this.clueCards[i]?.border.material as THREE.MeshBasicMaterial | undefined)?.color.setHSL(0.12, 1, 0.5 + 0.12 * Math.sin(this.time * 6));
    }
    this.rows.forEach((r, i) => r.blank.scale.setScalar(i === this.selected ? 1.06 + 0.03 * Math.sin(this.time * 6) : 1));
  }

  /* ---------------- building ---------------- */

  private async startRound(first: boolean) {
    this.busy = true;
    const tw = this.deps.engine.tweens;
    if (!first) await tw.run(0.35, (k) => (this.stage.position.x = -1000 * k), { ease: Ease.inQuad, owner: this });
    this.clearStage();
    this.round = this.deps.levels.nextBalanceRound(this.level);
    if (first) this.deps.sfx.say('introBalance');
    this.session = new BalanceSession(this.round.puzzle, this.level.maxAttempts);
    this.build();
    this.relayout();
    this.hud.setAttemptsLeft(this.level.maxAttempts);
    this.hud.setCheckEnabled(false);
    this.select(0);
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
    this.clueCards = [];
    this.rows = [];
    this.numbers = [];
    this.glowing = [];
    this.selected = null;
  }

  private build() {
    const { puzzle, items } = this.round;

    // clue scales, in chain order (like the book)
    for (const c of puzzle.clues) {
      const card = panel(CLUE_W, CLUE_H, 22, 0xffffff, COLORS.clue, 6);
      const border = card.getObjectByName('border') as THREE.Mesh;
      const sv = new ScaleView(COMPACT_SCALE);
      sv.setItems('left', items[c.left.item].image, c.left.count);
      sv.setItems('right', items[c.right.item].image, c.right.count);
      // shrink tall piles so they stay inside the card
      const rows = Math.ceil(Math.max(c.left.count, c.right.count) / (COMPACT_SCALE.perRow ?? 2));
      const k = Math.min(0.7, (CLUE_H - 26) / ScaleView.heightFor(rows, COMPACT_SCALE.itemSize ?? 60));
      sv.root.scale.setScalar(k);
      sv.root.position.y = -CLUE_H / 2 + 12;
      card.add(sv.root);
      this.stage.add(card);
      this.clueCards.push({ card, border });
    }

    // question rows: [heavy] nặng bằng [ … ] [light]
    for (const q of puzzle.questions) {
      const g = new THREE.Group();
      const bg = roundedRect(ROW_W, ROW_H, 20, COLORS.row, 0.92);
      const heavy = picture(items[q.heavy].image, 62);
      heavy.position.x = -ROW_W / 2 + 46;
      const label = text('nặng bằng', { size: 24, color: '#4e6b3a', weight: 800 });
      label.position.x = -ROW_W / 2 + 158;
      const blank = new THREE.Group();
      const blankBorder = roundedRect(BLANK_W + 8, ROW_H - 8, 16, COLORS.blankBorder);
      blank.add(blankBorder, roundedRect(BLANK_W, ROW_H - 16, 12, COLORS.blank));
      blank.position.x = ROW_W / 2 - 148;
      const light = picture(items[q.light].image, 62);
      light.position.x = ROW_W / 2 - 48;
      g.add(bg, heavy, label, blank, light);
      this.stage.add(g);
      this.rows.push({ group: g, bg, heavy, blank, blankBorder, value: null });
    }

    // number cards (1…9 like the book; fewer on the easy level)
    const maxN = this.level.balance.maxAnswer <= 4 ? 5 : 9;
    for (let v = 1; v <= maxN; v++) {
      const g = new THREE.Group();
      g.add(panel(NUM, NUM, 16, 0xffffff, 0x9ccc65, 5), text(String(v), { size: 42, color: '#e65100', weight: 900 }));
      this.stage.add(g);
      this.numbers.push({ value: v, group: g });
    }
  }

  private showValue(i: number) {
    const row = this.rows[i];
    if (row.value) {
      row.blank.remove(row.value);
      dispose(row.value);
      row.value = null;
    }
    const v = this.session.answers[i];
    if (v == null) return;
    row.value = text(String(v), { size: 46, color: '#e65100', weight: 900 });
    row.blank.add(row.value);
  }

  private select(i: number | null) {
    this.selected = i;
    this.rows.forEach((r, j) => (r.blankBorder.material as THREE.MeshBasicMaterial).color.set(j === i ? COLORS.selected : COLORS.blankBorder));
  }

  /** Write a number (no checking here, by design) and move to the next empty blank. */
  private setAnswer(i: number, v: number | null) {
    if (!this.session.set(i, v)) return;
    this.showValue(i);
    if (v != null) {
      this.deps.sfx.play('pop');
      this.deps.sfx.sayNumber(v);
      void pop(this.deps.engine.tweens, this.rows[i].blank, 0.15, 0.3, this);
    }
    (this.rows[i].bg.material as THREE.MeshBasicMaterial).color.set(COLORS.row);
    this.clearGlow();
    this.hud.setCheckEnabled(this.session.canCheck());
    const next = this.session.answers.findIndex((a, j) => a == null && j !== i);
    this.select(v == null ? i : next >= 0 ? next : null);
  }

  /* ---------------- input ---------------- */

  pointerDown(p: Vec2, e: PointerEvent) {
    this.deps.sfx.unlock();
    if (this.drag) return;
    if (this.hud.hitSound(p)) return;
    if (this.hud.hitHome(p)) {
      this.deps.sfx.play('tap');
      this.deps.onHome();
      return;
    }
    if (this.busy) return;
    if (this.hud.hitCheck(p)) {
      if (this.session.canCheck()) void this.doCheck();
      else this.nudgeEmpty();
      return;
    }
    const num = this.numbers.find((n) => hit(n.group, NUM, NUM, p, 4));
    if (num) {
      const ghost = new THREE.Group();
      ghost.add(panel(NUM, NUM, 16, 0xffffff, COLORS.selected, 5), text(String(num.value), { size: 42, color: '#e65100', weight: 900 }));
      ghost.position.copy(worldPos(num.group));
      ghost.visible = false;
      this.dragLayer.add(ghost);
      this.drag = { pointerId: e.pointerId, value: num.value, ghost, start: p, moved: false, offsetY: e.pointerType === 'touch' ? 46 : 0 };
      void pop(this.deps.engine.tweens, num.group, 0.12, 0.2, this);
      this.deps.sfx.playNumber(num.value);
      return;
    }
    const row = this.rows.findIndex((r) => hit(r.blank, BLANK_W + 10, ROW_H, p, 6));
    // tap anywhere else on a question row: hear the question
    const asked = row >= 0 ? -1 : this.rows.findIndex((r) => hit(r.bg, ROW_W, ROW_H, p));
    if (asked >= 0) {
      const { puzzle, items } = this.round;
      const q = puzzle.questions[asked];
      this.deps.sfx.play('select');
      this.deps.sfx.sayQuestion(items[q.heavy], items[q.light]);
      void pop(this.deps.engine.tweens, this.rows[asked].heavy, 0.15, 0.3, this);
      return;
    }
    if (row >= 0) {
      this.deps.sfx.play('select');
      // tapping the selected, filled blank again clears it
      if (row === this.selected && this.session.answers[row] != null) this.setAnswer(row, null);
      else this.select(row);
    }
  }

  pointerMove(p: Vec2, e: PointerEvent) {
    const d = this.drag;
    if (!d || d.pointerId !== e.pointerId) return;
    if (!d.moved && Math.hypot(p.x - d.start.x, p.y - d.start.y) > 14) {
      d.moved = true;
      d.ghost.visible = true;
      this.deps.sfx.play('pick');
    }
    if (d.moved) d.ghost.position.set(p.x, p.y + d.offsetY, 0);
  }

  pointerUp(p: Vec2, e: PointerEvent) {
    const d = this.drag;
    if (!d || d.pointerId !== e.pointerId) return;
    this.drag = null;
    this.dragLayer.remove(d.ghost);
    dispose(d.ghost);
    if (!d.moved) {
      // tap on a number: write it in the selected blank (or the first empty one)
      const target = this.selected ?? this.session.answers.findIndex((a) => a == null);
      if (target >= 0) this.setAnswer(target, d.value);
      return;
    }
    const drop = { x: p.x, y: p.y + d.offsetY };
    const row = this.rows.findIndex((r) => hit(r.blank, BLANK_W + 40, ROW_H + 10, drop));
    if (row >= 0) this.setAnswer(row, d.value);
  }

  pointerCancel(e: PointerEvent) {
    const d = this.drag;
    if (!d || d.pointerId !== e.pointerId) return;
    this.drag = null;
    this.dragLayer.remove(d.ghost);
    dispose(d.ghost);
  }

  private nudgeEmpty() {
    this.deps.sfx.play('nope');
    this.deps.sfx.say('fillAll');
    this.session.answers.forEach((a, i) => {
      if (a == null) void pop(this.deps.engine.tweens, this.rows[i].blank, 0.15, 0.35, this);
    });
  }

  /* ---------------- check & feedback ---------------- */

  private async doCheck() {
    this.busy = true;
    this.select(null);
    const o = this.session.check();
    this.hud.setAttemptsLeft(o.attemptsLeft);
    const tw = this.deps.engine.tweens;

    if (o.feedback === 'solved') {
      this.deps.sfx.play('correct');
      this.deps.sfx.say('praise');
      const { items, puzzle } = this.round;
      const prize = items[puzzle.questions[0].heavy];
      const center = new THREE.Vector3(this.L.questions.x, this.L.questions.y, 0);
      await Promise.all([
        this.hud.sparkles(center, 240),
        ...this.rows.map((r) => pop(tw, r.group, 0.05, 0.4, this)),
        this.hud.flyToBasket(prize.image, worldPos(this.rows[0].heavy), 62, 0.2, () => this.deps.sfx.play('reward')),
      ]);
      this.deps.bus.emit('puzzle:solved', {
        gameId: 'balance',
        levelId: this.level.id,
        rewardItems: [prize.id],
        attemptsUsed: this.level.maxAttempts - o.attemptsLeft + 1,
      });
      await this.hud.banner('Giỏi quá!', '#ff8f00', this.bannerPos());
      await this.startRound(false);
      return;
    }

    const { sfx } = this.deps;
    if (o.feedback === 'failed') {
      sfx.play('fail');
      sfx.say('newPage');
    } else {
      sfx.play('wrong');
      if (o.feedback === 'highlight') {
        void tw.wait(0.45).then(() => sfx.play('hint'));
        sfx.say('hint');
      } else sfx.say('tryAgain');
    }
    const rowsX = this.rows.map((r) => r.group.position.x);
    const shake = tw.run(
      0.5,
      (_k, t) => this.rows.forEach((r, i) => (r.group.position.x = rowsX[i] + Math.sin(t * Math.PI * 8) * 12 * (1 - t))),
      { ease: Ease.linear, owner: this },
    );
    const wobbles = o.wrong.map((i) =>
      tw.run(0.7, (_k, t) => (this.rows[i].blank.rotation.z = Math.sin(t * Math.PI * 6) * 0.3 * (1 - t)), { ease: Ease.linear, owner: this }),
    );
    if (o.feedback === 'highlight') {
      // point at the scales to look at again, and at the rows that are wrong
      this.glowing = o.hintClues;
      o.wrong.forEach((i) => (this.rows[i].bg.material as THREE.MeshBasicMaterial).color.set(COLORS.rowWrong));
      o.hintClues.forEach((i) => void pop(tw, this.clueCards[i].card, 0.08, 0.4, this));
    }
    await Promise.all([shake, ...wobbles]);

    if (o.feedback === 'failed') {
      this.deps.bus.emit('puzzle:failed', { gameId: 'balance', levelId: this.level.id });
      await tw.wait(0.3);
      await this.hud.banner('Mình thử trang khác nhé!', '#5c9ce6', this.bannerPos());
      await this.startRound(false);
      return;
    }
    // answers are kept; select the first wrong one so the child can fix it
    this.select(o.wrong[0] ?? null);
    this.busy = false;
  }

  private clearGlow() {
    for (const i of this.glowing) (this.clueCards[i]?.border.material as THREE.MeshBasicMaterial | undefined)?.color.set(COLORS.clue);
    this.glowing = [];
  }

  private bannerPos(): Vec2 {
    return { x: this.deps.engine.portrait ? 0 : this.L.questions.x - 60, y: this.L.questions.y };
  }
}
