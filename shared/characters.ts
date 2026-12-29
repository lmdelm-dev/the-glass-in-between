// Shared pixel sprite data for The Glass In Between.
//
// Every sprite is a 16 x 16 grid drawn in CHAR_PALETTE indices (see
// client/src/main.ts). Index 0 is empty. The palette is locked so every
// character still looks like it belongs behind the glass:
//   1 near-black navy  2 deep violet  3 cold teal  4 dim slate
//   5 bone white       6 amber       7 dark burgundy
//
// Sprites are authored here (not exported as PNGs) so both server and client
// can import them: the server ships each NPC's sprite with its player state,
// and the client renders players/NPCs behind the glass with drawPixelSprite.

// Locked character palette — index 0 is empty / transparent. Shared so the
// server, the client renderer and the character maker all agree on which
// colors exist (matches the CHAR_PALETTE in client/src/main.ts).
export const CHAR_PALETTE: (string | null)[] = [
  null,            // 0 empty / transparent
  '#050508',       // 1 near-black navy — outlines and hair
  '#1a1a2e',       // 2 deep violet shadow
  '#4a6fa5',       // 3 cold teal
  '#8a8aa8',       // 4 dim slate
  '#e8eaf2',       // 5 bone white — skin and highlights
  '#f5a623',       // 6 amber warm accent
  '#5a1a1a',       // 7 dark burgundy
];

import type { NPCPersona } from './types/game';

const EMPTY = '.';

function grid(rows: string[]): number[][] {
  return rows.map(row =>
    [...row].map(ch => {
      if (ch === EMPTY) return 0;
      const n = Number(ch);
      return Number.isFinite(n) && n >= 0 && n < 8 ? n : 0;
    }),
  );
}

export interface CharacterSprite {
  id: string;
  gridSize: 16;
  pixels: number[][];
  name: string;
  claim: string; // one-sentence self-presentation, shown in task_1 claims
}

function sprite(id: string, name: string, claim: string, rows: string[]): CharacterSprite {
  if (rows.some(row => row.length !== 16)) {
    throw new Error(`character sprite ${id}: every row must be exactly 16 cells`);
  }
  return { id, gridSize: 16, pixels: grid(rows), name, claim };
}

// ---------------------------------------------------------------------------
// Default player character ("you") — plain participant, navy hair, bone face
// ---------------------------------------------------------------------------

export const DEFAULT_PLAYER: CharacterSprite = sprite(
  'player_default',
  'You',
  'I am here.',
  [
    '................', // 0
    '................', // 1
    '..1111111111....', // 2  hair
    '.115555555511...', // 3  face
    '.115115511511...', // 4  eyes
    '.115115511511...', // 5
    '.115551155511...', // 6  mouth
    '.115555555511...', // 7
    '..1111111111....', // 8  jaw
    '...44444444.....', // 9  neck (dim slate)
    '..444444444444..', // 10 shoulders
    '.44444444444444.', // 11
    '................', // 12
    '................', // 13
    '................', // 14
    '................', // 15
  ],
);

// ---------------------------------------------------------------------------
// NPC persona sprites — one per entry in server/src/index.ts NPC_PERSONAS
// ---------------------------------------------------------------------------

export const NPC_SPRITES: Record<NPCPersona['id'], CharacterSprite> = {
  child: sprite(
    'child',
    'The Child',
    'Can we all go home together, please?',
    [
      '................', // 0
      '..1111111111....', // 1  big hair top
      '1111555555551111', // 2  hair sides + face (pigtail shape)
      '1111511551151111', // 3  wide eyes
      '1111511551151111', // 4
      '1111555115551111', // 5  small mouth
      '1111555555551111', // 6
      '..1111111111....', // 7  jaw
      '...44444444.....', // 8  neck
      '..444444444444..', // 9  shoulders
      '.64444444444446.', // 10 amber ribbon at the edges
      '................', // 11
      '................', // 12
      '................', // 13
      '................', // 14
      '................', // 15
    ],
  ),
  number: sprite(
    'number',
    'Number',
    'I can predict exactly how this ends.',
    [
      '................', // 0
      '................', // 1
      '..1111111111....', // 2  hair
      '.115555555511...', // 3  face
      '.115441144511...', // 4  glasses (dim slate)
      '.115441144511...', // 5
      '.115551155511...', // 6  mouth
      '.115555555511...', // 7
      '..333333333333..', // 8  cold teal shadow / collar
      '....44444444....', // 9  thin shoulders
      '....44444444....', // 10
      '................', // 11
      '................', // 12
      '................', // 13
      '................', // 14
      '................', // 15
    ],
  ),
  former_winner: sprite(
    'former_winner',
    'The Former Winner',
    'I walked out that door once. I came back.',
    [
      '................', // 0
      '................', // 1
      '..1111111111....', // 2  hair
      '.115555555511...', // 3  face
      '.115115511511...', // 4  eyes
      '.115115511511...', // 5
      '.115555566511...', // 6  slight amber smile
      '.115555555511...', // 7
      '..1111111111....', // 8  jaw
      '...44444444.....', // 9  neck
      '..664444444466..', // 10 amber collar
      '..664444444466..', // 11 amber collar bottom
      '................', // 12
      '................', // 13
      '................', // 14
      '................', // 15
    ],
  ),
  missing_one: sprite(
    'missing_one',
    'The Missing One',
    'My name was on the first winner\'s list.',
    [
      '................', // 0
      '................', // 1
      '..1111111111....', // 2  hair
      '.114444444411...', // 3  faded dim-slate face
      '.114114411411...', // 4  eyes
      '.114114411411...', // 5
      '.114441144411...', // 6  small mouth
      '.114444444411...', // 7
      '..1111111111....', // 8  jaw
      '...44444444.....', // 9  neck
      '..44111111444444', // 10 tattered shoulders
      '.44444411111144.', // 11
      '................', // 12
      '................', // 13
      '................', // 14
      '................', // 15
    ],
  ),
  echo: sprite(
    'echo',
    'Echo',
    'You have heard me before, somewhere.',
    [
      '................', // 0
      '................', // 1
      '..1111111111....', // 2  hair
      '.113333333311...', // 3  cold teal face
      '.113114411311...', // 4  eyes (dim slate)
      '.113114411311...', // 5
      '.113333333311...', // 6  mouth
      '..1111111111....', // 7  jaw
      '..444444444444..', // 8  slate echo shadow below
      '...44444444.....', // 9
      '....44444444....', // 10
      '....44444444....', // 11
      '................', // 12
      '................', // 13
      '................', // 14
      '................', // 15
    ],
  ),
};

export function spriteForPersona(
  persona: NPCPersona['id'] | undefined,
): CharacterSprite | undefined {
  return persona ? NPC_SPRITES[persona] : undefined;
}
