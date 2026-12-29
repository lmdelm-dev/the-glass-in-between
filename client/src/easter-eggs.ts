// client/src/easter-eggs.ts
//
// Client-side Easter egg system for The Glass In Between.
//
// Implements the six developer-only mysteries from Lore_Bible.txt Section 11.
// They reward observation and repeat playthroughs, never a checklist:
//   A  The impossible timestamp   — archive document stamped ahead of the clock
//   B  The empty participant number — directory number that resolves to 'status: acknowledged'
//   C  The lullaby — opening melody heard faintly during glass_hour or when alone
//   D  The reversed reflection — reflection lags the player in one chamber
//   E  'THE WALL IS NOT THE BOUNDARY' — terminal phrase that disappears when opened directly
//   F  The director's chair — chair behind the radio differs across endings
//
// Each egg triggers at most once per session. Triggered ids are recorded in
// Persistence (easterEggsSeen) so they survive reloads and are never awarded
// twice. Audio feedback is routed through the injected AudioSystem.
//
// Exports:
//   class EasterEggSystem — constructor, check, trigger, getSeen, isSeen
//   export const EASTER_EGGS — catalog keyed by egg id: { id, title, hint }
//   EasterEggCheckContext — the ctx argument shape for check()
//   EGG_* constants — the six egg ids
//
// Integration notes (main.ts is intentionally not edited):
//
//   import { EasterEggSystem, EASTER_EGGS } from './easter-eggs';
//   const eggs = new EasterEggSystem(persistence, audioSystem);
//
//   Whenever the player performs a relevant interaction, call
//   eggs.check(state, myPlayer, ctx) and, when it returns an id, call
//   eggs.trigger(id) and surface EASTER_EGGS[id] (title/hint) however the UI
//   wants (toast, archive entry, silent log, ...):
//
//     const eggId = eggs.check(state, me, {
//       action: 'open_archive', docId, docTimestamp: doc.timestamp,
//       facilityNow: Date.now(),
//     });
//     if (eggId) { eggs.trigger(eggId); showEasterEggToast(EASTER_EGGS[eggId]); }
//
//   Per-egg detection (ctx.action selects which egg is evaluated):
//
//     A impossible timestamp   action: 'open_archive'  + docTimestamp several
//                              minutes ahead of the facility clock.
//     B empty participant      action: 'search_directory' + participantNumber
//                              equal to the skipped number, profile result
//                              { status: 'acknowledged', no name/image/history }.
//     C lullaby                action: 'enter_phase' + phase 'glass_hour',
//                              or alone (no other connected participants)
//                              outside the lobby.
//     D reversed reflection    action: 'stand_still' + chamberIndex == 3
//                              (observation window) + stood still >= 3000 ms.
//     E wall phrase            action: 'terminal_display' + message ===
//                              'THE WALL IS NOT THE BOUNDARY' + not opened
//                              directly by the player.
//     F director's chair       action: 'view_ending' + any endingType — the
//                              chair's appearance is rendered per ending by the
//                              ending screen; this egg records that the player
//                              observed an ending.

import type { GamePhase, GameState, Player } from 'shared/types/game';
import { AudioSystem } from './audio';
import { Persistence } from './persistence';

// ---------------------------------------------------------------------------
// Egg ids
// ---------------------------------------------------------------------------

export const EGG_IMPOSSIBLE_TIMESTAMP = 'egg_impossible_timestamp';
export const EGG_EMPTY_PARTICIPANT = 'egg_empty_participant';
export const EGG_LULLABY = 'egg_lullaby';
export const EGG_REVERSED_REFLECTION = 'egg_reversed_reflection';
export const EGG_WALL_NOT_BOUNDARY = 'egg_wall_not_boundary';
export const EGG_DIRECTORS_CHAIR = 'egg_directors_chair';

export type EasterEggId =
  | typeof EGG_IMPOSSIBLE_TIMESTAMP
  | typeof EGG_EMPTY_PARTICIPANT
  | typeof EGG_LULLABY
  | typeof EGG_REVERSED_REFLECTION
  | typeof EGG_WALL_NOT_BOUNDARY
  | typeof EGG_DIRECTORS_CHAIR;

// ---------------------------------------------------------------------------
// Catalog — the six Easter eggs
// ---------------------------------------------------------------------------

export const EASTER_EGGS: Record<string, { id: string; title: string; hint: string }> = {
  [EGG_IMPOSSIBLE_TIMESTAMP]: {
    id: EGG_IMPOSSIBLE_TIMESTAMP,
    title: 'The Impossible Timestamp',
    hint: 'An archive document bears a time that has not happened yet.',
  },
  [EGG_EMPTY_PARTICIPANT]: {
    id: EGG_EMPTY_PARTICIPANT,
    title: 'The Empty Participant Number',
    hint: 'One number is missing from the room directory.',
  },
  [EGG_LULLABY]: {
    id: EGG_LULLABY,
    title: 'The Lullaby',
    hint: 'The opening melody, heard faintly when it should not be playing.',
  },
  [EGG_REVERSED_REFLECTION]: {
    id: EGG_REVERSED_REFLECTION,
    title: 'The Reversed Reflection',
    hint: 'Stand still in the observation window. Watch your reflection.',
  },
  [EGG_WALL_NOT_BOUNDARY]: {
    id: EGG_WALL_NOT_BOUNDARY,
    title: 'The Wall Is Not The Boundary',
    hint: 'A terminal shows a phrase — but never when you open it yourself.',
  },
  [EGG_DIRECTORS_CHAIR]: {
    id: EGG_DIRECTORS_CHAIR,
    title: "The Director's Chair",
    hint: 'The chair behind the radio looks different in each ending.',
  },
};

// ---------------------------------------------------------------------------
// Detection constants (Lore_Bible.txt Section 11)
// ---------------------------------------------------------------------------

// The room directory skips this participant number (egg B).
const EMPTY_PARTICIPANT_NUMBER = 7;
// Observation window where the reflection lags the player (egg D).
const OBSERVATION_CHAMBER = 3;
// Stillness required before the reflection lags (egg D).
const STILL_THRESHOLD_MS = 3000;
// How far ahead of the facility clock an archive timestamp must be (egg A).
const FUTURE_THRESHOLD_MS = 5 * 60 * 1000;
// The terminal phrase (egg E).
const WALL_PHRASE = 'THE WALL IS NOT THE BOUNDARY';

// ---------------------------------------------------------------------------
// Context passed to check()
// ---------------------------------------------------------------------------

export interface EasterEggCheckContext {
  action:
    | 'open_archive'
    | 'search_directory'
    | 'enter_phase'
    | 'stand_still'
    | 'terminal_display'
    | 'view_ending';
  now?: number; // epoch ms; defaults to Date.now()
  facilityNow?: number; // facility internal clock; defaults to now
  docId?: string;
  docTimestamp?: number; // archive document timestamp, epoch ms (egg A)
  phase?: GamePhase; // phase being entered (egg C)
  participantNumber?: number; // directory number being searched (egg B)
  profileResult?: {
    status?: string;
    name?: string;
    image?: unknown;
    history?: unknown;
  }; // directory lookup result (egg B)
  chamberIndex?: number; // chamber the player is in (egg D)
  stillDurationMs?: number; // continuous stillness in ms (egg D)
  message?: string; // terminal message being displayed (egg E)
  openedDirectly?: boolean; // true if the player opened the terminal to look (egg E)
  endingType?: string; // ending being viewed (egg F)
  alone?: boolean; // override: no other participants present (egg C)
}

// ---------------------------------------------------------------------------
// EasterEggSystem
// ---------------------------------------------------------------------------

export class EasterEggSystem {
  private readonly persistence: Persistence;
  private readonly audio: AudioSystem;
  // Egg ids already recorded this session, seeded from Persistence.
  private readonly seen: Set<EasterEggId>;

  constructor(persistence: Persistence, audio: AudioSystem) {
    this.persistence = persistence;
    this.audio = audio;
    this.seen = new Set(
      persistence.load().easterEggsSeen.filter((id): id is EasterEggId =>
        Object.values(EASTER_EGGS).some(egg => egg.id === id),
      ),
    );
  }

  // ------------------------------------------------------------------
  // Query
  // ------------------------------------------------------------------

  getSeen(): string[] {
    return [...this.seen];
  }

  isSeen(eggId: string): boolean {
    return this.seen.has(eggId as EasterEggId);
  }

  // Detects whether any unseen Easter egg should fire given the current
  // room state, the local player, and an interaction context. Returns the
  // egg id, or null. Each egg is evaluated at most once because seen eggs
  // are short-circuited before their conditions are tested.
  check(roomState: GameState, player: Player, ctx: EasterEggCheckContext): string | null {
    if (!roomState || !player) return null;
    const now = ctx.now ?? Date.now();

    const unseen = (eggId: EasterEggId): boolean => !this.isSeen(eggId);

    // ---- A: The impossible timestamp ----
    if (
      ctx.action === 'open_archive' &&
      ctx.docTimestamp != null &&
      unseen(EGG_IMPOSSIBLE_TIMESTAMP)
    ) {
      const facilityNow = ctx.facilityNow ?? now;
      if (ctx.docTimestamp > facilityNow + FUTURE_THRESHOLD_MS) {
        return EGG_IMPOSSIBLE_TIMESTAMP;
      }
    }

    // ---- B: The empty participant number ----
    if (
      ctx.action === 'search_directory' &&
      ctx.participantNumber === EMPTY_PARTICIPANT_NUMBER &&
      ctx.profileResult?.status === 'acknowledged' &&
      !ctx.profileResult.name &&
      unseen(EGG_EMPTY_PARTICIPANT)
    ) {
      return EGG_EMPTY_PARTICIPANT;
    }

    // ---- C: The lullaby ----
    if (unseen(EGG_LULLABY)) {
      const phase = ctx.phase ?? roomState.phase;
      const alone =
        ctx.alone ??
        (this.participantCount(roomState, player.id) === 0);
      if (
        (ctx.action === 'enter_phase' && phase === 'glass_hour') ||
        (alone && phase !== 'lobby')
      ) {
        return EGG_LULLABY;
      }
    }

    // ---- D: The reversed reflection ----
    if (
      ctx.action === 'stand_still' &&
      ctx.chamberIndex === OBSERVATION_CHAMBER &&
      (ctx.stillDurationMs ?? 0) >= STILL_THRESHOLD_MS &&
      unseen(EGG_REVERSED_REFLECTION)
    ) {
      return EGG_REVERSED_REFLECTION;
    }

    // ---- E: THE WALL IS NOT THE BOUNDARY ----
    if (
      ctx.action === 'terminal_display' &&
      ctx.message === WALL_PHRASE &&
      !ctx.openedDirectly &&
      unseen(EGG_WALL_NOT_BOUNDARY)
    ) {
      return EGG_WALL_NOT_BOUNDARY;
    }

    // ---- F: The director's chair ----
    if (
      ctx.action === 'view_ending' &&
      ctx.endingType &&
      unseen(EGG_DIRECTORS_CHAIR)
    ) {
      return EGG_DIRECTORS_CHAIR;
    }

    return null;
  }

  // ------------------------------------------------------------------
  // Trigger — records the egg and plays subtle audio feedback
  // ------------------------------------------------------------------

  trigger(eggId: string): { id: string; title: string; hint: string } | undefined {
    const egg = EASTER_EGGS[eggId as EasterEggId];
    if (!egg || this.isSeen(eggId)) return undefined;

    this.persistence.recordEasterEgg(eggId);
    this.seen.add(eggId as EasterEggId);

    // Subtle acknowledgement; the lullaby egg plays the melody itself so it
    // can be heard faintly under the conditions that revealed it.
    if (eggId === EGG_LULLABY) {
      this.audio.playLullaby();
    } else {
      this.audio.playSFX('notification');
    }

    return egg;
  }

  // ------------------------------------------------------------------
  // Helpers
  // ------------------------------------------------------------------

  private participantCount(roomState: GameState, myId: string): number {
    const players: Player[] =
      roomState.players instanceof Map ? [...roomState.players.values()] : [];
    return players.filter(
      p => p.id !== myId && p.connected && !p.eliminated,
    ).length;
  }
}
