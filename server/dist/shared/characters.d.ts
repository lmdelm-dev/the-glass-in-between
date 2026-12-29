export declare const CHAR_PALETTE: (string | null)[];
import type { NPCPersona } from './types/game';
export interface CharacterSprite {
    id: string;
    gridSize: 16;
    pixels: number[][];
    name: string;
    claim: string;
}
export declare const DEFAULT_PLAYER: CharacterSprite;
export declare const NPC_SPRITES: Record<NPCPersona['id'], CharacterSprite>;
export declare function spriteForPersona(persona: NPCPersona['id'] | undefined): CharacterSprite | undefined;
