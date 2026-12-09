import * as THREE from 'three';
import { EventBus, GameEvents } from '../../../core/events';
import { UI_IMAGES } from '../../../data/symbolSets';
import { Engine, Screen, Vec2 } from '../../../render/engine';
import { circle, dispose, panel, picture, roundedRect, setOpacity, text } from '../../../render/shapes';
import { Ease } from '../../../render/tween';
import { BasketHud, hit, iconButton, pop, worldPos } from '../../../render/ui';
import { LevelManager, SudokuRound } from '../../../systems/levelManager';
import { RewardManager } from '../../../systems/rewardManager';
import { Sfx } from '../../../systems/sfx';
import { LevelDef } from '../../../data/levels';
import { SudokuSession } from '../session';
import { Cell, Line } from '../types';

export interface SudokuDeps {
  engine: Engine;
  bus: EventBus<GameEvents>;
  levels: LevelManager;
  rewards: RewardManager;
  sfx: Sfx;
  onHome: () => void;
}

/* ---------- layout (1024×768 artboard, origin at centre) ---------- */
const BOARD_X = -120;
const BOARD_Y = 45;
const TRAY_Y = -295;
const TRAY_CARD = 124;
const CHECK_POS = new THREE.Vector2(385, -280);
const CHECK_R = 66;
const BASKET_POS = new THREE.Vector2(385, 110);

const COLORS = {
  boardBorder: 0x8d6e63,
  boardFill: 0xfff3d6,
  cell: 0xffffff,
  target: 0xfff1b8,
  hover: 0xffe082,
  question: '#a33b6d',
  line: 0xffc107,
  wrong: 0xff7043,
  checkOn: 0x43a047,
  checkOff: 0xb0bec5,
  trayBorder: 0x9ccc65,
  traySelected: 0xff9800,
};

interface CellView {
  cell: Cell;
  isTarget: boolean;
  bg: THREE.Mesh;
  question: THREE.Mesh | null;
  pic: THREE.Mesh | null;
  pos: THREE.Vector2;
}

interface TrayItem {
  symbol: number;
  group: THREE.Group;
  border: THREE.Mesh;
}

interface DragState {
  pointerId: number;
  symbol: number;
  ghost: THREE.Mesh;
  fromCell: Cell | null;
  fromTray: TrayItem | null;
  start: Vec2;
  moved: boolean;
  offsetY: number;
}

export class SudokuScreen implements Screen {
  readonly root = new THREE.Group();
  private round!: SudokuRound;
  private session!: SudokuSession;
  private cellSize = 140;

  // layers (draw order = add order)
  private boardRoot = new THREE.Group();
  private boardShake = new THREE.Group();
  private cellLayer = new THREE.Group();
  private lineLayer = new THREE.Group();
  private picLayer = new THREE.Group();
  private trayRoot = new THREE.Group();
  private fxLayer = new THREE.Group();
  private dragLayer = new THREE.Group();

  private cells: CellView[] = [];
  private tray: TrayItem[] = [];
  private checkBtn = new THREE.Group();
  private checkFill!: THREE.Mesh;
  private attemptDots: THREE.Mesh[] = [];
  private homeBtn!: THREE.Group;
  private basket!: BasketHud;
  private drag: DragState | null = null;
  private selected: TrayItem | null = null;
  private busy = false;
  private hoverCell: CellView | null = null;
  private time = 0;

  constructor(private level: LevelDef, private deps: SudokuDeps) {}

  /* ================================================================ */
  /*  lifecycle                                                        */
  /* ================================================================ */

  enter() {
    const { engine, bus, rewards } = this.deps;

    this.homeBtn = iconButton(UI_IMAGES.home, 38);
    this.homeBtn.position.set(-455, 320, 0);

    const title = text(this.level.title, { size: 36, color: '#3e6b23', stroke: '#ffffff', strokeWidth: 8 });
    title.position.set(BOARD_X, 330, 0);

    this.buildCheckButton();
    this.buildAttempts();

    this.basket = new BasketHud(engine.tweens, bus, rewards.total, this);
    this.basket.root.position.set(BASKET_POS.x, BASKET_POS.y, 0);

    this.boardRoot.position.set(BOARD_X, BOARD_Y, 0);
    this.boardRoot.add(this.boardShake);

    this.root.add(this.homeBtn, title, this.basket.root, this.boardRoot, this.trayRoot, this.checkBtn, this.fxLayer, this.dragLayer);
    void this.startRound(true);
  }

  exit() {
    this.basket.destroy();
  }

  update(dt: number) {
    this.time += dt;
    // gentle "breathing" on the Check button when it can be pressed
    if (this.session?.canCheck() && !this.busy) this.checkBtn.scale.setScalar(1 + 0.04 * Math.sin(this.time * 4));
    else this.checkBtn.scale.setScalar(1);
    // pulse highlighted lines
    this.lineLayer.children.forEach((o) => setOpacity(o, 0.55 + 0.35 * Math.sin(this.time * 5)));
    // selected tray item bobs
    this.tray.forEach((t) => (t.group.position.y = t === this.selected ? TRAY_Y + 14 + 4 * Math.sin(this.time * 6) : TRAY_Y));
  }

  /* ================================================================ */
  /*  building                                                         */
  /* ================================================================ */

  private async startRound(first: boolean) {
    this.busy = true;
    if (!first) {
      await this.deps.engine.tweens.run(
        0.35,
        (k) => {
          this.boardRoot.position.x = BOARD_X - k * 900;
          setOpacity(this.trayRoot, 1 - k);
        },
        { ease: Ease.inQuad, owner: this },
      );
    }
    this.clearBoard();
    this.round = this.deps.levels.nextRound(this.level);
    this.session = new SudokuSession(this.round.puzzle, this.level.maxAttempts);
    this.buildBoard();
    this.buildTray();
    this.updateAttempts();
    this.updateCheck();

    this.boardRoot.position.x = BOARD_X + (first ? 0 : 900);
    await this.deps.engine.tweens.run(
      first ? 0.45 : 0.5,
      (k) => {
        if (first) this.boardRoot.scale.setScalar(0.85 + 0.15 * k);
        else this.boardRoot.position.x = BOARD_X + (1 - k) * 900;
        setOpacity(this.trayRoot, k);
        if (first) setOpacity(this.boardRoot, k);
      },
      { ease: Ease.outBack, owner: this },
    );
    this.boardRoot.position.x = BOARD_X;
    this.boardRoot.scale.setScalar(1);
    this.busy = false;
  }

  private clearBoard() {
    for (const layer of [this.boardShake, this.trayRoot]) {
      [...layer.children].forEach((c) => {
        layer.remove(c);
        dispose(c);
      });
    }
    this.cellLayer = new THREE.Group();
    this.lineLayer = new THREE.Group();
    this.picLayer = new THREE.Group();
    this.cells = [];
    this.tray = [];
    this.selected = null;
    this.hoverCell = null;
  }

  private buildBoard() {
    const n = this.round.puzzle.size;
    this.cellSize = Math.min(170, Math.floor(430 / n));
    const cs = this.cellSize;
    const boardW = cs * n + 24;
    const board = panel(boardW, boardW, 26, COLORS.boardFill, COLORS.boardBorder, 10);
    this.boardShake.add(board, this.cellLayer, this.lineLayer, this.picLayer);

    const { puzzle, symbols } = this.round;
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) {
        const pos = new THREE.Vector2((c - (n - 1) / 2) * cs, ((n - 1) / 2 - r) * cs);
        const isTarget = puzzle.targets.some((t) => t.r === r && t.c === c);
        const bg = roundedRect(cs - 10, cs - 10, 16, isTarget ? COLORS.target : COLORS.cell);
        bg.position.set(pos.x, pos.y, 0);
        this.cellLayer.add(bg);
        const view: CellView = { cell: { r, c }, isTarget, bg, question: null, pic: null, pos };
        const given = puzzle.givens[r][c];
        if (given != null) {
          view.pic = picture(symbols[given].image, cs * 0.74);
          view.pic.position.set(pos.x, pos.y, 0);
          this.picLayer.add(view.pic);
        } else if (isTarget) {
          // single "?" cell is very visible; in fill-all mode empty slots are softer
          const strong = puzzle.mode === 'single_target';
          view.question = text('?', { size: cs * (strong ? 0.62 : 0.45), color: COLORS.question, weight: 900 });
          view.question.position.set(pos.x, pos.y, 0);
          if (!strong) (view.question.material as THREE.MeshBasicMaterial).opacity = 0.3;
          this.picLayer.add(view.question);
        }
        this.cells.push(view);
      }
  }

  private buildTray() {
    const { symbols } = this.round;
    const n = symbols.length;
    const gap = TRAY_CARD + 28;
    symbols.forEach((sym, i) => {
      const g = new THREE.Group();
      const card = panel(TRAY_CARD, TRAY_CARD, 24, 0xffffff, COLORS.trayBorder, 7);
      const border = card.getObjectByName('border') as THREE.Mesh;
      g.add(card, picture(sym.image, TRAY_CARD * 0.78));
      g.position.set(BOARD_X + (i - (n - 1) / 2) * gap, TRAY_Y, 0);
      this.trayRoot.add(g);
      this.tray.push({ symbol: i, group: g, border });
    });
  }

  private buildCheckButton() {
    const shadow = circle(CHECK_R + 6, 0x000000, 0.15);
    shadow.position.y = -7;
    const ring = circle(CHECK_R + 6, 0xffffff);
    this.checkFill = circle(CHECK_R, COLORS.checkOff);
    const tick = text('✓', { size: 86, color: '#ffffff', weight: 900 });
    tick.position.y = 4;
    this.checkBtn.add(shadow, ring, this.checkFill, tick);
    this.checkBtn.position.set(CHECK_POS.x, CHECK_POS.y, 0);
  }

  private buildAttempts() {
    const g = new THREE.Group();
    for (let i = 0; i < this.level.maxAttempts; i++) {
      const dot = circle(13, 0x66bb6a);
      dot.position.set((i - (this.level.maxAttempts - 1) / 2) * 38, 0, 0);
      g.add(circle(17, 0xffffff).translateX(dot.position.x), dot);
      this.attemptDots.push(dot);
    }
    g.position.set(CHECK_POS.x, CHECK_POS.y + CHECK_R + 46, 0);
    this.root.add(g);
  }

  private updateAttempts() {
    const left = this.session.maxAttempts - this.session.wrongAttempts;
    this.attemptDots.forEach((d, i) => ((d.material as THREE.MeshBasicMaterial).color.set(i < left ? 0x66bb6a : 0xcfd8dc)));
  }

  private updateCheck() {
    const on = this.session.canCheck();
    (this.checkFill.material as THREE.MeshBasicMaterial).color.set(on ? COLORS.checkOn : COLORS.checkOff);
  }

  /* ================================================================ */
  /*  input: drag & drop + tap-to-place                                */
  /* ================================================================ */

  pointerDown(p: Vec2, e: PointerEvent) {
    this.deps.sfx.unlock();
    if (this.drag) return; // one finger at a time
    if (hit(this.homeBtn, 90, 90, p, 10)) {
      this.deps.sfx.play('tap');
      this.deps.onHome();
      return;
    }
    if (this.busy) return;

    if (hit(this.checkBtn, CHECK_R * 2, CHECK_R * 2, p, 8)) {
      if (this.session.canCheck()) void this.doCheck();
      else void this.nudgeEmptyTargets();
      return;
    }

    const offsetY = e.pointerType === 'touch' ? 46 : 0; // keep the picture visible above the finger
    const trayItem = this.tray.find((t) => hit(t.group, TRAY_CARD, TRAY_CARD, p, 10));
    if (trayItem) {
      this.startDrag(e.pointerId, trayItem.symbol, p, worldPos(trayItem.group), null, trayItem, offsetY);
      return;
    }

    const view = this.cellAt(p);
    if (view?.isTarget) {
      const current = this.session.get(view.cell);
      if (current != null) {
        // pick the picture back up from the board
        const from = worldPos(view.pic!);
        this.setCell(view, null);
        this.startDrag(e.pointerId, current, p, from, view.cell, null, offsetY);
      } else if (this.selected) {
        this.placeAt(view, this.selected.symbol);
        this.select(null);
      } else {
        void pop(this.deps.engine.tweens, view.bg, 0.08, 0.25, this);
      }
      return;
    }
    this.select(null);
  }

  pointerMove(p: Vec2, e: PointerEvent) {
    const d = this.drag;
    if (!d || d.pointerId !== e.pointerId) return;
    if (!d.moved && Math.hypot(p.x - d.start.x, p.y - d.start.y) > 14) d.moved = true;
    if (!d.moved) return;
    d.ghost.position.set(p.x, p.y + d.offsetY, 0);
    this.setHover(this.dropTargetFor(d.ghost.position));
  }

  pointerUp(p: Vec2, e: PointerEvent) {
    const d = this.drag;
    if (!d || d.pointerId !== e.pointerId) return;
    this.drag = null;
    this.setHover(null);

    if (!d.moved) {
      // a tap, not a drag
      this.removeGhost(d.ghost);
      if (d.fromTray) {
        this.deps.sfx.play('tap');
        this.select(this.selected === d.fromTray ? null : d.fromTray);
      } else if (d.fromCell) {
        // tapped a filled cell: replace with the selected picture, or take it out
        const view = this.viewOf(d.fromCell);
        if (this.selected && this.selected.symbol !== d.symbol) {
          this.placeAt(view, this.selected.symbol);
          this.select(null);
        } else {
          this.deps.sfx.play('pick');
          this.answerChanged();
        }
      }
      return;
    }

    const target = this.dropTargetFor(new THREE.Vector3(p.x, p.y + d.offsetY, 0));
    if (target) {
      this.removeGhost(d.ghost);
      this.placeAt(target, d.symbol);
    } else {
      // dropped outside the board: the picture goes back to the tray
      void this.flyBack(d);
      this.answerChanged();
    }
    this.select(null);
  }

  pointerCancel(e: PointerEvent) {
    const d = this.drag;
    if (!d || d.pointerId !== e.pointerId) return;
    this.drag = null;
    this.setHover(null);
    if (d.fromCell) this.placeAt(this.viewOf(d.fromCell), d.symbol, false);
    this.removeGhost(d.ghost);
  }

  private startDrag(pointerId: number, symbol: number, p: Vec2, from: THREE.Vector3, fromCell: Cell | null, fromTray: TrayItem | null, offsetY: number) {
    const ghost = picture(this.round.symbols[symbol].image, this.cellSize * 0.8);
    ghost.position.copy(from);
    this.dragLayer.add(ghost);
    this.drag = { pointerId, symbol, ghost, fromCell, fromTray, start: p, moved: false, offsetY };
    this.deps.sfx.play('pick');
    // lift effect
    void this.deps.engine.tweens.run(0.15, (k) => ghost.scale.setScalar(1 + 0.15 * k), { owner: this });
  }

  private removeGhost(ghost: THREE.Mesh) {
    this.dragLayer.remove(ghost);
    dispose(ghost);
  }

  private async flyBack(d: DragState) {
    const g = d.ghost;
    const from = g.position.clone();
    const item = this.tray.find((t) => t.symbol === d.symbol)!;
    const to = worldPos(item.group);
    await this.deps.engine.tweens.run(
      0.3,
      (k) => {
        g.position.lerpVectors(from, to, k);
        g.scale.setScalar(1.15 - 0.4 * k);
        setOpacity(g, 1 - k * 0.8);
      },
      { owner: this },
    );
    this.removeGhost(g);
  }

  private select(item: TrayItem | null) {
    this.selected = item;
    this.tray.forEach((t) => (t.border.material as THREE.MeshBasicMaterial).color.set(t === item ? COLORS.traySelected : COLORS.trayBorder));
  }

  private cellAt(p: Vec2): CellView | null {
    return this.cells.find((v) => hit(v.bg, this.cellSize, this.cellSize, p)) ?? null;
  }

  /** Target cell for a dropped picture: the cell under it, or the nearest target cell within reach. */
  private dropTargetFor(pt: THREE.Vector3): CellView | null {
    let best: CellView | null = null;
    let bestD = this.cellSize * 0.75;
    for (const v of this.cells) {
      if (!v.isTarget) continue;
      const d = worldPos(v.bg).distanceTo(new THREE.Vector3(pt.x, pt.y, 0));
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  private setHover(v: CellView | null) {
    if (this.hoverCell === v) return;
    if (this.hoverCell) {
      (this.hoverCell.bg.material as THREE.MeshBasicMaterial).color.set(COLORS.target);
      this.hoverCell.bg.scale.setScalar(1);
    }
    this.hoverCell = v;
    if (v) {
      (v.bg.material as THREE.MeshBasicMaterial).color.set(COLORS.hover);
      v.bg.scale.setScalar(1.05);
    }
  }

  private viewOf(cell: Cell): CellView {
    return this.cells.find((v) => v.cell.r === cell.r && v.cell.c === cell.c)!;
  }

  private placeAt(view: CellView, symbol: number, withSound = true) {
    this.setCell(view, symbol);
    if (withSound) this.deps.sfx.play('drop');
    if (view.pic) {
      const pic = view.pic;
      void this.deps.engine.tweens.run(0.3, (k) => pic.scale.setScalar(0.6 + 0.4 * k), { ease: Ease.outBack, owner: this });
    }
    this.answerChanged();
  }

  /** Update model + view of one target cell. No checking happens here (by design). */
  private setCell(view: CellView, symbol: number | null) {
    this.session.place(view.cell, symbol);
    if (view.pic) {
      this.picLayer.remove(view.pic);
      dispose(view.pic);
      view.pic = null;
    }
    if (symbol != null) {
      view.pic = picture(this.round.symbols[symbol].image, this.cellSize * 0.74);
      view.pic.position.set(view.pos.x, view.pos.y, 0);
      this.picLayer.add(view.pic);
    }
    if (view.question) view.question.visible = symbol == null;
  }

  private answerChanged() {
    this.clearLines();
    this.updateCheck();
  }

  /* ================================================================ */
  /*  Check + feedback                                                 */
  /* ================================================================ */

  private async doCheck() {
    this.busy = true;
    this.select(null);
    const outcome = this.session.check();
    const { result } = outcome;
    this.updateAttempts();
    const { tweens } = this.deps.engine;

    if (outcome.feedback === 'solved') {
      this.deps.sfx.play('correct');
      await Promise.all([this.celebrateBoard(), this.sparkles()]);
      const rewardItems = await this.flyAnswersToBasket();
      this.deps.bus.emit('puzzle:solved', {
        gameId: 'sudoku',
        levelId: this.level.id,
        rewardItems,
        attemptsUsed: outcome.attempt,
      });
      await this.banner('Giỏi quá!', '#ff8f00');
      await this.startRound(false);
      return;
    }

    this.deps.sfx.play(outcome.feedback === 'failed' ? 'fail' : 'wrong');
    const wrongPics = result.wrongCells.map((c) => this.viewOf(c).pic).filter((p): p is THREE.Mesh => !!p);
    const anims = [this.shakeBoard(), ...wrongPics.map((p) => this.wobble(p))];
    if (outcome.feedback === 'highlight') this.showLines(result.hintLines);
    await Promise.all(anims);

    if (outcome.feedback === 'failed') {
      // penalty is applied by the RewardManager; the game only reports the result
      this.deps.bus.emit('puzzle:failed', { gameId: 'sudoku', levelId: this.level.id });
      await tweens.wait(0.5);
      await this.banner('Mình thử câu khác nhé!', '#5c9ce6');
      await this.startRound(false);
      return;
    }
    this.busy = false;
  }

  private shakeBoard() {
    return this.deps.engine.tweens.run(
      0.5,
      (_k, t) => {
        this.boardShake.position.x = Math.sin(t * Math.PI * 8) * 14 * (1 - t);
      },
      { ease: Ease.linear, owner: this },
    );
  }

  private wobble(pic: THREE.Mesh) {
    return this.deps.engine.tweens.run(
      0.7,
      (_k, t) => {
        pic.rotation.z = Math.sin(t * Math.PI * 6) * 0.35 * (1 - t);
      },
      { ease: Ease.linear, owner: this },
    );
  }

  /** Tell the child which cells are still empty when Check is not yet allowed. */
  private async nudgeEmptyTargets() {
    this.deps.sfx.play('tap');
    const empty = this.cells.filter((v) => v.isTarget && this.session.get(v.cell) == null);
    await Promise.all(empty.map((v) => pop(this.deps.engine.tweens, v.bg, 0.1, 0.35, this)));
  }

  private showLines(lines: Line[]) {
    this.clearLines();
    const n = this.round.puzzle.size;
    const cs = this.cellSize;
    for (const l of lines) {
      const long = cs * n - 4;
      const m =
        l.kind === 'row'
          ? roundedRect(long, cs - 4, 20, COLORS.line, 0.45)
          : roundedRect(cs - 4, long, 20, COLORS.line, 0.45);
      if (l.kind === 'row') m.position.set(0, ((n - 1) / 2 - l.index) * cs, 0);
      else m.position.set((l.index - (n - 1) / 2) * cs, 0, 0);
      this.lineLayer.add(m);
    }
  }

  private clearLines() {
    [...this.lineLayer.children].forEach((c) => {
      this.lineLayer.remove(c);
      dispose(c);
    });
  }

  private async celebrateBoard() {
    const border = this.boardShake.getObjectByName('border') as THREE.Mesh | undefined;
    const mat = border?.material as THREE.MeshBasicMaterial | undefined;
    const from = new THREE.Color(COLORS.boardBorder);
    const gold = new THREE.Color(0xffc107);
    await this.deps.engine.tweens.run(
      0.9,
      (_k, t) => {
        mat?.color.copy(from).lerp(gold, Math.sin(Math.PI * Math.min(1, t * 1.4)));
        this.boardShake.scale.setScalar(1 + 0.05 * Math.sin(Math.PI * t));
      },
      { ease: Ease.linear, owner: this },
    );
    mat?.color.copy(gold);
  }

  private async sparkles() {
    const n = this.round.puzzle.size;
    const radius = (this.cellSize * n) / 2 + 30;
    const center = worldPos(this.boardRoot);
    const jobs: Promise<void>[] = [];
    for (let i = 0; i < 14; i++) {
      const s = picture(i % 2 ? UI_IMAGES.sparkle : UI_IMAGES.star, 34 + (i % 3) * 12);
      const a = (i / 14) * Math.PI * 2;
      s.position.copy(center);
      this.fxLayer.add(s);
      jobs.push(
        this.deps.engine.tweens
          .run(
            0.9,
            (k) => {
              const r = radius * (0.3 + 0.9 * k);
              s.position.set(center.x + Math.cos(a) * r, center.y + Math.sin(a) * r, 0);
              s.rotation.z = k * 3;
              setOpacity(s, k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4);
            },
            { delay: (i % 4) * 0.05, owner: this },
          )
          .then(() => {
            this.fxLayer.remove(s);
            dispose(s);
          }),
      );
    }
    await Promise.all(jobs);
  }

  /** The answer pictures fly in an arc into the basket. Returns their symbol ids (the reward). */
  private async flyAnswersToBasket(): Promise<string[]> {
    const ids: string[] = [];
    const target = this.basket.target;
    const jobs = this.session.puzzle.targets.map(async (cell, i) => {
      const view = this.viewOf(cell);
      const sym = this.round.symbols[this.session.get(cell)!];
      ids.push(sym.id);
      if (!view.pic) return;
      const from = worldPos(view.pic);
      const flyer = picture(sym.image, this.cellSize * 0.74);
      flyer.position.copy(from);
      this.fxLayer.add(flyer);
      view.pic.visible = false;
      await this.deps.engine.tweens.run(
        0.8,
        (k) => {
          flyer.position.set(
            from.x + (target.x - from.x) * k,
            from.y + (target.y - from.y) * k + Math.sin(Math.PI * k) * 160,
            0,
          );
          flyer.scale.setScalar(1 - 0.55 * k);
          flyer.rotation.z = k * Math.PI * 2;
        },
        { ease: Ease.inOutQuad, delay: i * 0.12, owner: this },
      );
      this.fxLayer.remove(flyer);
      dispose(flyer);
      this.deps.sfx.play('reward');
    });
    await Promise.all(jobs);
    return ids;
  }

  private async banner(msg: string, color: string) {
    const t = text(msg, { size: 64, color: '#ffffff', stroke: color, strokeWidth: 14, maxWidth: 820 });
    t.position.set(BOARD_X + 60, BOARD_Y, 0);
    this.fxLayer.add(t);
    const base = t.scale.x;
    await this.deps.engine.tweens.run(0.45, (k) => t.scale.setScalar(base * k), { ease: Ease.outBack, owner: this });
    await this.deps.engine.tweens.wait(0.8);
    await this.deps.engine.tweens.run(0.25, (k) => setOpacity(t, 1 - k), { owner: this });
    this.fxLayer.remove(t);
    dispose(t);
  }
}
