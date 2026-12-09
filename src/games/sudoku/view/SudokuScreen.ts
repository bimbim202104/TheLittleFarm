import * as THREE from 'three';
import { EventBus, GameEvents } from '../../../core/events';
import { Engine, Screen, Vec2 } from '../../../render/engine';
import { dispose, panel, picture, roundedRect, setOpacity, text } from '../../../render/shapes';
import { Ease } from '../../../render/tween';
import { hit, pop, worldPos } from '../../../render/ui';
import { LevelManager, SudokuRound } from '../../../systems/levelManager';
import { RewardManager } from '../../../systems/rewardManager';
import { Sfx } from '../../../systems/sfx';
import { SudokuLevel } from '../../../data/levels';
import { GameHud, HudLayout } from '../../shared/GameHud';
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

/* ---------- layouts (origin at centre, y up) ---------- */
interface Layout extends HudLayout {
  board: Vec2;
  /** tray row: centre x and y */
  tray: Vec2;
}

const TRAY_CARD = 124;

/** iPad held sideways: 1024×768 – board left, basket and ✓ on the right. */
const LANDSCAPE: Layout = {
  board: { x: -120, y: 45 },
  title: { x: -120, y: 330 },
  home: { x: -455, y: 320 },
  tray: { x: -120, y: -295 },
  check: { x: 385, y: -280 },
  attempts: { x: 385, y: -168 },
  basket: { x: 385, y: 110 },
  basketScale: 1,
};

/** iPad / phone held upright: 768×1024 – everything stacked in one column. */
const PORTRAIT: Layout = {
  board: { x: 0, y: 118 },
  title: { x: 0, y: 450 },
  home: { x: -320, y: 445 },
  tray: { x: 0, y: -232 },
  check: { x: 0, y: -428 },
  attempts: { x: 0, y: -334 },
  basket: { x: 292, y: 430 },
  basketScale: 0.68,
};

const COLORS = {
  boardBorder: 0x8d6e63,
  boardFill: 0xfff3d6,
  cell: 0xffffff,
  target: 0xfff1b8,
  hover: 0xffe082,
  question: '#a33b6d',
  line: 0xffc107,
  wrong: 0xff7043,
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
  private hud!: GameHud;
  private drag: DragState | null = null;
  private selected: TrayItem | null = null;
  private busy = false;
  private hoverCell: CellView | null = null;
  private time = 0;

  constructor(private level: SudokuLevel, private deps: SudokuDeps) {}

  /* ================================================================ */
  /*  lifecycle                                                        */
  /* ================================================================ */

  enter() {
    const { engine, bus, rewards } = this.deps;

    this.hud = new GameHud(engine, bus, rewards.total, this.level.title, this.level.maxAttempts, this, this.deps.sfx);
    this.boardRoot.add(this.boardShake);

    this.root.add(this.hud.root, this.boardRoot, this.trayRoot, this.hud.fx, this.fxLayer, this.dragLayer);
    this.relayout();
    void this.startRound(true);
  }

  private get L(): Layout {
    return this.deps.engine.portrait ? PORTRAIT : LANDSCAPE;
  }

  /** Place everything for the current orientation (also called when the device turns). */
  relayout() {
    if (!this.hud) return;
    const L = this.L;
    this.hud.layout(L);
    this.boardRoot.position.set(L.board.x, L.board.y, 0);
    this.layoutTray();
  }

  private layoutTray() {
    const n = this.tray.length;
    const gap = TRAY_CARD + 28;
    this.tray.forEach((t, i) => t.group.position.set(this.L.tray.x + (i - (n - 1) / 2) * gap, this.L.tray.y, 0));
  }

  exit() {
    this.hud.destroy();
  }

  update(dt: number) {
    this.time += dt;
    // gentle "breathing" on the Check button when it can be pressed
    this.hud.update(dt, !!this.session?.canCheck() && !this.busy);
    // pulse highlighted lines
    this.lineLayer.children.forEach((o) => setOpacity(o, 0.55 + 0.35 * Math.sin(this.time * 5)));
    // selected tray item bobs
    const ty = this.L.tray.y;
    this.tray.forEach((t) => (t.group.position.y = t === this.selected ? ty + 14 + 4 * Math.sin(this.time * 6) : ty));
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
          this.boardRoot.position.x = this.L.board.x - k * 900;
          setOpacity(this.trayRoot, 1 - k);
        },
        { ease: Ease.inQuad, owner: this },
      );
    }
    this.clearBoard();
    this.round = this.deps.levels.nextRound(this.level);
    if (first) this.deps.sfx.say('introSudoku');
    this.session = new SudokuSession(this.round.puzzle, this.level.maxAttempts);
    this.buildBoard();
    this.buildTray();
    this.updateAttempts();
    this.updateCheck();

    this.boardRoot.position.x = this.L.board.x + (first ? 0 : 900);
    await this.deps.engine.tweens.run(
      first ? 0.45 : 0.5,
      (k) => {
        if (first) this.boardRoot.scale.setScalar(0.85 + 0.15 * k);
        else this.boardRoot.position.x = this.L.board.x + (1 - k) * 900;
        setOpacity(this.trayRoot, k);
        if (first) setOpacity(this.boardRoot, k);
      },
      { ease: Ease.outBack, owner: this },
    );
    this.boardRoot.position.x = this.L.board.x;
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
    symbols.forEach((sym, i) => {
      const g = new THREE.Group();
      const card = panel(TRAY_CARD, TRAY_CARD, 24, 0xffffff, COLORS.trayBorder, 7);
      const border = card.getObjectByName('border') as THREE.Mesh;
      g.add(card, picture(sym.image, TRAY_CARD * 0.78));
      this.trayRoot.add(g);
      this.tray.push({ symbol: i, group: g, border });
    });
    this.layoutTray();
  }

  private updateAttempts() {
    this.hud.setAttemptsLeft(this.session.maxAttempts - this.session.wrongAttempts);
  }

  private updateCheck() {
    this.hud.setCheckEnabled(this.session.canCheck());
  }

  /* ================================================================ */
  /*  input: drag & drop + tap-to-place                                */
  /* ================================================================ */

  pointerDown(p: Vec2, e: PointerEvent) {
    this.deps.sfx.unlock();
    if (this.drag) return; // one finger at a time
    if (this.hud.hitSound(p)) return;
    if (this.hud.hitHome(p)) {
      this.deps.sfx.play('tap');
      this.deps.onHome();
      return;
    }
    if (this.busy) return;

    if (this.hud.hitCheck(p)) {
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
        this.deps.sfx.play('select');
        const sym = this.round.symbols[d.symbol];
        if (this.selected !== d.fromTray) this.deps.sfx.sayItem(sym.id, sym.name);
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
      this.deps.sfx.say('praise');
      await Promise.all([
        this.celebrateBoard(),
        this.hud.sparkles(worldPos(this.boardRoot), (this.cellSize * this.round.puzzle.size) / 2 + 30),
      ]);
      const rewardItems = await this.flyAnswersToBasket();
      this.deps.bus.emit('puzzle:solved', {
        gameId: 'sudoku',
        levelId: this.level.id,
        rewardItems,
        attemptsUsed: outcome.attempt,
      });
      await this.hud.banner('Giỏi quá!', '#ff8f00', this.bannerPos());
      await this.startRound(false);
      return;
    }

    this.feedbackSound(outcome.feedback);
    const wrongPics = result.wrongCells.map((c) => this.viewOf(c).pic).filter((p): p is THREE.Mesh => !!p);
    const anims = [this.shakeBoard(), ...wrongPics.map((p) => this.wobble(p))];
    if (outcome.feedback === 'highlight') this.showLines(result.hintLines);
    await Promise.all(anims);

    if (outcome.feedback === 'failed') {
      // penalty is applied by the RewardManager; the game only reports the result
      this.deps.bus.emit('puzzle:failed', { gameId: 'sudoku', levelId: this.level.id });
      await tweens.wait(0.5);
      await this.hud.banner('Mình thử câu khác nhé!', '#5c9ce6', this.bannerPos());
      await this.startRound(false);
      return;
    }
    this.busy = false;
  }

  private feedbackSound(f: 'shake' | 'highlight' | 'failed') {
    const { sfx } = this.deps;
    if (f === 'failed') {
      sfx.play('fail');
      sfx.say('newPage');
      return;
    }
    sfx.play('wrong');
    if (f === 'highlight') {
      void this.deps.engine.tweens.wait(0.45).then(() => sfx.play('hint'));
      sfx.say('hint');
    } else sfx.say('tryAgain');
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
    this.deps.sfx.play('nope');
    this.deps.sfx.say('fillAll');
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

  /** The answer pictures fly in an arc into the basket. Returns their symbol ids (the reward). */
  private async flyAnswersToBasket(): Promise<string[]> {
    const ids: string[] = [];
    const jobs = this.session.puzzle.targets.map((cell, i) => {
      const view = this.viewOf(cell);
      const sym = this.round.symbols[this.session.get(cell)!];
      ids.push(sym.id);
      if (!view.pic) return Promise.resolve();
      const from = worldPos(view.pic);
      view.pic.visible = false;
      return this.hud.flyToBasket(sym.image, from, this.cellSize * 0.74, i * 0.12, () => this.deps.sfx.play('reward'));
    });
    await Promise.all(jobs);
    return ids;
  }

  private bannerPos(): Vec2 {
    const L = this.L;
    return { x: this.deps.engine.portrait ? 0 : L.board.x + 60, y: L.board.y };
  }
}
