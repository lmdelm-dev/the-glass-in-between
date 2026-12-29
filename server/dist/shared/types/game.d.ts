export type PlayerId = string;
export type RoomId = string;
export type RoundNumber = 1 | 2 | 3 | 4 | 5 | 6;
export type ChatChannel = 'room' | 'circle' | 'whisper';
export type TaskType = 'shared' | 'private' | 'pair' | 'vote' | 'evidence' | 'group';
export type RoundTheme = 'invitation' | 'scarcity' | 'rumor' | 'alliance' | 'reckoning' | 'door';
export type GamePhase = 'lobby' | 'broadcast' | 'glass_hour' | 'task_one' | 'interval' | 'task_two' | 'ledger' | 'match_end';
export type Expression = 'calm' | 'afraid' | 'angry' | 'smiling';
export interface PixelCharacter {
    gridSize: 16 | 32;
    pixels: number[][];
    name: string;
    claim: string;
}
export interface Player {
    id: PlayerId;
    name: string;
    character: PixelCharacter | null;
    expression: Expression;
    chamberIndex: number;
    lifePoints: number;
    betrayalTokens: number;
    eliminated: boolean;
    ghost: boolean;
    ghostCharges: number;
    connected: boolean;
    lastSeen: number;
    isNPC?: boolean;
    persona?: NPCPersona['id'];
}
export interface ChatMessage {
    id: string;
    senderId: PlayerId | null;
    channel: ChatChannel;
    recipientIds: PlayerId[];
    content: string;
    timestamp: number;
    visibleTo: PlayerId[];
}
export interface VoiceLine {
    id: string;
    text: string;
    phase: GamePhase;
    round?: RoundNumber;
    priority: number;
}
export interface Task {
    id: string;
    type: TaskType;
    round: RoundNumber;
    title: string;
    description: string;
    status: 'pending' | 'active' | 'completed' | 'skipped';
    assignedTo: PlayerId[];
    data: Record<string, unknown>;
    completedAt: number | null;
    phase?: 'task_one' | 'task_two';
    serverLogic?: string;
}
export interface LedgerEntry {
    round: RoundNumber;
    description: string;
    edited: boolean;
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
    unlockedDocuments: Set<string> | null;
    startedAt: number | null;
    endedAt: number | null;
    winnerIds: PlayerId[];
    endingType: 'none' | 'last_survivor' | 'empty_room' | 'good_person' | 'architect' | 'silence' | 'glass_between_two';
}
export interface Document {
    id: string;
    key: string;
    title: string;
    body: string;
    unlockedBy: 'round' | 'phase' | 'ending' | 'task' | 'easter_egg';
    unlockValue: string | number;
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
}
export interface SocketData {
    playerId: PlayerId | null;
    roomId: RoomId | null;
}
