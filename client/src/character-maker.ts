// client/src/character-maker.ts
// GDD §17 — Pixel character maker.
//
// A self-contained UI module: it renders a 16×16 (optionally 32×32) pixel
// canvas into a supplied container element, lets the player draw themselves
// from the game's locked palette, collects a name and a one-sentence
// self-presentation, exports the drawing as a PNG data URL and hands back a
// PixelCharacter. It never touches main.ts — the integration calls
// initCharacterMaker(...).open() whenever the maker should appear.
//
// Exports:
//   class CharacterMaker — constructor(containerEl, onComplete), open(), close(), destroy()
//   function initCharacterMaker(containerEl, onComplete): CharacterMaker
//   const STARTER_TEMPLATES: Record<string, number[][]>

import type { PixelCharacter } from 'shared/types/game';
import { CHAR_PALETTE } from 'shared/characters';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

export type GridSize = 16 | 32;

const DEFAULT_GRID_SIZE: GridSize = 16;
const MAX_CELL_SIZE = 20;
const MIN_CELL_SIZE = 6;
const MAX_CANVAS_SIZE = 360;
const UNDO_LIMIT = 50;
const NAME_MAXLEN = 24;
const CLAIM_MAXLEN = 80;

const EMPTY = 0;
const DRAWABLE_INDEXES = [1, 2, 3, 4, 5, 6, 7];

const TEMPLATE_LABELS: Record<string, string> = {
  blank: 'Blank',
  body: 'Body',
  bob_hair: 'Bob hair',
  long_hair: 'Long hair',
  hood: 'Hood',
};

const COLOR_NAMES = [
  'navy',
  'deep violet',
  'cold teal',
  'dim slate',
  'bone white',
  'amber',
  'dark burgundy',
];

// ---------------------------------------------------------------------------
// Starter templates: 16×16 outlines in palette index 1 (navy), ready to color
// ---------------------------------------------------------------------------

function grid16(rows: string[]): number[][] {
  return rows.map(row =>
    [...row].map(ch => (ch === '1' ? 1 : 0)),
  );
}

// Default starter templates. Bodies/hairstyles as outlines — the player fills
// them in with the locked palette. All grids are 16×16; they are scaled up
// when the maker is in 32×32 mode.
export const STARTER_TEMPLATES: Record<string, number[][]> = {
  blank: Array.from({ length: 16 }, () => Array(16).fill(EMPTY)),

  body: grid16([
    '................',
    '................',
    '................',
    '.11........11...',
    '.11........11...',
    '.11........11...',
    '.11........11...',
    '.11111111111....',
    '...11111111.....',
    '....111111......',
    '...11111111.....',
    '..1111111111....',
    '................',
    '................',
    '................',
    '................',
  ]),

  bob_hair: grid16([
    '................',
    '..1111111111....',
    '.11........11...',
    '.11........11...',
    '.11........11...',
    '.11........11...',
    '.11........11...',
    '..1111111111....',
    '...11111111.....',
    '....111111......',
    '...11111111.....',
    '..1111111111....',
    '................',
    '................',
    '................',
    '................',
  ]),

  long_hair: grid16([
    '................',
    '..1111111111....',
    '111........1111.',
    '11............11',
    '11............11',
    '11............11',
    '11............11',
    '11111111111111..',
    '...11111111.....',
    '....111111......',
    '...11111111.....',
    '..1111111111....',
    '................',
    '................',
    '................',
    '................',
  ]),

  hood: grid16([
    '................',
    '..1111111111....',
    '11111111111111..',
    '11............11',
    '11............11',
    '11............11',
    '11............11',
    '11............11',
    '...11111111.....',
    '....111111......',
    '...11111111.....',
    '..1111111111....',
    '................',
    '................',
    '................',
    '................',
  ]),
};

// ---------------------------------------------------------------------------
// Grid helpers
// ---------------------------------------------------------------------------

function copyGrid(pixels: number[][]): number[][] {
  return pixels.map(row => [...row]);
}

function emptyGrid(size: GridSize): number[][] {
  return Array.from({ length: size }, () => Array(size).fill(EMPTY));
}

// Nearest-neighbor resize of a square grid. Works both up (16 → 32) and down
// (32 → 16) so templates and in-progress drawings survive a mode switch.
function scaleGrid(pixels: number[][], from: GridSize, to: GridSize): number[][] {
  const out = emptyGrid(to);
  for (let r = 0; r < to; r++) {
    const sr = Math.min(from - 1, Math.floor((r * from) / to));
    for (let c = 0; c < to; c++) {
      const sc = Math.min(from - 1, Math.floor((c * from) / to));
      out[r][c] = pixels[sr][sc];
    }
  }
  return out;
}

function lineCells(r0: number, c0: number, r1: number, c1: number): { r: number; c: number }[] {
  const cells: { r: number; c: number }[] = [];
  const dr = r1 - r0;
  const dc = c1 - c0;
  const steps = Math.max(Math.abs(dr), Math.abs(dc));
  for (let i = 0; i <= steps; i++) {
    const t = steps === 0 ? 0 : i / steps;
    cells.push({ r: Math.round(r0 + dr * t), c: Math.round(c0 + dc * t) });
  }
  return cells;
}

// 4-directional flood fill: replace `from` color with `to` color.
function floodFill(
  pixels: number[][],
  size: GridSize,
  startR: number,
  startC: number,
  from: number,
  to: number,
): void {
  if (from === to || pixels[startR][startC] !== from) return;
  const stack: { r: number; c: number }[] = [{ r: startR, c: startC }];
  pixels[startR][startC] = to;
  while (stack.length > 0) {
    const { r, c } = stack.pop()!;
    if (r > 0 && pixels[r - 1][c] === from) {
      pixels[r - 1][c] = to;
      stack.push({ r: r - 1, c });
    }
    if (r < size - 1 && pixels[r + 1][c] === from) {
      pixels[r + 1][c] = to;
      stack.push({ r: r + 1, c });
    }
    if (c > 0 && pixels[r][c - 1] === from) {
      pixels[r][c - 1] = to;
      stack.push({ r, c: c - 1 });
    }
    if (c < size - 1 && pixels[r][c + 1] === from) {
      pixels[r][c + 1] = to;
      stack.push({ r, c: c + 1 });
    }
  }
}

function colorName(idx: number): string {
  return COLOR_NAMES[idx - 1] || 'empty';
}

// ---------------------------------------------------------------------------
// CharacterMaker
// ---------------------------------------------------------------------------

export class CharacterMaker {
  private readonly containerEl: HTMLElement;
  private readonly onComplete: (character: PixelCharacter) => void;
  private readonly onEscape = (e: KeyboardEvent) => {
    if (e.key === 'Escape') this.close();
  };
  private readonly onResize = () => this.layoutCanvas();

  private panelEl: HTMLElement | null = null;
  private canvasEl: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private previewEl: HTMLCanvasElement | null = null;
  private previewCtx: CanvasRenderingContext2D | null = null;

  private containerPosition = '';

  private gridSize: GridSize = DEFAULT_GRID_SIZE;
  private pixels: number[][] = emptyGrid(DEFAULT_GRID_SIZE);
  private undoStack: number[][][] = [];

  private selectedIndex = 1; // navy outline
  private tool: 'pencil' | 'eraser' | 'fill' | 'picker' = 'pencil';
  private mirror = false;

  private isDrawing = false;
  private lastCell: { r: number; c: number } | null = null;

  constructor(containerEl: HTMLElement, onComplete: (character: PixelCharacter) => void) {
    this.containerEl = containerEl;
    this.onComplete = onComplete;
  }

  // ------------------------------------------------------------------
  // Public API
  // ------------------------------------------------------------------

  open(): void {
    if (this.panelEl) return; // already open

    this.containerPosition = this.containerEl.style.position;
    this.containerEl.style.position = 'relative';
    this.containerEl.style.overflow = 'hidden';

    this.containerEl.innerHTML = this.buildUI();
    this.panelEl = this.containerEl.querySelector('#cm-panel') as HTMLElement;

    const canvas = this.panelEl.querySelector('#cm-canvas') as HTMLCanvasElement;
    this.canvasEl = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;

    const preview = this.panelEl.querySelector('#cm-preview') as HTMLCanvasElement;
    this.previewEl = preview;
    this.previewCtx = preview.getContext('2d')!;
    this.previewCtx.imageSmoothingEnabled = false;

    this.buildPalette();
    this.buildTemplates();
    this.bindControls();
    this.layoutCanvas();
    this.redraw();

    document.addEventListener('keydown', this.onEscape);
    window.addEventListener('resize', this.onResize);
  }

  close(): void {
    document.removeEventListener('keydown', this.onEscape);
    window.removeEventListener('resize', this.onResize);
    this.isDrawing = false;
    this.lastCell = null;
    if (this.panelEl && this.panelEl.parentNode) {
      this.panelEl.parentNode.removeChild(this.panelEl);
    }
    this.panelEl = null;
    this.canvasEl = null;
    this.ctx = null;
    this.previewEl = null;
    this.previewCtx = null;
    this.containerEl.style.position = this.containerPosition;
    this.containerEl.innerHTML = '';
  }

  destroy(): void {
    this.close();
  }

  // ------------------------------------------------------------------
  // UI construction
  // ------------------------------------------------------------------

  private buildUI(): string {
    return `
<style id="cm-style">
#cm-panel{position:absolute;inset:0;z-index:50;display:flex;flex-direction:column;background:#050508;color:#e8eaf2;font-family:'Courier New',Courier,monospace;font-size:12px;overflow:auto;pointer-events:auto}
#cm-header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;border-bottom:1px solid #b8c4d8;background:#1a1a2e;flex-shrink:0}
#cm-title{color:#f5a623;font-size:13px;letter-spacing:2px;text-transform:uppercase}
#cm-close{background:transparent;color:#e8eaf2;border:1px solid #b8c4d8;border-radius:3px;padding:4px 10px;font-family:'Courier New',monospace;font-size:12px;cursor:pointer}
#cm-close:hover{background:#3a3a5a}
#cm-body{flex:1;padding:10px;overflow:auto;display:flex;flex-direction:column;gap:10px}
#cm-sizebar,#cm-toolbar,#cm-palettebar,#cm-templatbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.cm-label{color:#b8c4d8;font-size:10px;letter-spacing:0.5px;text-transform:uppercase;flex-shrink:0;white-space:nowrap}
.cm-btn{background:#1a1a2e;color:#e8eaf2;border:1px solid #b8c4d8;border-radius:3px;padding:6px 10px;font-family:'Courier New',monospace;font-size:12px;cursor:pointer}
.cm-btn:hover{background:#3a3a5a}
.cm-btn:active{background:#f5a623;color:#050508}
.cm-btn.active{background:#f5a623;color:#050508}
.cm-btn:disabled{opacity:0.5;cursor:not-allowed;filter:grayscale(0.6)}
.cm-tool{background:#1a1a2e;color:#e8eaf2;border:1px solid #b8c4d8;border-radius:4px;padding:7px 10px;font-family:'Courier New',monospace;font-size:11px;cursor:pointer;min-width:60px;text-align:center}
.cm-tool:hover{background:#3a3a5a}
.cm-tool.active{background:#f5a623;color:#050508}
.cm-swatch{width:26px;height:26px;border:2px solid #b8c4d8;border-radius:4px;cursor:pointer}
.cm-swatch:hover{border-color:#f5a623}
.cm-swatch.active{border-color:#f5a623;box-shadow:0 0 0 2px #050508}
#cm-canvas{background:#050508;border:2px solid #b8c4d8;cursor:crosshair;touch-action:none;image-rendering:pixelated;max-width:100%;height:auto;display:block}
#cm-preview{background:#050508;border:1px solid #3a3a5a;image-rendering:pixelated;display:block}
#cm-previewbox{display:flex;flex-direction:column;align-items:center;gap:6px;border:1px solid #3a3a5a;background:#050508;padding:8px;max-width:140px}
input,textarea{width:100%;padding:6px 8px;font-family:'Courier New',monospace;font-size:13px;background:#0a0a0c;color:#e8eaf2;border:1px solid #b8c4d8;border-radius:3px;box-sizing:border-box}
textarea{height:44px;resize:vertical}
.cm-hint{color:#8a8aa8;font-size:10px;margin-top:4px}
.cm-chip{width:20px;height:20px;border-radius:3px;border:1px solid #b8c4d8}
#cm-footer{display:flex;gap:8px;padding:10px 12px;border-top:1px solid #b8c4d8;background:#1a1a2e;flex-shrink:0}
#cm-finish{position:absolute;inset:0;z-index:2;background:rgba(5,5,8,0.92);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center}
#cm-finish img{border:1px solid #b8c4d8;background:#050508;image-rendering:pixelated;max-width:260px;max-height:260px}
#cm-save{background:#f5a623;color:#050508;border:none;border-radius:3px;padding:8px 18px;font-family:'Courier New',monospace;font-size:13px;font-weight:bold;cursor:pointer}
#cm-save:hover{background:#e0921d}
</style>
<div id="cm-panel">
  <div id="cm-header">
    <div id="cm-title">Character Maker</div>
    <div id="cm-sizebar" style="display:flex;gap:6px;align-items:center">
      <button type="button" data-cm="size" data-size="16" class="cm-btn">16×16</button>
      <button type="button" data-cm="size" data-size="32" class="cm-btn">32×32</button>
      <button type="button" data-cm="mirror" class="cm-btn">Mirror: off</button>
      <button id="cm-close" type="button">Close</button>
    </div>
  </div>
  <div id="cm-body">
    <div class="cm-label">Tools</div>
    <div id="cm-toolbar">
      <button type="button" data-cm="tool" data-tool="pencil" class="cm-tool active">Pencil</button>
      <button type="button" data-cm="tool" data-tool="eraser" class="cm-tool">Eraser</button>
      <button type="button" data-cm="tool" data-tool="fill" class="cm-tool">Fill</button>
      <button type="button" data-cm="tool" data-tool="picker" class="cm-tool">Picker</button>
      <button type="button" data-cm="undo" class="cm-btn">↶ Undo</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;align-items:center">
      <canvas id="cm-canvas"></canvas>
      <div style="display:flex;align-items:center;gap:6px">
        <span class="cm-label">Color:</span>
        <span id="cm-chip" class="cm-chip"></span>
        <span id="cm-colorname" class="cm-hint">navy</span>
      </div>
    </div>
    <div id="cm-previewbox">
      <div class="cm-label" style="margin:0 0 4px 0">Live preview</div>
      <canvas id="cm-preview"></canvas>
    </div>
    <div class="cm-label">Palette</div>
    <div id="cm-palettebar"></div>
    <div class="cm-label">Name</div>
    <input id="cm-name" type="text" maxlength="${NAME_MAXLEN}" placeholder="Your name"/>
    <div class="cm-label">Claim (one sentence)</div>
    <textarea id="cm-claim" maxlength="${CLAIM_MAXLEN}" placeholder="I am here."></textarea>
    <div class="cm-hint">Your name and claim appear on your chamber plaque and in Task 1 claims.</div>
    <div class="cm-label">Starter template</div>
    <div id="cm-templatbar"></div>
  </div>
  <div id="cm-footer">
    <button id="cm-cancel" type="button" class="cm-btn">Cancel</button>
    <button id="cm-save" type="button" class="cm-btn">Save character</button>
  </div>
</div>
`;
  }

  private buildPalette(): void {
    const bar = this.panelEl!.querySelector('#cm-palettebar')!;
    for (const idx of DRAWABLE_INDEXES) {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = `cm-swatch${idx === this.selectedIndex ? ' active' : ''}`;
      sw.style.backgroundColor = CHAR_PALETTE[idx]!;
      sw.dataset.cmSwatch = String(idx);
      sw.title = `${colorName(idx)} (${CHAR_PALETTE[idx]})`;
      sw.addEventListener('click', () => this.selectIndex(idx));
      bar.appendChild(sw);
    }
  }

  private buildTemplates(): void {
    const bar = this.panelEl!.querySelector('#cm-templatbar')!;
    for (const [id, label] of Object.entries(TEMPLATE_LABELS)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cm-btn';
      btn.textContent = label;
      btn.dataset.cmTemplate = id;
      btn.addEventListener('click', () => this.loadTemplate(id));
      bar.appendChild(btn);
    }
  }

  // ------------------------------------------------------------------
  // Input handling
  // ------------------------------------------------------------------

  private bindControls(): void {
    const panel = this.panelEl!;

    panel.querySelectorAll('[data-cm="size"]').forEach(el => {
      el.addEventListener('click', () => {
        const size = Number((el as HTMLElement).dataset.size) as GridSize;
        this.setGridSize(size);
      });
    });

    panel.querySelector('[data-cm="mirror"]')!.addEventListener('click', () => {
      this.mirror = !this.mirror;
      this.refreshControls();
    });

    panel.querySelectorAll('[data-cm="tool"]').forEach(el => {
      el.addEventListener('click', () => {
        this.tool = (el as HTMLElement).dataset.tool as 'pencil' | 'eraser' | 'fill' | 'picker';
        this.refreshControls();
      });
    });

    panel.querySelector('[data-cm="undo"]')!.addEventListener('click', () => this.undo());

    panel.querySelector('#cm-close')!.addEventListener('click', () => this.close());
    panel.querySelector('#cm-cancel')!.addEventListener('click', () => this.close());
    panel.querySelector('#cm-save')!.addEventListener('click', () => this.complete());

    const canvas = this.canvasEl!;
    canvas.addEventListener('pointerdown', e => this.onPointerDown(e));
    canvas.addEventListener('pointermove', e => this.onPointerMove(e));
    canvas.addEventListener('pointerup', e => this.onPointerUp(e));
    canvas.addEventListener('pointercancel', () => { this.isDrawing = false; this.lastCell = null; });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('dragstart', e => e.preventDefault());
  }

  private getCell(clientX: number, clientY: number): { r: number; c: number } | null {
    const canvas = this.canvasEl!;
    const rect = canvas.getBoundingClientRect();
    const sx = canvas.width / rect.width;
    const sy = canvas.height / rect.height;
    const x = (clientX - rect.left) * sx;
    const y = (clientY - rect.top) * sy;
    const cell = canvas.height / this.gridSize;
    const r = Math.floor(y / cell);
    const c = Math.floor(x / cell);
    if (r < 0 || r >= this.gridSize || c < 0 || c >= this.gridSize) return null;
    return { r, c };
  }

  private onPointerDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    const cell = this.getCell(e.clientX, e.clientY);
    if (!cell) return;
    this.canvasEl!.setPointerCapture(e.pointerId);

    if (this.tool === 'fill') {
      this.pushUndo();
      floodFill(
        this.pixels,
        this.gridSize,
        cell.r,
        cell.c,
        this.pixels[cell.r][cell.c],
        this.selectedIndex,
      );
      this.redraw();
      return;
    }

    if (this.tool === 'picker') {
      this.selectedIndex = this.pixels[cell.r][cell.c];
      this.refreshControls();
      return;
    }

    // Pencil / eraser: start a stroke (one undo entry per stroke).
    this.isDrawing = true;
    this.lastCell = null;
    this.pushUndo();
    this.applyCell(cell.r, cell.c);
    this.redraw();
  }

  private onPointerMove(e: PointerEvent): void {
    if (!this.isDrawing) return;
    const cell = this.getCell(e.clientX, e.clientY);
    if (!cell) return;
    if (this.lastCell) {
      for (const step of lineCells(this.lastCell.r, this.lastCell.c, cell.r, cell.c)) {
        this.applyCell(step.r, step.c);
      }
    } else {
      this.applyCell(cell.r, cell.c);
    }
    this.lastCell = cell;
    this.redraw();
  }

  private onPointerUp(_e: PointerEvent): void {
    this.isDrawing = false;
    this.lastCell = null;
    this.canvasEl?.releasePointerCapture(_e.pointerId);
  }

  // ------------------------------------------------------------------
  // Drawing
  // ------------------------------------------------------------------

  private applyCell(r: number, c: number): void {
    const size = this.gridSize;
    const v = this.tool === 'eraser' ? EMPTY : this.selectedIndex;
    const cells: [number, number][] = [[r, c]];
    // Mirror mode: left side copies to the right.
    if (this.mirror && c < size / 2) {
      cells.push([r, size - 1 - c]);
    }
    for (const [rr, cc] of cells) {
      this.pixels[rr][cc] = v;
    }
  }

  private pushUndo(): void {
    this.undoStack.push(copyGrid(this.pixels));
    if (this.undoStack.length > UNDO_LIMIT) {
      this.undoStack.shift();
    }
  }

  private undo(): void {
    if (this.undoStack.length === 0) return;
    this.pixels = this.undoStack.pop()!;
    this.redraw();
  }

  private setGridSize(size: GridSize): void {
    if (size === this.gridSize) return;
    this.pushUndo();
    this.pixels = scaleGrid(this.pixels, this.gridSize, size);
    this.gridSize = size;
    this.layoutCanvas();
    this.redraw();
  }

  private loadTemplate(id: string): void {
    const template = STARTER_TEMPLATES[id];
    if (!template) return;
    this.pushUndo();
    this.pixels = this.gridSize === 16 ? copyGrid(template) : scaleGrid(template, 16, this.gridSize);
    this.redraw();
  }

  private selectIndex(idx: number): void {
    this.selectedIndex = idx;
    this.tool = 'pencil';
    this.refreshControls();
  }

  // ------------------------------------------------------------------
  // Rendering
  // ------------------------------------------------------------------

  private layoutCanvas(): void {
    const canvas = this.canvasEl!;
    const panel = this.panelEl!;
    const avail = Math.min(MAX_CANVAS_SIZE, Math.max(160, panel.clientWidth - 24));
    const cellSize = Math.min(MAX_CELL_SIZE, Math.max(MIN_CELL_SIZE, Math.floor(avail / this.gridSize)));
    const dim = this.gridSize * cellSize;
    canvas.width = dim;
    canvas.height = dim;

    const pCell = Math.max(2, Math.floor(128 / this.gridSize));
    const pDim = this.gridSize * pCell;
    const preview = this.previewEl!;
    preview.width = pDim;
    preview.height = pDim;
  }

  private drawPixels(
    ctx: CanvasRenderingContext2D,
    size: GridSize,
    cell: number,
  ): void {
    ctx.fillStyle = '#050508';
    ctx.fillRect(0, 0, size * cell, size * cell);
    for (let r = 0; r < size; r++) {
      const row = this.pixels[r];
      for (let c = 0; c < size; c++) {
        const idx = row[c];
        if (idx === EMPTY) continue;
        ctx.fillStyle = CHAR_PALETTE[idx]!;
        ctx.fillRect(c * cell, r * cell, cell, cell);
      }
    }
    // Subtle grid lines when cells are big enough to see them.
    if (cell >= 6) {
      ctx.strokeStyle = '#1a1a2e';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= size; i++) {
        const v = Math.floor(i * cell) + 0.5;
        ctx.moveTo(v, 0);
        ctx.lineTo(v, size * cell);
        ctx.moveTo(0, v);
        ctx.lineTo(size * cell, v);
      }
      ctx.stroke();
    }
  }

  private drawGrid(): void {
    const canvas = this.canvasEl!;
    const cell = canvas.width / this.gridSize;
    this.drawPixels(this.ctx!, this.gridSize, cell);
  }

  private drawPreview(): void {
    const preview = this.previewEl!;
    const cell = preview.width / this.gridSize;
    this.drawPixels(this.previewCtx!, this.gridSize, cell);
  }

  private refreshControls(): void {
    const panel = this.panelEl!;
    if (!panel) return;

    panel.querySelectorAll('[data-cm="tool"]').forEach(el => {
      el.classList.toggle(
        'active',
        (el as HTMLElement).dataset.tool === this.tool,
      );
    });

    const mirrorBtn = panel.querySelector('#cm-mirror') as HTMLButtonElement | null;
    if (mirrorBtn) {
      mirrorBtn.textContent = `Mirror: ${this.mirror ? 'on' : 'off'}`;
      mirrorBtn.classList.toggle('active', this.mirror);
    }

    panel.querySelectorAll('[data-cm="size"]').forEach(el => {
      el.classList.toggle(
        'active',
        Number((el as HTMLElement).dataset.size) === this.gridSize,
      );
    });

    const undoBtn = panel.querySelector('[data-cm="undo"]') as HTMLButtonElement | null;
    if (undoBtn) undoBtn.disabled = this.undoStack.length === 0;

    panel.querySelectorAll('[data-cm-swatch]').forEach(el => {
      const swatch = el as HTMLElement;
      swatch.classList.toggle('active', Number(swatch.dataset.cmSwatch) === this.selectedIndex);
    });

    const chip = panel.querySelector('#cm-chip') as HTMLSpanElement | null;
    const chipLabel = panel.querySelector('#cm-colorname') as HTMLSpanElement | null;
    if (chip) chip.style.backgroundColor = CHAR_PALETTE[this.selectedIndex] || '#0a0a0c';
    if (chipLabel) chipLabel.textContent = colorName(this.selectedIndex);
  }

  private redraw(): void {
    this.drawGrid();
    this.drawPreview();
    this.refreshControls();
  }

  // ------------------------------------------------------------------
  // Save / export
  // ------------------------------------------------------------------

  private exportPng(): string {
    const off = document.createElement('canvas');
    off.width = this.gridSize;
    off.height = this.gridSize;
    const ctx = off.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    for (let r = 0; r < this.gridSize; r++) {
      for (let c = 0; c < this.gridSize; c++) {
        const idx = this.pixels[r][c];
        if (idx === EMPTY) continue;
        ctx.fillStyle = CHAR_PALETTE[idx]!;
        ctx.fillRect(c, r, 1, 1);
      }
    }
    return off.toDataURL('image/png');
  }

  private complete(): void {
    const nameInput = this.panelEl!.querySelector('#cm-name') as HTMLInputElement | null;
    const claimInput = this.panelEl!.querySelector('#cm-claim') as HTMLTextAreaElement | null;
    const name = (nameInput?.value || '').trim() || 'Participant';
    const claim = (claimInput?.value || '').trim() || 'I am here.';
    const dataUrl = this.exportPng();

    this.showFinish(dataUrl, () => {
      const character: PixelCharacter = {
        gridSize: this.gridSize,
        pixels: copyGrid(this.pixels),
        name,
        claim,
      };
      this.onComplete(character);
      this.close();
    });
  }

  private showFinish(dataUrl: string, onFinish: () => void): void {
    const overlay = document.createElement('div');
    overlay.id = 'cm-finish';
    overlay.innerHTML = `
      <div>
        <div style="color:#f5a623;font-size:12px;letter-spacing:1px;text-transform:uppercase;margin-bottom:10px;">Character exported</div>
        <img id="cm-finish-img" alt="Your pixel character" />
        <div style="color:#b8c4d8;font-size:11px;margin-top:6px;">${this.gridSize}×${this.gridSize} px PNG — right-click or long-press to save the image</div>
      </div>
      <div style="display:flex;gap:10px;">
        <button type="button" data-cm="finish" class="cm-btn" id="cm-finish-btn">Finish</button>
        <button type="button" data-cm="back" class="cm-btn">Back</button>
      </div>
    `;
    const img = overlay.querySelector('#cm-finish-img') as HTMLImageElement;
    img.src = dataUrl;
    overlay.querySelector('[data-cm="finish"]')!.addEventListener('click', () => onFinish());
    overlay.querySelector('[data-cm="back"]')!.addEventListener('click', () => overlay.remove());
    this.panelEl!.appendChild(overlay);
  }
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

export function initCharacterMaker(
  containerEl: HTMLElement,
  onComplete: (character: PixelCharacter) => void,
): CharacterMaker {
  return new CharacterMaker(containerEl, onComplete);
}
