// Shared types between client and server for The Glass In Between
// These define the authoritative game state model.

export type PlayerId = string;
export type RoomId = string;
export type RoundNumber = 1 | 2 | 3 | 4 | 5 | 6;

export type ChatChannel = 'room' | 'circle' | 'whisper';

export type TaskType = 'shared' | 'private' | 'pair' | 'vote' | 'evidence' | 'group';

export type RoundTheme =
  | 'invitation'
  | 'scarcity'
  | 'rumor'
  | 'alliance'
  | 'reckoning'
  | 'door';

export type GamePhase =
  | 'lobby'
  | 'broadcast'
  | 'glass_hour'
  | 'task_one'
  | 'interval'
  | 'task_two'
  | 'ledger'
  | 'match_end';

export type Expression = 'calm' | 'afraid' | 'angry' | 'smiling';

export interface PixelCharacter {
  gridSize: 16 | 32;
  pixels: number[][]; // [row][col], each value is a palette index
  name: string;
  claim: string; // one-sentence self-presentation
}

export interface Player {
  id: PlayerId;
  name: string;
  character: PixelCharacter | null;
  expression: Expression;
  chamberIndex: number; // 0..11, position behind glass
  lifePoints: number; // starts at 3
  betrayalTokens: number; // starts at 3, secret
  eliminated: boolean;
  ghost: boolean; // eliminated but still participating as a whisper
  ghostCharges: number; // whispers a ghost may still send (set when eliminated)
  connected: boolean;
  lastSeen: number;
  isNPC?: boolean; // true when this player is an NPC participant
  persona?: NPCPersona['id']; // NPC persona type, if isNPC
}

export interface ChatMessage {
  id: string;
  senderId: PlayerId | null; // null = system/voice
  channel: ChatChannel;
  recipientIds: PlayerId[]; // for whisper: [target], circle: [2-3], room: []
  content: string;
  timestamp: number;
  visibleTo: PlayerId[]; // who can see this message
}

export interface VoiceLine {
  id: string;
  text: string;
  phase: GamePhase;
  round?: RoundNumber;
  priority: number; // higher = spoken first
}

export interface Task {
  id: string;
  type: TaskType;
  round: RoundNumber;
  title: string;
  description: string;
  status: 'pending' | 'active' | 'completed' | 'skipped';
  assignedTo: PlayerId[]; // players participating in this task
  data: Record<string, unknown>; // task-specific data
  completedAt: number | null;
  phase?: 'task_one' | 'task_two'; // sub-phase during which this task is active
  serverLogic?: string; // server-authoritative validation and processing description
}

export interface LedgerEntry {
  round: RoundNumber;
  description: string;
  edited: boolean; // true if context was removed/altered
  timestamp: number;
}

export interface GameState {
  roomId: RoomId;
  phase: GamePhase;
  round: RoundNumber;
  players: Map<PlayerId, Player>;
  tasks: Task[];
  ledger: LedgerEntry[];
  chatHistory: ChatMessage[];
  unlockedDocuments: Set<string> | null; // archive documents unlocked for this room
  startedAt: number | null;
  endedAt: number | null;
  winnerIds: PlayerId[]; // for endings
  endingType: 'none' | 'last_survivor' | 'empty_room' | 'good_person' | 'architect' | 'silence' | 'glass_between_two';
}

export interface Document {
  id: string;
  key: string; // stable unlock key
  title: string;
  body: string;
  unlockedBy: 'round' | 'phase' | 'ending' | 'task' | 'easter_egg';
  unlockValue: string | number; // round/phase/ending/task id that unlocks it
  isEasterEgg: boolean;
}

export interface ArchiveEntry {
  documentId: string;
  discoveredAt: number;
}

export interface NPCPersona {
  id: 'child' | 'number' | 'former_winner' | 'missing_one' | 'echo';
  name: string;
  description: string;
}

export interface NPC {
  id: PlayerId;
  name: string;
  persona: NPCPersona['id'];
  chamberIndex: number | null;
  active: boolean;
}

export interface ServerToClientEvents {
  'state:update': (state: GameState) => void;
  'chat:message': (message: ChatMessage) => void;
  'voice:line': (line: VoiceLine) => void;
  'task:start': (task: Task) => void;
  'task:result': (taskId: string, success: boolean, data: Record<string, unknown>) => void;
  'player:eliminated': (playerId: PlayerId) => void;
  'match:end': (endingType: string, winners: PlayerId[]) => void;
  'error': (code: string, message: string) => void;
  'archive:unlock': (documentId: string) => void;
  'npc:whisper': (message: ChatMessage) => void;
}

export interface ClientToServerEvents {
  'player:join': (name: string, character: PixelCharacter | null, callback: (ok: boolean, playerId: PlayerId | null) => void) => void;
  'chat:send': (channel: ChatChannel, recipientIds: PlayerId[], content: string) => void;
  'task:action': (taskId: string, action: string, data: Record<string, unknown>) => void;
  'voice:confession': (content: string) => void;
  'player:ready': () => void;
  'game:start': () => void;
  'phase:advance': () => void;
  'ghost:pool_message': (recipientId: PlayerId) => void;
  'archive:read': (documentId: string) => void;
}

export interface InterServerEvents {
  // reserved for future multi-server use
}

export interface SocketData {
  playerId: PlayerId | null;
  roomId: RoomId | null;
}
