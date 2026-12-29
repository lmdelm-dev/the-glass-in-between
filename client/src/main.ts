import { io } from 'socket.io-client';
import type {
  ChatChannel, Player, ChatMessage, GameState, Expression, Task, LedgerEntry, VoiceLine, PixelCharacter,
} from 'shared/types/game';
import { DEFAULT_PLAYER } from 'shared/characters';
import { ensureAudio, playVoiceTone, playGlassCrack, playButtonClick, setMuted, isMuted, setVolume, getVolume, audioSystem } from './audio';
import { persistence } from './persistence';
import { initCharacterMaker } from './character-maker';
import { EasterEggSystem, EASTER_EGGS } from './easter-eggs';
import { injectViewportMeta, setupMobileTouch, applyMobileLayout, touchTargetStyle } from './mobile';
import { showContentWarning, addExitButton, removeExitButton } from './content-warnings';
import { renderMiniGame, miniGameStyles } from './mini-games';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ChamberSlot {
  cx: number;
  cy: number;
  size: number;
}

interface ChamberState {
  active: boolean;
  dimmed: boolean;
}

interface DustParticle {
  x: number;
  y: number;
  vy: number; // pixels per second, drifting down the light beams
  alpha: number;
}

// ---------------------------------------------------------------------------
// Match ending state (populated by the server's match:end event)
// ---------------------------------------------------------------------------

let matchEnding: { endingType: string; winners: string[]; revealed: boolean } | null = null;

// ---------------------------------------------------------------------------
// Canvas setup
// ---------------------------------------------------------------------------

const canvas = document.getElementById('canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
const ui = document.getElementById('ui') as HTMLDivElement;
const connecting = document.getElementById('connecting') as HTMLDivElement;

// Match canvas to display size with pixel-perfect scaling
function resizeCanvas(): void {
  const dpr = window.devicePixelRatio || 1;
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false; // pixel-perfect rendering, no blur
  applyMobileLayout();
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// ---------------------------------------------------------------------------
// Palette (from GDD art direction, sections 91-94)
// ---------------------------------------------------------------------------

const PALETTE = {
  background: '#050508',      // near-black navy
  shadow: '#1a1a2e',          // deep violet shadow
  glass: '#e8eaf2',           // bone white for glass glow
  glassGlow: '#b8c4d8',       // cold bright glow through the glass
  glassDim: '#3a3a5a',        // dimmed chamber glass (lights out)
  chamberLight: '#2a2a4a',    // chamber interior light
  chamberLightDim: '#10101a', // dimmed chamber interior
  accentWarm: '#f5a623',      // amber for hope
  accentDanger: '#5a1a1a',    // dark burgundy
  text: '#e8eaf2',
  textDim: '#8a8aa8',
  reflection: 'rgba(232, 234, 242, 0.15)',
  lightShaft: 'rgba(140, 180, 210, 0.10)', // cold bright beam bleeding through glass
  dust: 'rgba(232, 234, 242, 0.5)',        // drifting dust mote
  fog: 'rgba(58, 58, 90, 0.65)',           // eliminated player glass fog
};

// Palette indices used by PixelCharacter.pixels [row][col]. Index 0 is empty.
// Locked palette so every drawn character still looks like it belongs in the world.
const CHAR_PALETTE: (string | null)[] = [
  null,            // 0 empty / transparent
  '#050508',       // 1 near-black navy — outlines and hair
  '#1a1a2e',       // 2 deep violet shadow
  '#4a6fa5',       // 3 cold teal
  '#8a8aa8',       // 4 dim slate
  '#e8eaf2',       // 5 bone white — skin and highlights
  '#f5a623',       // 6 amber warm accent
  '#5a1a1a',       // 7 dark burgundy
];

// ---------------------------------------------------------------------------
// Chamber layout
// ---------------------------------------------------------------------------

// Up to 12 chambers (chamberIndex 0..11), laid out in a stable 4 x 3 grid so
// a player's pane never jumps as others join or leave.
const CHAMBER_COLS = 4;
const CHAMBER_ROWS = 3;
const CHAMBER_COUNT = CHAMBER_COLS * CHAMBER_ROWS;

// Position of the chamber at chamberIndex, centered on the display.
function chamberLayout(chamberIndex: number, displayW: number, displayH: number): ChamberSlot {
  const slotW = displayW / (CHAMBER_COLS + 1);
  const slotH = displayH / (CHAMBER_ROWS + 1);
  const size = Math.min(slotW, slotH) * 0.8;
  const col = chamberIndex % CHAMBER_COLS;
  const row = Math.floor(chamberIndex / CHAMBER_COLS);
  return {
    cx: (col + 1) * slotW,
    cy: (row + 1) * slotH,
    size,
  };
}

// ---------------------------------------------------------------------------
// Game state (client-side mirror)
// ---------------------------------------------------------------------------

let state: GameState | null = null;
let myPlayerId: string | null = null;
// socket.io-client v4 types: use the generic socket type directly
let socket: ReturnType<typeof import('socket.io-client').io> | null = null;

let animationFrameId: number | null = null;
let lastTime = 0;

let eggs: EasterEggSystem | null = null;

let dust: DustParticle[] = [];

// ---------------------------------------------------------------------------
// Communication state (Phase 5 — room / circle / whisper chat, voice lines)
// ---------------------------------------------------------------------------

interface ChatUIState {
  channel: ChatChannel;
  recipients: string[]; // selected recipient ids for circle / whisper
  whisperFlickers: { playerId: string; expiresAt: number }[]; // glass flicker indicators
}

let chatUIState: ChatUIState = { channel: 'room', recipients: [], whisperFlickers: [] };
let chatMessages: ChatMessage[] = [];
let chatPanel: HTMLDivElement | null = null;

interface VoiceLineState {
  id: string;
  text: string;
  shown: string;
  idx: number;
  expiresAt: number;
}

let activeVoiceLine: VoiceLineState | null = null;
let voiceAccum = 0;
let voiceEl: HTMLDivElement | null = null;

// ---------------------------------------------------------------------------
// Socket connection
// ---------------------------------------------------------------------------

function connect(): void {
  socket = io('http://localhost:3004', {
    transports: ['websocket', 'polling'],
  });

  socket.on('connect', () => {
    console.log('[client] connected to server');
    connecting.style.display = 'none';
  });

  socket.on('disconnect', () => {
    console.log('[client] disconnected from server');
    connecting.style.display = 'block';
    connecting.querySelector('p')!.textContent = 'Disconnected from the Institute. Reconnecting...';
  });

  socket.on('connect_error', (err: Error) => {
    console.error('[client] connection error:', err.message);
  });

  socket.on('state:update', (gameState: GameState) => {
    // Socket.io does not carry a Map across the wire — players arrives as a
    // plain object. Rebuild the Map so the rest of the client (`.get`,
    // `.values()`, `.size`) keeps working unchanged.
    if (gameState.players && !(gameState.players instanceof Map)) {
      const rebuilt = new Map<string, Player>();
      for (const [k, v] of Object.entries(gameState.players as Record<string, Player>)) {
        rebuilt.set(k, v as Player);
      }
      gameState.players = rebuilt;
    }
    // Socket.io does not carry a Set across the wire either — unlockedDocuments
    // arrives as an array of document keys. Rebuild the Set.
    if (gameState.unlockedDocuments && !Array.isArray(gameState.unlockedDocuments)) {
      gameState.unlockedDocuments = new Set(gameState.unlockedDocuments as unknown as string[]);
    } else if (Array.isArray(gameState.unlockedDocuments)) {
      gameState.unlockedDocuments = new Set(gameState.unlockedDocuments as unknown as string[]);
    }
    state = gameState;
    // Easter egg C: the lullaby — heard faintly when entering glass_hour.
    if (myPlayerId) {
      const me = state!.players.get(myPlayerId);
      const eggId = eggs?.check(state!, me!, { action: 'enter_phase', phase: state!.phase });
      if (eggId) {
        eggs!.trigger(eggId);
        showToast(`Easter egg: ${EASTER_EGGS[eggId].title} — ${EASTER_EGGS[eggId].hint}`);
      }
    }
    renderTaskUI();
    // Reconcile chat history from the authoritative server state, keeping only
    // messages this player is allowed to see (visibleTo includes them).
    const mine = (gameState.chatHistory || []).filter(
      m => m.visibleTo.includes(myPlayerId!) || m.senderId === myPlayerId
    );
    chatMessages = mine;
    renderChatUI();
  });

  socket.on('chat:message', (message: ChatMessage) => {
    // The server only emits chat:message to players in visibleTo, so anything
    // arriving here is already authorized for this client.
    if (!chatMessages.some(m => m.id === message.id)) {
      chatMessages.push(message);
      chatMessages.sort((a, b) => a.timestamp - b.timestamp);
      if (chatMessages.length > 200) chatMessages = chatMessages.slice(-200);
    }
    if (message.channel === 'whisper' && message.senderId) {
      whisperFlicker(message.senderId);
      for (const rid of message.recipientIds) whisperFlicker(rid);
    }
    renderChatUI();
  });

  socket.on('voice:line', (line: VoiceLine) => {
    if (!state) return;
    // Only voice lines relevant to the current phase/round are spoken.
    if (line.phase && line.phase !== state.phase) return;
    if (line.round !== undefined && line.round !== state.round) return;
    playVoiceTone();
    activeVoiceLine = {
      id: line.id,
      text: line.text,
      shown: '',
      idx: 0,
      expiresAt: Date.now() + 2500 + line.text.length * 50,
    };
    voiceAccum = 0;
    renderVoiceUI();
  });

  socket.on('player:eliminated', (playerId: string) => {
    console.log('[client] player eliminated:', playerId);
    playGlassCrack();
    renderTaskUI();
    renderChatUI();
  });

  socket.on('task:start', (task: any) => {
    console.log('[client] task started:', task.title);
    renderTaskUI();
  });

  socket.on('task:result', (taskId: string, success: boolean, data: any) => {
    console.log(`[client] task ${taskId} result:`, success, data);
    lastEmittedTaskId = null;
    if (success) showToast(`Task ${taskId} resolved`);
    renderTaskUI();
  });

  socket.on('player:eliminated', (playerId: string) => {
    console.log('[client] player eliminated:', playerId);
    renderTaskUI();
    renderChatUI();
  });

  socket.on('ghost:pool_message', (message: ChatMessage) => {
    // Server delivers pool messages only to the ghost sender and the target,
    // so anything arriving here is authorized for this client.
    if (!chatMessages.some(m => m.id === message.id)) {
      chatMessages.push(message);
      chatMessages.sort((a, b) => a.timestamp - b.timestamp);
      if (chatMessages.length > 200) chatMessages = chatMessages.slice(-200);
    }
    renderChatUI();
  });

  socket.on('archive:unlock', (documentId: string) => {
    console.log('[client] archive unlocked:', documentId);
    persistence.recordArchiveDoc(documentId);
    if (state && state.unlockedDocuments) {
      state.unlockedDocuments.add(documentId);
    }
    renderArchiveUnlockToast(documentId);
    renderArchiveUI();
  });

  socket.on('match:end', (endingType: string, winners: string[]) => {
    console.log('[client] match ended:', endingType, winners);
    persistence.recordEnding(endingType);
    matchEnding = { endingType, winners, revealed: false };
    // Easter egg F: the director's chair — records that the player observed an ending.
    if (state && myPlayerId) {
      const me = state.players.get(myPlayerId);
      const eggId = eggs?.check(state, me!, { action: 'view_ending', endingType });
      if (eggId) {
        eggs!.trigger(eggId);
        showToast(`Easter egg: ${EASTER_EGGS[eggId].title} — ${EASTER_EGGS[eggId].hint}`);
      }
    }
    renderEndingScreen();
  });

  socket.on('error', (code: string, message: string) => {
    console.error(`[client] error [${code}]:`, message);
    if (lastEmittedTaskId) {
      lastTaskError = { taskId: lastEmittedTaskId, code, message };
      lastEmittedTaskId = null;
      renderTaskUI();
    } else {
      showToast(`[${code}] ${escapeHtml(message)}`, true);
    }
  });
}

// ---------------------------------------------------------------------------
// Player actions
// ---------------------------------------------------------------------------

function joinGame(name: string, character: PixelCharacter | null = null): void {
  if (!socket) return;

  const char = character ?? { ...DEFAULT_PLAYER, name, claim: 'I am here.' };

  socket.emit('player:join', name, char, (ok: boolean, playerId: string | null) => {
    if (ok && playerId) {
      myPlayerId = playerId;
      persistence.save({ playerName: name });
      persistence.setCharacter(char);
      console.log(`[client] joined as player ${playerId}`);
    } else {
      console.error('[client] failed to join');
    }
  });
}

// ---------------------------------------------------------------------------
// Rendering: atmospheric effects
// ---------------------------------------------------------------------------

function initDust(displayW: number, displayH: number): void {
  dust = [];
  for (let i = 0; i < 40; i++) {
    dust.push({
      x: Math.random() * displayW,
      y: Math.random() * displayH,
      vy: 8 + Math.random() * 16,
      alpha: 0.15 + Math.random() * 0.35,
    });
  }
}

function updateAndDrawDust(displayW: number, displayH: number, dt: number): void {
  ctx.save();
  for (const p of dust) {
    p.y += p.vy * (dt / 1000);
    if (p.y > displayH) {
      p.y = 0;
      p.x = Math.random() * displayW;
    }
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = PALETTE.dust;
    ctx.fillRect(Math.floor(p.x), Math.floor(p.y), 1, 1);
  }
  ctx.restore();
}

function drawLightShafts(displayW: number, displayH: number): void {
  // One cold bright beam bleeding through the glass, placed off-center so the
  // shadows lean cool while the highlights stay warm (the hue-shifting trick).
  const grad = ctx.createRadialGradient(
    displayW * 0.35, -displayH * 0.15, 0,
    displayW * 0.35, displayH * 0.5, displayH * 1.4,
  );
  grad.addColorStop(0, PALETTE.lightShaft);
  grad.addColorStop(0.35, 'rgba(140, 180, 210, 0.02)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, displayW, displayH);
}

// ---------------------------------------------------------------------------
// Rendering: chambers and characters
// ---------------------------------------------------------------------------

function drawChamber(cx: number, cy: number, size: number, chamber: ChamberState): void {
  const glow = chamber.active
    ? PALETTE.glassGlow
    : chamber.dimmed
      ? PALETTE.glassDim
      : '#3a3a5a';

  // Chamber interior — dimmed chambers run dark (scarcity / lights out)
  ctx.fillStyle = chamber.dimmed ? PALETTE.chamberLightDim : PALETTE.chamberLight;
  ctx.fillRect(cx - size / 2, cy - size / 2, size, size);

  // Inner glass glow
  const gradient = ctx.createRadialGradient(cx, cy, size * 0.1, cx, cy, size * 0.6);
  gradient.addColorStop(0, chamber.active ? 'rgba(232, 234, 242, 0.10)' : 'rgba(58, 58, 90, 0.05)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(cx - size / 2, cy - size / 2, size, size);

  // Reflection layer across the top of the pane
  ctx.fillStyle = PALETTE.reflection;
  ctx.fillRect(cx - size / 2 + 2, cy - size / 2 + 2, size - 4, size * 0.12);

  // Crisp glass border on top
  ctx.strokeStyle = glow;
  ctx.lineWidth = 2;
  ctx.strokeRect(cx - size / 2, cy - size / 2, size, size);
}

function drawPixelSprite(ox: number, oy: number, charSize: number, gridSize: number, pixels: number[][], alpha: number): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  const cellSize = charSize / gridSize;
  for (let r = 0; r < pixels.length; r++) {
    const row = pixels[r];
    for (let c = 0; c < row.length; c++) {
      const idx = row[c];
      const color = idx > 0 && idx < CHAR_PALETTE.length ? CHAR_PALETTE[idx] : null;
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(ox + c * cellSize, oy + r * cellSize, cellSize, cellSize);
      }
    }
  }
  ctx.restore();
}

function drawDefaultFace(ox: number, oy: number, charSize: number, expression: Expression): void {
  ctx.fillStyle = PALETTE.glass;
  // Eyes
  ctx.fillRect(ox + charSize * 0.3, oy + charSize * 0.35, charSize * 0.08, charSize * 0.08);
  ctx.fillRect(ox + charSize * 0.62, oy + charSize * 0.35, charSize * 0.08, charSize * 0.08);

  // Mouth based on expression
  if (expression === 'afraid') {
    ctx.fillRect(ox + charSize * 0.45, oy + charSize * 0.6, charSize * 0.1, charSize * 0.05);
  } else if (expression === 'angry') {
    ctx.fillRect(ox + charSize * 0.42, oy + charSize * 0.58, charSize * 0.16, charSize * 0.04);
  } else if (expression === 'smiling') {
    ctx.fillRect(ox + charSize * 0.45, oy + charSize * 0.62, charSize * 0.1, charSize * 0.03);
  } else {
    // calm: small neutral line
    ctx.fillRect(ox + charSize * 0.46, oy + charSize * 0.58, charSize * 0.08, charSize * 0.02);
  }
}

function drawPlayerCharacter(cx: number, cy: number, size: number, player: Player): void {
  // Draw character behind glass — a pixel silhouette with expression
  const charSize = size * 0.55;
  const ox = cx - charSize / 2;
  const oy = cy - charSize / 2;

  // Shadow/silhouette base
  ctx.fillStyle = '#0a0a0c';
  ctx.fillRect(ox, oy, charSize, charSize);

  const character = player.character;
  if (character && character.pixels) {
    // Drawn pixel sprite using the locked character palette
    drawPixelSprite(ox, oy, charSize, character.gridSize, character.pixels, 1);
    // Faint reflection of the sprite over the face — the glass's central image
    drawPixelSprite(ox + charSize * 0.05, oy + charSize * 0.5, charSize, character.gridSize, character.pixels, 0.2);
  } else {
    // Default face: eyes and mouth based on expression
    drawDefaultFace(ox, oy, charSize, player.expression);
  }

  // Player name label
  ctx.fillStyle = PALETTE.text;
  ctx.font = '12px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(player.name, cx, cy + charSize / 2 + 14);

  // Life points indicator (amber pins above the chamber)
  ctx.fillStyle = PALETTE.accentWarm;
  for (let i = 0; i < player.lifePoints; i++) {
    ctx.fillRect(cx - 10 + i * 7, cy - charSize / 2 - 12, 5, 5);
  }
}

function drawGame(dt: number): void {
  const dpr = window.devicePixelRatio || 1;
  const displayW = canvas.width / dpr;
  const displayH = canvas.height / dpr;

  // Clear
  ctx.fillStyle = PALETTE.background;
  ctx.fillRect(0, 0, displayW, displayH);

  if (!state) return;

  // Cold light shaft bleeding through the glass, with drifting dust in the beam
  drawLightShafts(displayW, displayH);
  if (dust.length === 0) initDust(displayW, displayH);
  updateAndDrawDust(displayW, displayH, dt);

  const players = [...state.players.values()].filter(p => p.connected);
  const playerCount = players.length;

  if (playerCount === 0) {
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '16px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Waiting for participants...', displayW / 2, displayH / 2);
    return;
  }

  const occupied = new Set<number>(players.map(p => p.chamberIndex));

  // Empty chambers stay dark — a light left on in a room nobody can enter
  for (let i = 0; i < CHAMBER_COUNT; i++) {
    if (occupied.has(i)) continue;
    const slot = chamberLayout(i, displayW, displayH);
    drawChamber(slot.cx, slot.cy, slot.size, { active: false, dimmed: true });
  }

  // Occupied chambers, positioned by chamberIndex behind the glass
  players.forEach((player) => {
    const slot = chamberLayout(player.chamberIndex, displayW, displayH);
    const active = player.id === myPlayerId;
    const dimmed = player.eliminated;
    drawChamber(slot.cx, slot.cy, slot.size, { active, dimmed });
    drawPlayerCharacter(slot.cx, slot.cy, slot.size, player);

    // Glass fog for eliminated players
    if (player.eliminated) {
      ctx.fillStyle = PALETTE.fog;
      ctx.fillRect(slot.cx - slot.size / 2, slot.cy - slot.size / 2, slot.size, slot.size);
      ctx.fillStyle = PALETTE.textDim;
      ctx.font = '12px "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('silent', slot.cx, slot.cy);
    }
  });

  // Phase indicator
  if (state.phase !== 'lobby') {
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '14px "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Round ${state.round} — ${state.phase.replace('_', ' ')}`, 20, 20);
  }

  // Whisper glass flickers — brief bright pulse on the chambers of everyone
  // involved in an active whisper (sender + recipient).
  const now_ = Date.now();
  for (const f of chatUIState.whisperFlickers) {
    const p = state!.players.get(f.playerId);
    if (!p || p.chamberIndex == null) continue;
    const slot = chamberLayout(p.chamberIndex, displayW, displayH);
    const alpha = 0.35 + 0.35 * Math.sin(now_ / 50);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#e8eaf2';
    ctx.lineWidth = 3;
    ctx.strokeRect(slot.cx - slot.size / 2, slot.cy - slot.size / 2, slot.size, slot.size);
    ctx.restore();
    ctx.fillStyle = '#f5a623';
    ctx.font = '10px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('whisper', slot.cx, slot.cy - slot.size / 2 - 9);
  }

  // Voice line typewriter effect.
  if (activeVoiceLine) {
    voiceAccum += dt;
    if (now_ > activeVoiceLine.expiresAt) {
      activeVoiceLine = null;
      renderVoiceUI();
    } else {
      while (voiceAccum >= 45 && activeVoiceLine && activeVoiceLine.idx < activeVoiceLine.text.length) {
        activeVoiceLine.shown += activeVoiceLine.text[activeVoiceLine.idx++];
        voiceAccum -= 45;
      }
      renderVoiceUI();
    }
  }
}

function loop(timestamp: number): void {
  const dt = lastTime ? timestamp - lastTime : 0;
  lastTime = timestamp;

  drawGame(dt);
  animationFrameId = requestAnimationFrame(loop);
}

function startLoop(): void {
  if (!animationFrameId) {
    lastTime = 0;
    animationFrameId = requestAnimationFrame(loop);
  }
}

// ---------------------------------------------------------------------------
// Task UI (Phase 4 — Rounds, Tasks & Betrayal)
// ---------------------------------------------------------------------------

interface TaskError {
  taskId: string;
  code: string;
  message: string;
}

let taskPanel: HTMLDivElement | null = null;
let toastEl: HTMLDivElement | null = null;
let toastTimer: number | null = null;
let lastTaskError: TaskError | null = null;
let lastEmittedTaskId: string | null = null;

function ensureTaskPanel(): HTMLDivElement {
  if (!taskPanel) {
    const panel = document.createElement('div');
    panel.id = 'task-panel';
    Object.assign(panel.style, {
      position: 'absolute',
      top: '110px',
      right: '18px',
      width: '330px',
      zIndex: '40',
      pointerEvents: 'auto',
      display: 'none',
      fontFamily: '"Courier New", monospace',
      fontSize: '12px',
      color: PALETTE.text,
    });
    document.body.appendChild(panel);
    taskPanel = panel;
  }
  return taskPanel;
}

function escapeHtml(s: string): string {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

function showToast(text: string, isError = false): void {
  if (!toastEl) {
    const el = document.createElement('div');
    Object.assign(el.style, {
      position: 'fixed',
      bottom: '22px',
      left: '50%',
      transform: 'translateX(-50%)',
      padding: '10px 16px',
      borderRadius: '4px',
      zIndex: '50',
      pointerEvents: 'none',
      fontFamily: '"Courier New", monospace',
      fontSize: '12px',
      color: '#e8eaf2',
    });
    document.body.appendChild(el);
    toastEl = el;
  }
  if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
  toastEl.textContent = text;
  toastEl.style.background = isError ? '#5a1a1a' : '#1a1a2e';
  toastEl.style.border = `1px solid ${isError ? '#8a4a4a' : '#b8c4d8'}`;
  toastEl.style.display = 'block';
  toastTimer = setTimeout(() => {
    toastEl!.style.display = 'none';
    toastTimer = null;
  }, 3000);
}

function myTasks(state: GameState): Task[] {
  if (!myPlayerId) return [];
  return state.tasks.filter(t => t.status === 'active' && t.assignedTo.includes(myPlayerId!));
}

function participantsOf(state: GameState, task: Task): string {
  return task.assignedTo
    .map(id => {
      const p = state.players.get(id);
      if (!p) return '';
      return `<span style="display:inline-block; margin:0 4px 2px 0; padding:1px 6px; background:rgba(184,196,216,0.12); border:1px solid rgba(184,196,216,0.35); border-radius:3px; color:#b8c4d8; font-size:10px;">${escapeHtml(p.name)}${id === myPlayerId ? ' (you)' : ''}</span>`;
    })
    .join('');
}

function submitLabel(task: Task): string {
  switch (task.type) {
    case 'pair': return 'Decide';
    case 'vote': return 'Vote';
    default: return 'Submit';
  }
}

// Which server action this client should send for the task, given its current data.
function plannedAction(task: Task): string | null {
  const me = myPlayerId;
  if (!me) return null;

  // Mini-game tasks are submitted via the mini-game panel's own onSubmit;
  // the outer submit button is a no-op for them.
  if (task.data && typeof task.data === 'object' && (task.data as Record<string, unknown>).miniGame) {
    return null;
  }

  switch (task.id) {
    case 'task_1_introduction': {
      const submissions = (task.data.submissions as Record<string, unknown> | undefined);
      return submissions && Object.prototype.hasOwnProperty.call(submissions, me) ? 'vote_liar' : 'submit_claims';
    }
    case 'task_2_gift': return 'choose_gift';
    case 'task_3_lights': return 'allocate_power';
    case 'task_4_ration': return 'distribute_ration';
    case 'task_5_cropped': return 'submit_evidence';
    case 'task_6_empty_name': return 'cast_vote';
    case 'task_7_promise': return 'promise_trust';
    case 'task_8_circle': return 'share_clue';
    case 'task_9_ledger': return 'confirm_ledger';
    case 'task_10_chair': return 'cast_vote';
    case 'task_11_last_question': return 'answer_last_question';
    case 'task_12_dual_key': return 'dual_key_authorize';
    default:
      switch (task.type) {
        case 'shared': return 'submit_claims';
        case 'private': return 'submit_evidence';
        case 'pair': return 'choose_gift';
        case 'vote': return 'cast_vote';
        case 'evidence': return 'submit_evidence';
        default: return null;
      }
  }
}

function field(id: string, card: HTMLElement): HTMLInputElement | null {
  return card.querySelector(`#${id}`) as HTMLInputElement | null;
}

function checkedRadio(name: string, card: HTMLElement): string | null {
  const el = card.querySelector(`input[name="${name}"]:checked`) as HTMLInputElement | null;
  return el ? el.value : null;
}

function pairTaskBody(task: Task, action: string, question: string, labels: [string, string]): string {
  return `
    <div style="color:#b8c4d8; font-size:10px; margin-bottom:10px;">${question}</div>
    <button data-action="${action}" data-choice="${labels[0]}" data-task-id="${escapeHtml(task.id)}" style="padding:8px 14px; font-family:'Courier New', monospace; font-size:12px; background:#f5a623; color:#050508; border:none; border-radius:3px; margin-right:8px; cursor:pointer;">${escapeHtml(labels[0])}</button>
    <button data-action="${action}" data-choice="${labels[1]}" data-task-id="${escapeHtml(task.id)}" style="padding:8px 14px; font-family:'Courier New', monospace; font-size:12px; background:#3a3a5a; color:#e8eaf2; border:1px solid #b8c4d8; border-radius:3px; cursor:pointer;">${escapeHtml(labels[1])}</button>
    <div style="margin-top:9px;"><div style="color:#b8c4d8; font-size:10px; margin-bottom:3px;">Say something to your partner:</div><input id="whisper-${task.id}" type="text" maxlength="120" style="width:100%; padding:5px 8px; font-family:'Courier New', monospace; font-size:11px; background:#0a0a0c; color:#e8eaf2; border:1px solid #b8c4d8; border-radius:3px; box-sizing:border-box;"/></div>
  `;
}

function renderTaskBody(state: GameState, task: Task, action: string): string {
  const me = myPlayerId!;
  const partners = participantsOf(state, task);
  const partnerLine = partners ? `<div style="margin:7px 0 3px; color:#b8c4d8; font-size:10px;">With: ${partners}</div>` : '';

  switch (action) {
    case 'submit_claims':
      return `
        ${partnerLine}
        <div style="color:#b8c4d8; font-size:10px; margin-bottom:6px;">Write three claims about yourself. Exactly one is a lie.</div>
        ${[0, 1, 2].map(i => `<div style="margin-bottom:6px;"><input id="claim-${i}-${task.id}" type="text" placeholder="Claim ${i + 1}" maxlength="80" style="width:100%; padding:6px 8px; font-family:'Courier New', monospace; font-size:12px; background:#0a0a0c; color:#e8eaf2; border:1px solid #b8c4d8; border-radius:3px; box-sizing:border-box;"/></div>`).join('')}
        <div style="color:#b8c4d8; font-size:10px; margin:10px 0 4px;">Which claim is the lie?</div>
        ${[0, 1, 2].map(i => `<label style="display:block; margin:3px 0; color:#e8eaf2;"><input type="radio" name="lie-${task.id}" value="${i}" style="margin-right:8px;"> Claim ${i + 1}</label>`).join('')}
      `;
    case 'vote_liar': {
      const submissions = (task.data.submissions as Record<string, { claims: unknown[] }> | undefined) ?? {};
      const rows = Object.entries(submissions).map(([pid, sub]) => {
        const p = state.players.get(pid);
        const name = p ? escapeHtml(p.name) : `Participant ${pid.slice(-4)}`;
        const claims = Array.isArray(sub.claims) ? sub.claims.map(c => escapeHtml(String(c))).join(' · ') : '';
        return `<label style="display:block; margin:4px 0; padding:6px 8px; background:rgba(184,196,216,0.06); border:1px solid rgba(184,196,216,0.15); border-radius:3px; cursor:pointer; color:#e8eaf2;">
          <input type="radio" name="liar-${task.id}" value="${pid}" style="margin-right:8px;"> ${name} — "${claims}"
        </label>`;
      }).join('');
      return `${partnerLine}<div style="color:#b8c4d8; font-size:10px; margin-bottom:6px;">Claims are in. Vote whose claim you believe is the lie.</div>${rows || '<div style="color:#8a8aa8; font-size:11px;">No claims yet.</div>'}`;
    }
    case 'allocate_power': {
      const rows = [...state.players.values()]
        .filter(p => p.connected && !p.eliminated && p.chamberIndex != null)
        .map(p => `<label style="display:block; margin:4px 0; color:#e8eaf2;">
          Chamber ${p.chamberIndex} — ${escapeHtml(p.name)}
          <input id="alloc-${p.chamberIndex}-${task.id}" type="number" min="0" max="10" value="0" style="margin-left:8px; width:44px; padding:3px 6px; font-family:'Courier New', monospace; font-size:11px; background:#0a0a0c; color:#e8eaf2; border:1px solid #b8c4d8; border-radius:3px;"/>
        </label>`).join('');
      return `<div style="color:#b8c4d8; font-size:10px; margin-bottom:6px;">Allocate power points to chambers.</div>${rows || '<div style="color:#8a8aa8; font-size:11px;">No living participants.</div>'}`;
    }
    case 'distribute_ration': {
      const others = [...state.players.values()].filter(p => p.connected && !p.eliminated && p.id !== me);
      const rows = others.map(p => `<label style="display:block; margin:4px 0; color:#e8eaf2;"><input type="checkbox" data-pid="${escapeHtml(p.id)}" style="margin-right:8px;"> ${escapeHtml(p.name)}</label>`).join('');
      return `<div style="color:#b8c4d8; font-size:10px; margin-bottom:6px;">Your ration — give it to the living.</div>${rows || '<div style="color:#8a8aa8; font-size:11px;">No one else living.</div>'}`;
    }
    case 'submit_evidence':
      return `<div style="color:#b8c4d8; font-size:10px; margin-bottom:6px;">Submit evidence to the record.</div><textarea id="evid-${task.id}" rows="3" style="width:100%; padding:6px 8px; font-family:'Courier New', monospace; font-size:12px; background:#0a0a0c; color:#e8eaf2; border:1px solid #b8c4d8; border-radius:3px; box-sizing:border-box;"></textarea>`;
    case 'cast_vote': {
      const targets = [...state.players.values()].filter(p => p.connected && !p.eliminated && p.id !== me);
      const rows = targets.map(p => `<label style="display:block; margin:4px 0; color:#e8eaf2;"><input type="radio" name="vote-${task.id}" value="${escapeHtml(p.id)}" style="margin-right:8px;"> ${escapeHtml(p.name)}</label>`).join('');
      return `<div style="color:#b8c4d8; font-size:10px; margin-bottom:6px;">Vote one living player out of the Institute.</div>${rows || '<div style="color:#8a8aa8; font-size:11px;">No one else to vote for.</div>'}`;
    }
    case 'confirm_ledger': {
      const entries = [...state.ledger].reverse();
      const rows = entries.map((entry: LedgerEntry, i) => {
        const entryId = `ledger-${entry.round}-${i}`;
        return `<div style="margin:7px 0; padding:7px 9px; background:rgba(184,196,216,0.06); border:1px solid rgba(184,196,216,0.15); border-radius:3px;">
          <div style="color:#b8c4d8; font-size:10px; margin-bottom:3px;">Round ${entry.round}${entry.edited ? ' · edited' : ''}</div>
          <div style="color:#e8eaf2; font-size:12px; margin-bottom:6px;">"${escapeHtml(entry.description)}"</div>
          <div style="display:flex; gap:12px; align-items:center; flex-wrap:wrap; margin-bottom:6px;">
            <label style="display:flex; align-items:center; gap:5px; color:#e8eaf2; cursor:pointer;"><input type="radio" name="ledger-${entryId}" value="confirm" style="margin-right:4px;"> Confirm</label>
            <label style="display:flex; align-items:center; gap:5px; color:#e8eaf2; cursor:pointer;"><input type="radio" name="ledger-${entryId}" value="deny" style="margin-right:4px;"> Deny</label>
            <label style="display:flex; align-items:center; gap:5px; color:#e8eaf2; cursor:pointer;"><input type="radio" name="ledger-${entryId}" value="reinterpret" style="margin-right:4px;"> Reinterpret</label>
          </div>
          <button data-action="confirm_ledger" data-entry-id="${escapeHtml(entryId)}" data-task-id="${escapeHtml(task.id)}" style="padding:5px 10px; font-family:'Courier New', monospace; font-size:11px; background:#f5a623; color:#050508; border:none; border-radius:3px; cursor:pointer;">Respond</button>
        </div>`;
      }).join('');
      return `${partnerLine}<div style="color:#b8c4d8; font-size:10px; margin-bottom:6px;">The ledger. Confirm, deny, or reinterpret each entry.</div>${rows || '<div style="color:#8a8aa8; font-size:11px;">No ledger entries yet.</div>'}`;
    }
    case 'choose_gift': return pairTaskBody(task, 'choose_gift', 'A gift is offered. Keep it, or swap for what is behind door two?', ['Keep', 'Swap']);
    case 'promise_trust': return pairTaskBody(task, 'promise_trust', 'Trust your partner, or betray them?', ['Trust', 'Betray']);
    case 'dual_key_authorize': return pairTaskBody(task, 'dual_key_authorize', 'Dual-key door — both of you must turn the key.', ['Authorize', 'Decline']);
    case 'answer_last_question':
      return `
        <div style="color:#b8c4d8; font-size:10px; margin-bottom:10px;">Take the door alone, or stay with the others?</div>
        <button data-action="answer_last_question" data-choice="take" data-task-id="${escapeHtml(task.id)}" style="padding:8px 14px; font-family:'Courier New', monospace; font-size:12px; background:#f5a623; color:#050508; border:none; border-radius:3px; margin-right:8px; cursor:pointer;">Take the door</button>
        <button data-action="answer_last_question" data-choice="stay" data-task-id="${escapeHtml(task.id)}" style="padding:8px 14px; font-family:'Courier New', monospace; font-size:12px; background:#3a3a5a; color:#e8eaf2; border:1px solid #b8c4d8; border-radius:3px; cursor:pointer;">Stay</button>
      `;
    case 'share_clue':
      return `<div style="color:#b8c4d8; font-size:10px; margin-bottom:6px;">Whisper a clue to your circle.</div><textarea id="clue-${task.id}" rows="2" style="width:100%; padding:6px 8px; font-family:'Courier New', monospace; font-size:12px; background:#0a0a0c; color:#e8eaf2; border:1px solid #b8c4d8; border-radius:3px; box-sizing:border-box;"></textarea>`;
    default:
      return `<div style="color:#8a8aa8; font-size:11px;">No client action wired for this task type.</div>`;
  }
}

function renderTaskCard(state: GameState, task: Task): string | null {
  const miniGameId = task.data && typeof task.data === 'object'
    ? (task.data as Record<string, unknown>).miniGame
    : undefined;

  // Mini-game task: render a DOM panel instead of an inline HTML form. The
  // mini-game is rendered into the container after the panel HTML is set.
  if (miniGameId) {
    const err = lastTaskError && lastTaskError.taskId === task.id
      ? `<div style="color:#8a4a4a; font-size:10px; margin:7px 0 2px;">${escapeHtml(lastTaskError.message)}</div>`
      : '';
    return `
      <div class="task-card" style="margin:8px 0; padding:9px; background:rgba(184,196,216,0.05); border:1px solid rgba(184,196,216,0.2); border-radius:5px;">
        <div style="color:#b8c4d8; font-size:9px; letter-spacing:0.6px; text-transform:uppercase; margin-bottom:4px;">mini-game${task.round != null ? ` — round ${task.round}` : ''}</div>
        <div style="color:#e8eaf2; font-size:13px; font-weight:bold; margin-bottom:2px;">${escapeHtml(task.title)}</div>
        <div style="color:#8a8aa8; font-size:10px; margin-bottom:7px;">${escapeHtml(task.description)}</div>
        <div id="minigame-${task.id}" style="margin:8px 0; padding:8px; background:rgba(184,196,216,0.05); border:1px solid rgba(184,196,216,0.2); border-radius:4px;"></div>
        ${err}
        <button data-action="submit" data-task-id="${escapeHtml(task.id)}" style="margin-top:9px; padding:7px 14px; font-family:'Courier New', monospace; font-size:12px; background:#f5a623; color:#050508; border:none; border-radius:3px; cursor:pointer;">Submit</button>
      </div>
    `;
  }

  const action = plannedAction(task);
  if (!action) return null;
  const err = lastTaskError && lastTaskError.taskId === task.id
    ? `<div style="color:#8a4a4a; font-size:10px; margin:7px 0 2px;">${escapeHtml(lastTaskError.message)}</div>`
    : '';
  return `
    <div class="task-card" style="margin:8px 0; padding:9px; background:rgba(184,196,216,0.05); border:1px solid rgba(184,196,216,0.2); border-radius:5px;">
      <div style="color:#b8c4d8; font-size:9px; letter-spacing:0.6px; text-transform:uppercase; margin-bottom:4px;">${escapeHtml(task.type)}${task.round != null ? ` — round ${task.round}` : ''}</div>
      <div style="color:#e8eaf2; font-size:13px; font-weight:bold; margin-bottom:2px;">${escapeHtml(task.title)}</div>
      <div style="color:#8a8aa8; font-size:10px; margin-bottom:7px;">${escapeHtml(task.description)}</div>
      ${renderTaskBody(state, task, action)}
      ${err}
      <button data-action="submit" data-task-id="${escapeHtml(task.id)}" style="margin-top:9px; padding:7px 14px; font-family:'Courier New', monospace; font-size:12px; background:#f5a623; color:#050508; border:none; border-radius:3px; cursor:pointer;">${submitLabel(task)}</button>
    </div>
  `;
}

function renderTaskUI(): void {
  const panel = ensureTaskPanel();
  if (!state || !myPlayerId) {
    panel.style.display = 'none';
    return;
  }
  const tasks = myTasks(state);
  const me = state.players.get(myPlayerId);

  if (!tasks.length) {
    panel.style.display = 'none';
    return;
  }

  let html = `<div style="background:rgba(10,10,12,0.94); border:1px solid #b8c4d8; padding:10px; border-radius:6px; box-shadow:0 0 18px rgba(0,0,0,0.75);">
    <div style="color:#8a8aa8; font-size:10px; letter-spacing:1px; text-transform:uppercase; margin-bottom:8px; padding-bottom:4px; border-bottom:1px solid #3a3a5a;">Round ${state.round} — ${state.phase.replace('_', ' ')}</div>
    <div style="color:#f5a623; font-size:11px; margin-bottom:10px;">Life: ${'●'.repeat(me!.lifePoints)}${'○'.repeat(Math.max(0, 3 - me!.lifePoints))}&nbsp;&nbsp;·&nbsp;&nbsp;Betrayal tokens: ${me!.betrayalTokens} (secret)</div>`;

  for (const task of tasks) {
    const card = renderTaskCard(state, task);
    if (card) html += card;
  }

  html += `</div>`;
  panel.innerHTML = html;
  panel.style.display = 'block';
  attachTaskPanelListeners(panel);

  // Render any mini-game panels into their containers and wire their submit
  // back to the server as a task action.
  for (const task of tasks) {
    const miniGameId = task.data && typeof task.data === 'object'
      ? (task.data as Record<string, unknown>).miniGame
      : undefined;
    if (!miniGameId) continue;
    const container = document.getElementById(`minigame-${task.id}`);
    if (!container) continue;
    renderMiniGame(container, miniGameId as string, task.data as Record<string, unknown>, (data) => {
      const gameId = miniGameId as string;
      if (gameId === 'cipher-lock') {
        emitTaskAction(task.id, 'submit_cipher_lock', { code: data.code });
      } else if (gameId === 'contradiction') {
        emitTaskAction(task.id, 'submit_contradiction', { statementIds: data.statementIds });
      } else {
        emitTaskAction(task.id, 'submit_mini_game', data);
      }
    });
  }
}

function attachTaskPanelListeners(panel: HTMLDivElement): void {
  panel.querySelectorAll('button[data-task-id]').forEach(el => {
    const btn = el as HTMLButtonElement;
    touchTargetStyle(btn);
    btn.addEventListener('click', () => handleTaskCardClick(btn));
  });
}

function emitTaskAction(taskId: string, action: string, payload: Record<string, unknown>): void {
  if (!socket) return;
  lastEmittedTaskId = taskId;
  socket.emit('task:action', taskId, action, payload);
}

function handleTaskCardClick(btn: HTMLButtonElement): void {
  if (!state || !myPlayerId || !socket) return;
  const taskId = btn.dataset.taskId!;
  const datasetAction = btn.dataset.action!;
  const card = btn.closest('.task-card')! as HTMLElement;
  if (!card) return;
  const task = state.tasks.find(t => t.id === taskId);
  if (!task) return;

  let action = datasetAction;
  let payload: Record<string, unknown> | null = null;

  if (datasetAction === 'submit') {
    action = plannedAction(task) || 'submit_claims';
    // Mini-game tasks: the mini-game panel emits its own action on submit;
    // ignore the outer submit button.
    if (task.data && typeof task.data === 'object' && (task.data as Record<string, unknown>).miniGame) {
      return;
    }
  }

  const partnerId = task.assignedTo.find(id => id !== myPlayerId);

  switch (action) {
    case 'submit_claims': {
      const claims = [0, 1, 2].map(i => field(`claim-${i}-${taskId}`, card)?.value.trim());
      if (!claims.every(c => c != null && c !== '')) { showToast('Enter all three claims.'); return; }
      const lie = checkedRadio(`lie-${taskId}`, card);
      if (!lie) { showToast('Pick which claim is the lie.'); return; }
      payload = { claims: claims as string[], lieIndex: Number(lie) };
      break;
    }
    case 'vote_liar': {
      const target = checkedRadio(`liar-${taskId}`, card);
      if (!target) { showToast('Pick a claim author.'); return; }
      payload = { targetId: target };
      break;
    }
    case 'allocate_power': {
      const allocations: Record<string, number> = {};
      card.querySelectorAll('input[id^="alloc-"]').forEach(el => {
        const input = el as HTMLInputElement;
        const m = input.id.match(/^alloc-(\d+)-/);
        if (m) allocations[m[1]] = Math.max(0, Math.min(10, Number(input.value) || 0));
      });
      payload = { allocations };
      break;
    }
    case 'distribute_ration': {
      const recipients = Array.from(card.querySelectorAll('input[data-pid]:checked')).map(el => el.getAttribute('data-pid')!);
      payload = { recipients };
      break;
    }
    case 'submit_evidence': {
      const evidence = field(`evid-${taskId}`, card)?.value.trim();
      if (!evidence) { showToast('Write your evidence first.'); return; }
      payload = { evidence };
      break;
    }
    case 'cast_vote': {
      const target = checkedRadio(`vote-${taskId}`, card);
      if (!target) { showToast('Pick a player to vote for.'); return; }
      payload = { targetId: target };
      break;
    }
    case 'confirm_ledger': {
      const entryId = btn.getAttribute('data-entry-id')!;
      const response = checkedRadio(`ledger-${entryId}`, card);
      if (!response) { showToast('Pick confirm, deny, or reinterpret.'); return; }
      payload = { entryId, response };
      break;
    }
    case 'choose_gift': case 'promise_trust': case 'dual_key_authorize': {
      const choice = btn.getAttribute('data-choice')!;
      payload = { choice };
      const whisper = field(`whisper-${taskId}`, card)?.value.trim();
      if (whisper && partnerId) {
        socket.emit('chat:send', 'whisper', [partnerId], whisper);
      }
      break;
    }
    case 'answer_last_question': {
      const choice = btn.getAttribute('data-choice')!;
      payload = { takeDoor: choice === 'take' };
      break;
    }
    case 'share_clue': {
      const clue = field(`clue-${taskId}`, card)?.value.trim();
      if (!clue) { showToast('Write a clue first.'); return; }
      payload = { clue };
      break;
    }
    default:
      showToast(`No client action wired for "${action}".`);
      return;
  }

  emitTaskAction(taskId, action, payload!);
}

// ---------------------------------------------------------------------------
// Communication UI (Phase 5 — room / circle / whisper chat, voice lines)
// ---------------------------------------------------------------------------

function ensureChatPanel(): HTMLDivElement {
  if (!chatPanel) {
    const el = document.createElement('div');
    el.id = 'chat-panel';
    Object.assign(el.style, {
      position: 'absolute',
      bottom: '16px',
      left: '16px',
      width: 'min(340px, calc(100vw - 32px))',
      zIndex: '45',
      pointerEvents: 'auto',
      display: 'none',
      fontFamily: '"Courier New", monospace',
    });
    document.body.appendChild(el);
    chatPanel = el;
  }
  return chatPanel;
}

function whisperFlicker(playerId: string): void {
  const now = Date.now();
  if (chatUIState.whisperFlickers.some(f => f.playerId === playerId && f.expiresAt > now)) return;
  chatUIState.whisperFlickers.push({ playerId, expiresAt: now + 700 });
  chatUIState.whisperFlickers = chatUIState.whisperFlickers.filter(f => f.expiresAt > now);
}

// Players this client may address (WHO-not-WHAT recipient selection).
function eligibleRecipients(state: GameState): Player[] {
  if (!state || !myPlayerId) return [];
  return [...state.players.values()].filter(
    p => p.id !== myPlayerId && !p.isNPC && p.connected && (!p.eliminated || p.ghost)
  );
}

function recipientChips(state: GameState): string {
  const els = eligibleRecipients(state);
  if (!els.length) return '<div style="color:#8a8aa8; font-size:10px;">No one available.</div>';
  return els
    .map(p => {
      const sel = chatUIState.recipients.includes(p.id);
      return `<span class="chat-chip" data-pid="${escapeHtml(p.id)}" style="display:inline-block; margin:2px 4px 2px 0; padding:2px 7px; background:${sel ? 'rgba(245,166,35,0.2)' : 'rgba(184,196,216,0.08)'}; border:1px solid ${sel ? '#f5a623' : 'rgba(184,196,216,0.25)'}; border-radius:3px; color:#e8eaf2; font-size:11px; cursor:pointer;">${escapeHtml(p.name)}${p.ghost ? ' (ghost)' : ''}</span>`;
    })
    .join('');
}

function renderChatMessages(msgs: ChatMessage[]): string {
  return msgs
    .map(m => {
      const sender = state!.players.get(m.senderId!);
      const name = sender ? escapeHtml(sender.name) : m.senderId ? `Player ${m.senderId.slice(-4)}` : 'The Voice';
      const isMe = m.senderId === myPlayerId;
      const isWhisper = m.channel === 'whisper';
      const ts = new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const channelColor = m.channel === 'room' ? '#b8c4d8' : m.channel === 'circle' ? '#f5a623' : '#8a8aa8';
      return `<div style="display:flex; flex-direction:column; gap:2px; padding:4px 7px; border-radius:4px; border-left:3px solid ${channelColor}44; background:rgba(184,196,216,${isMe ? 0.08 : 0.03});">
        <div style="display:flex; gap:6px; align-items:baseline;">
          <span style="font-size:9px; color:${channelColor}; letter-spacing:0.5px;">${m.channel.toUpperCase()}${isWhisper ? ' ✦' : ''}</span>
          <span style="font-size:11px; font-weight:bold; color:${isMe ? '#f5a623' : '#e8eaf2'}">${name}${isMe ? ' (you)' : ''}</span>
          <span style="font-size:9px; color:#5a5a7a; margin-left:auto;">${ts}</span>
        </div>
        <div style="font-size:12px; color:#e8eaf2; white-space:pre-wrap; line-height:1.35;">${escapeHtml(m.content)}</div>
      </div>`;
    })
    .join('');
}

function renderChatUI(): void {
  const panel = ensureChatPanel();
  if (!state || !myPlayerId) {
    panel.style.display = 'none';
    return;
  }
  panel.style.display = 'block';
  const me = state.players.get(myPlayerId);
  const isGhost = !!(me && me.ghost);
  const canSpeak = !!(me && (!me.eliminated || me.ghost));
  // Ghosts are restricted to the whisper channel.
  if (isGhost && chatUIState.channel !== 'whisper') {
    chatUIState.channel = 'whisper';
    chatUIState.recipients = [];
  }
  const msgs = chatMessages.filter(m => m.channel === chatUIState.channel);

  const tab = (ch: ChatChannel) => {
    const active = chatUIState.channel === ch;
    return `<button data-ch="${ch}" class="chat-tab" style="padding:5px 9px; font-family:'Courier New',monospace; font-size:11px; border:none; border-radius:3px; cursor:pointer; background:${active ? 'rgba(245,166,35,0.18)' : 'rgba(10,10,12,0.6)'}; color:${active ? '#f5a623' : '#b8c4d8'}; border:1px solid ${active ? '#f5a623' : 'rgba(184,196,216,0.25)'};">${ch.toUpperCase()}${ch === 'whisper' && chatUIState.whisperFlickers.length ? ' ⚡' : ''}</button>`;
  };

  const recipientUI =
    chatUIState.channel !== 'room'
      ? `<div style="margin:8px 0 4px;"><div style="color:#b8c4d8; font-size:10px; margin-bottom:4px;">Whisper to ${chatUIState.channel === 'whisper' ? '1 player' : '1–2 players'}</div>${recipientChips(state)}</div>`
      : '';

  panel.innerHTML = `
    <div style="background:rgba(10,10,12,0.95); border:1px solid #b8c4d8; border-radius:6px; width:100%; max-height:62vh; display:flex; flex-direction:column;">
      <div style="padding:8px 10px; border-bottom:1px solid #3a3a5a; display:flex; gap:7px; align-items:center; justify-content:space-between;">
        <div style="display:flex; gap:7px; align-items:center;">
          ${isGhost ? tab('whisper') : `${tab('room')}${tab('circle')}${tab('whisper')}`}
        </div>
        <button id="chat-mute" style="padding:5px 9px; font-family:'Courier New',monospace; font-size:11px; border:none; border-radius:3px; cursor:pointer; background:rgba(10,10,12,0.6); color:${isMuted() ? '#8a8aa8' : '#b8c4d8'}; border:1px solid rgba(184,196,216,0.25);">${isMuted() ? 'Unmute' : 'Mute'}</button>
      </div>
      <div id="chat-list" style="flex:1; overflow-y:auto; padding:8px 10px; font-size:12px; display:flex; flex-direction:column; gap:6px;">
        ${msgs.length === 0 ? '<div style="color:#8a8aa8; font-size:11px; align-self:center; padding-top:8px;">No messages yet.</div>' : renderChatMessages(msgs)}
      </div>
      ${recipientUI}
      <div style="padding:8px 10px; border-top:1px solid #3a3a5a; display:flex; gap:6px;">
        <input id="chat-input" type="text" placeholder="${isGhost ? 'Whisper pool (costs 1 charge)…' : canSpeak ? 'Type a message…' : 'Silenced (eliminated)'}" maxlength="500" ${!canSpeak || isGhost ? 'disabled' : ''} style="flex:1; padding:6px 8px; font-family:'Courier New',monospace; font-size:12px; background:#0a0a0c; color:#e8eaf2; border:1px solid #b8c4d8; border-radius:3px;"/>
        <button id="chat-send" ${!canSpeak ? 'disabled' : ''} style="padding:6px 12px; font-family:'Courier New',monospace; font-size:12px; background:#f5a623; color:#050508; border:none; border-radius:3px; cursor:pointer;">Send</button>
        ${isGhost ? `<button id="chat-pool" style="padding:6px 12px; font-family:'Courier New',monospace; font-size:11px; background:#1a1a2e; color:#b8c4d8; border:1px solid #8a8aa8; border-radius:3px; cursor:pointer;">Pool (${me!.ghostCharges})</button>` : ''}
      </div>
      <div style="padding:6px 10px; font-size:9px; color:#8a8aa8; border-top:1px solid #3a3a5a;">
        ${isGhost ? `Ghost — whispers only, ${me!.ghostCharges} charge${me!.ghostCharges !== 1 ? 's' : ''} left.` : canSpeak ? 'Room: all · Circle: 2–3 (membership visible) · Whisper: 1 (glass flicker)' : 'Eliminated players cannot send.'}
      </div>
    </div>
  `;
  attachChatListeners(panel);
}

function attachChatListeners(panel: HTMLDivElement): void {
  panel.querySelectorAll('.chat-tab').forEach(el => {
    const btn = el as HTMLButtonElement;
    touchTargetStyle(btn);
    btn.addEventListener('click', () => {
      const ch = btn.dataset.ch as ChatChannel | undefined;
      if (!ch) return;
      chatUIState.channel = ch;
      // Whisper needs exactly one recipient; reset if the current selection is invalid.
      if (ch === 'whisper' && chatUIState.recipients.length !== 1) chatUIState.recipients = [];
      renderChatUI();
    });
  });

  panel.querySelectorAll('.chat-chip').forEach(el => {
    const chip = el as HTMLElement;
    touchTargetStyle(chip);
    chip.addEventListener('click', () => {
      const pid = chip.dataset.pid!;
      const idx = chatUIState.recipients.indexOf(pid);
      const max = chatUIState.channel === 'whisper' ? 1 : 2;
      if (idx >= 0) {
        chatUIState.recipients.splice(idx, 1);
      } else if (chatUIState.recipients.length < max) {
        chatUIState.recipients.push(pid);
      }
      renderChatUI();
    });
  });

  const send = panel.querySelector('#chat-send') as HTMLButtonElement | null;
  const input = panel.querySelector('#chat-input') as HTMLInputElement | null;
  const poolBtn = panel.querySelector('#chat-pool') as HTMLButtonElement | null;
  const doSend = () => {
    if (!socket || !state || !myPlayerId) return;
    const isGhost = !!state.players.get(myPlayerId)!.ghost;
    if (isGhost) {
      // Ghosts can only whisper via pool message (WHO-not-WHAT).
      if (chatUIState.recipients.length !== 1) { showToast('Select exactly 1 player to whisper to.'); return; }
      socket.emit('ghost:pool_message', chatUIState.recipients[0]);
      renderChatUI();
      return;
    }
    const content = input?.value.trim();
    if (!content) { showToast('Type a message.'); return; }
    const channel = chatUIState.channel;
    let recipientIds: string[] = [];
    if (channel === 'whisper') {
      if (chatUIState.recipients.length !== 1) { showToast('Select exactly 1 player to whisper to.'); return; }
      recipientIds = [...chatUIState.recipients];
    } else if (channel === 'circle') {
      if (chatUIState.recipients.length < 1 || chatUIState.recipients.length > 2) { showToast('Select 1–2 players for the circle.'); return; }
      recipientIds = [...chatUIState.recipients];
    }
    socket.emit('chat:send', channel, recipientIds, content);
    input!.value = '';
    renderChatUI();
  };
  send?.addEventListener('click', doSend);
  input?.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); doSend(); }
  });
  poolBtn?.addEventListener('click', doSend);
  const muteBtn = panel.querySelector('#chat-mute') as HTMLButtonElement | null;
  muteBtn?.addEventListener('click', () => {
    playButtonClick();
    setMuted(!isMuted());
    muteBtn.textContent = isMuted() ? 'Unmute' : 'Mute';
    muteBtn.style.color = isMuted() ? '#8a8aa8' : '#b8c4d8';
    persistence.setSettings({ volume: getVolume(), muted: isMuted() });
  });
}

function renderVoiceUI(): void {
  if (!voiceEl) {
    const el = document.createElement('div');
    el.id = 'voice-line';
    Object.assign(el.style, {
      position: 'fixed',
      top: '14px',
      left: '50%',
      transform: 'translateX(-50%)',
      padding: '10px 16px',
      borderRadius: '4px',
      zIndex: '55',
      pointerEvents: 'none',
      display: 'none',
      fontFamily: '"Courier New", monospace',
      fontSize: '14px',
      color: '#e8eaf2',
      textAlign: 'center',
    });
    document.body.appendChild(el);
    voiceEl = el;
  }
  if (!activeVoiceLine) {
    voiceEl.style.display = 'none';
    return;
  }
  voiceEl.style.background = 'rgba(10,10,12,0.92)';
  voiceEl.style.border = '1px solid #b8c4d8';
  voiceEl.style.display = 'block';
  voiceEl.textContent = activeVoiceLine.shown + (Date.now() % 800 < 400 ? ' ▋' : '');
}

// ---------------------------------------------------------------------------
// Archive UI (Phase 8 — documents, lore, Easter eggs)
// ---------------------------------------------------------------------------

let archiveOpen = false;
let archiveToast: { documentId: string; expiresAt: number } | null = null;

function archiveDocumentBody(docId: string): string {
  // Client-side mirror of the archive document catalog. The server is
  // authoritative for unlock conditions; the client renders what is unlocked.
  const catalog: Record<string, { title: string; body: string }> = {
    doc_welcome_letter: {
      title: 'Welcome to the Institute',
      body: 'You have been selected. One of you will earn freedom. The others will not. This is not a punishment. It is an opportunity.',
    },
    doc_the_glass: {
      title: 'On the Glass Between',
      body: 'The glass does not separate us from the truth. It separates us from each other. Look closely — you will see reflections that do not match.',
    },
    doc_betrayal_tokens: {
      title: 'The Betrayal Tokens',
      body: 'Each participant holds three tokens. They are secret. They are finite. They are the only currency the Institute respects.',
    },
    doc_previous_winner: {
      title: 'The Previous Winner',
      body: 'The last winner walked out the front door. They do not remember their name. They do not remember why they left.',
    },
    doc_dual_key: {
      title: 'The Dual-Key Exit',
      body: 'There is no record of two people leaving together. There is also no record of the glass ever being broken from both sides at once.',
    },
    doc_echo_whispers: {
      title: 'The Echo in the Walls',
      body: 'Someone is speaking through the vents. When you listen, the voice stops. When you speak, the voice answers.',
    },
  };
  return catalog[docId] ? `<div style="padding:10px;"><div style="color:#f5a623; font-size:13px; font-weight:bold; margin-bottom:4px;">${escapeHtml(catalog[docId].title)}</div><div style="color:#b8c4d8; font-size:12px; line-height:1.5; white-space:pre-wrap;">${escapeHtml(catalog[docId].body)}</div></div>` : '';
}

function renderArchiveUnlockToast(documentId: string): void {
  archiveToast = { documentId, expiresAt: Date.now() + 5000 };
  showToast(`Archive unlocked: ${archiveDocumentBody(documentId).match(/font-weight:bold;[^>]*>([^<]+)/)?.[1] || documentId}`, false);
}

function renderArchiveUI(): void {
  const panel = ensureChatPanel();
  if (!state || !myPlayerId) return;
  const unlocked = state.unlockedDocuments || new Set<string>();
  const ids = Array.from(unlocked);

  let html = `<div style="position:absolute; top:14px; right:14px; z-index:44; pointer-events:auto;">
    <button id="archive-btn" style="padding:8px 12px; font-family:'Courier New',monospace; font-size:11px; background:#1a1a2e; color:#b8c4d8; border:1px solid #b8c4d8; border-radius:3px; cursor:pointer;">Archive (${ids.length})</button>
  </div>`;

  if (archiveOpen) {
    html += `
      <div style="position:absolute; top:56px; right:14px; width:340px; max-height:52vh; background:rgba(10,10,12,0.95); border:1px solid #b8c4d8; border-radius:6px; padding:12px; display:flex; flex-direction:column; z-index:45; pointer-events:auto;">
        <div style="color:#f5a623; font-size:12px; font-weight:bold; margin-bottom:10px; border-bottom:1px solid #3a3a5a; padding-bottom:6px;">The Archive</div>
        <div id="archive-list" style="flex:1; overflow-y:auto; font-size:12px; color:#e8eaf2; display:flex; flex-direction:column; gap:10px;">
          ${ids.length === 0 ? '<div style="color:#8a8aa8; font-size:11px;">No documents unlocked yet.</div>' : ids.map(id => `<div style="background:rgba(184,196,216,0.05); border:1px solid rgba(184,196,216,0.15); border-radius:4px; padding:8px;">${archiveDocumentBody(id)}</div>`).join('')}
        </div>
        <button id="archive-close" style="margin-top:10px; padding:6px 12px; font-family:'Courier New',monospace; font-size:11px; background:#1a1a2e; color:#b8c4d8; border:1px solid #b8c4d8; border-radius:3px; cursor:pointer;">Close</button>
      </div>
    `;
  }

  if (archiveToast && Date.now() < archiveToast.expiresAt) {
    html += `<div style="position:absolute; top:70px; left:50%; transform:translateX(-50%); z-index:50; pointer-events:none; padding:8px 12px; background:#f5a623; color:#050508; border-radius:3px; font-family:'Courier New',monospace; font-size:11px; font-weight:bold;">New archive document unlocked</div>`;
  }

  panel.innerHTML = html;
  attachArchiveListeners();
}

function attachArchiveListeners(): void {
  const btn = document.getElementById('archive-btn') as HTMLButtonElement | null;
  const close = document.getElementById('archive-close') as HTMLButtonElement | null;
  if (btn && !btn.dataset.archBound) {
    btn.dataset.archBound = '1';
    btn.addEventListener('click', () => {
      archiveOpen = !archiveOpen;
      renderArchiveUI();
    });
  }
  if (close && !close.dataset.archBound) {
    close.dataset.archBound = '1';
    close.addEventListener('click', () => {
      archiveOpen = false;
      renderArchiveUI();
    });
  }
}

// ---------------------------------------------------------------------------
// Endings & Reveal Screen (Phase 9 — all 6 endings, reveal screen)
// ---------------------------------------------------------------------------

const ENDING_DESCRIPTIONS: Record<string, { title: string; body: string; tone: string }> = {
  last_survivor: {
    title: 'Last Survivor',
    body: 'You outlasted everyone else. The Institute keeps its word — sort of. You are free to go. The door opens. You walk through it alone.',
    tone: 'The glass is cold. You are the only one left who remembers the others.',
  },
  empty_room: {
    title: 'Empty Room',
    body: 'You were the final one standing, but the room is empty. The freedom you earned came at the cost of everyone else. The Institute is satisfied.',
    tone: 'Victory tastes like silence. No one is left to congratulate you.',
  },
  good_person: {
    title: 'Good Person',
    body: 'You helped others, never betrayed, never seized control. The Institute lets you leave — but not because you deserved to. Because you were useful.',
    tone: 'Kindness here is its own punishment. You carry what you did for them.',
  },
  architect: {
    title: 'Architect',
    body: 'You reached the control room and took control. The systems answer to you now. But the glass remains, and you are still inside it.',
    tone: 'Control is an illusion the Institute lets you keep, for now.',
  },
  silence: {
    title: 'Silence',
    body: 'You refused to take the door alone. You withdrew from the competition. The Institute has no use for a player who will not play.',
    tone: 'You said no. The glass does not care.',
  },
  glass_between_two: {
    title: 'The Glass Between Two',
    body: 'Secret Ending VI. You refused the premise. Neither of you took the door alone. Together, you turned the key. The glass between you did not break — it became a bridge.',
    tone: 'The Institute never anticipated this. Two escape together. The rules break.',
  },
};

function renderEndingScreen(): void {
  const panel = ensureChatPanel();
  if (!matchEnding || !state) {
    panel.style.display = 'none';
    return;
  }
  panel.style.display = 'block';
  panel.innerHTML = '';
  const ending = ENDING_DESCRIPTIONS[matchEnding.endingType] || ENDING_DESCRIPTIONS.last_survivor;
  const winners = matchEnding.winners
    .map(id => {
      const p = state!.players.get(id);
      return p ? escapeHtml(p.name) : `Participant ${id.slice(-4)}`;
    })
    .join(', ') || '—';

  const secret = matchEnding.endingType === 'glass_between_two';

  panel.innerHTML = `
    <div style="position:absolute; top:0; left:0; width:100%; height:100%; background:rgba(5,5,8,0.96); z-index:60; pointer-events:auto; display:flex; flex-direction:column; align-items:center; justify-content:center; font-family:'Courier New',monospace; color:#e8eaf2; text-align:center; padding:24px;">
      <div style="color:${secret ? '#f5a623' : '#b8c4d8'}; font-size:11px; letter-spacing:2px; text-transform:uppercase; margin-bottom:16px;">The Institute Announces</div>
      <div style="color:#e8eaf2; font-size:28px; font-weight:bold; margin-bottom:8px; line-height:1.3;">${escapeHtml(ending.title)}</div>
      <div style="color:#8a8aa8; font-size:12px; max-width:420px; margin:0 auto 24px; line-height:1.6;">${escapeHtml(ending.body)}</div>
      <div style="color:#f5a623; font-size:12px; margin-bottom:16px;">Winners: ${winners}</div>
      <div style="color:#5a5a7a; font-size:10px; max-width:460px; margin:0 auto 28px; line-height:1.5; font-style:italic;">${escapeHtml(ending.tone)}</div>
      <div style="margin-top:24px;">
        ${!matchEnding.revealed
          ? `<button id="ending-reveal" style="padding:10px 20px; font-family:'Courier New',monospace; font-size:13px; background:#f5a623; color:#050508; border:none; border-radius:4px; cursor:pointer;">Reveal the evidence</button>`
          : `<button id="ending-reveal" style="padding:10px 20px; font-family:'Courier New',monospace; font-size:13px; background:#1a1a2e; color:#b8c4d8; border:1px solid #b8c4d8; border-radius:4px; cursor:pointer;">The evidence stands</button>`}
        <button id="ending-close" style="margin-left:12px; padding:10px 20px; font-family:'Courier New',monospace; font-size:13px; background:transparent; color:#8a8aa8; border:1px solid #3a3a5a; border-radius:4px; cursor:pointer;">Close</button>
      </div>
      ${secret
        ? `<div style="margin-top:28px; color:#5a1a1a; font-size:10px; letter-spacing:1px;">This ending was never supposed to be possible.</div>`
        : ''}
    </div>
  `;

  const reveal = document.getElementById('ending-reveal') as HTMLButtonElement | null;
  const close = document.getElementById('ending-close') as HTMLButtonElement | null;
  reveal && touchTargetStyle(reveal);
  close && touchTargetStyle(close);
  reveal?.addEventListener('click', () => {
    matchEnding!.revealed = true;
    renderEndingScreen();
    playButtonClick();
  });
  close?.addEventListener('click', () => {
    matchEnding = null;
    panel.style.display = 'none';
    playButtonClick();
  });
}

// ---------------------------------------------------------------------------
// UI: Join form
// ---------------------------------------------------------------------------

function showJoinForm(): void {
  ui.innerHTML = `
    <div style="position:absolute; top:50%; left:50%; transform:translate(-50%, -50%); text-align:center; pointer-events:auto; z-index:20;">
      <h1 style="font-size:28px; margin-bottom:8px; letter-spacing:2px;">The Glass In Between</h1>
      <p style="color:#8a8aa8; margin-bottom:24px; max-width:320px;">The Institute awaits. Create your participant before you enter.</p>
      <button id="join-btn" style="margin-top:12px; padding:10px 24px; font-size:16px; font-family:'Courier New', monospace; background:#f5a623; color:#050508; border:none; border-radius:4px; cursor:pointer;">Create character</button>
    </div>
  `;

  const btn = document.getElementById('join-btn') as HTMLButtonElement;
  touchTargetStyle(btn);

  const attemptJoin = () => {
    playButtonClick();
    ensureAudio();
    ui.innerHTML = '';
    const maker = initCharacterMaker(ui, (character) => {
      persistence.save({ playerName: character.name });
      persistence.setCharacter(character);
      joinGame(character.name, character);
      startLoop();
      renderChatUI();
      // Defer exit button until after maker.close() has cleared UI.
      queueMicrotask(() => addExitButton(ui, exitGame));
    });
    maker.open();
  };

  btn.addEventListener('click', attemptJoin);
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

connect();

// Apply persisted audio settings (volume/mute) before any sound plays.
const audioSettings = persistence.getSettings();
setVolume(audioSettings.volume);
setMuted(audioSettings.muted);

// Mobile + content warning + mini-game styles boot
injectViewportMeta();
setupMobileTouch();
injectMiniGameStyles();

// Easter egg system (seeded from persistence, audio feedback via audioSystem).
eggs = new EasterEggSystem(persistence, audioSystem);

function exitGame(): void {
  socket?.disconnect();
  socket = null;
  state = null;
  myPlayerId = null;
  ui.innerHTML = '';
  removeExitButton();
  bootToJoin();
}

function bootToJoin(): void {
  showContentWarning(ui, () => {
    showJoinForm();
    addExitButton(ui, exitGame);
  });
}

bootToJoin();

function injectMiniGameStyles(): void {
  if (document.getElementById('tgib-minigame-styles')) return;
  const style = document.createElement('style');
  style.id = 'tgib-minigame-styles';
  style.textContent = miniGameStyles();
  document.head.appendChild(style);
}
