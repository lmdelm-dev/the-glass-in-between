// client/src/persistence.ts
//
// Client-side persistence for The Glass In Between.
//
// The server is authoritative for all game state (rooms, players, tasks,
// endings, archive unlocks). This module only persists client-side profile
// data across reloads: the player's name, their drawn character sprite, the
// endings and archive documents they have seen, triggered Easter eggs, and
// audio settings.
//
// Everything lives under one namespaced localStorage key,
// 'tgib_profile_v1', as a single JSON document. If localStorage is
// unavailable (private/incognito mode with storage blocked, or a browser
// without it), every operation silently falls back to an in-memory store so
// the rest of the client keeps working — nothing persists across reloads in
// that case, but nothing crashes either.
//
// Exports:
//   class Persistence  — load() / save() plus typed accessors
//   persistence        — default shared instance
//   type Profile       — the persisted profile shape
//
// Integration notes:
//   - The shared instance loads itself on construction; call
//     persistence.load() again at boot if you want to re-read storage.
//   - persistence.save({ playerName }) when the player sets their name.
//   - persistence.recordEnding(endingType) when the server emits 'match:end'.
//   - persistence.recordArchiveDoc(docId) when the server emits 'archive:unlock'.
//   - persistence.recordEasterEgg(id) when an Easter egg is triggered.
//   - persistence.getSettings() / persistence.setSettings({ volume, muted })
//     for audio volume/mute (audio.ts already persists these under its own
//     keys; this gives the profile a single place to read them from).
//   - Import the shared instance from any module; construct Persistence
//     directly only when a different storage key is needed (e.g. tests).

import type { PixelCharacter } from 'shared/types/game';

const STORAGE_KEY = 'tgib_profile_v1';
const DEFAULT_VOLUME = 0.5;

export type Profile = {
  playerName?: string;
  character?: PixelCharacter | null;
  endingsSeen: string[];
  archiveSeen: string[];
  settings: { volume: number; muted: boolean };
  easterEggsSeen: string[];
};

const DEFAULT_PROFILE: Profile = {
  endingsSeen: [],
  archiveSeen: [],
  settings: { volume: DEFAULT_VOLUME, muted: false },
  easterEggsSeen: [],
};

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string');
}

function isSettings(value: unknown): value is { volume: number; muted: boolean } {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { volume: unknown }).volume === 'number' &&
    typeof (value as { muted: unknown }).muted === 'boolean'
  );
}

function isPixelCharacter(value: unknown): value is PixelCharacter {
  const c = value as PixelCharacter | undefined;
  return (
    typeof c === 'object' &&
    c !== null &&
    c.gridSize !== undefined &&
    Array.isArray(c.pixels) &&
    typeof c.name === 'string' &&
    typeof c.claim === 'string'
  );
}

function cloneProfile(profile: Profile): Profile {
  return {
    playerName: profile.playerName,
    character: profile.character
      ? {
          ...profile.character,
          pixels: profile.character.pixels.map(row => [...row]),
        }
      : null,
    endingsSeen: [...profile.endingsSeen],
    archiveSeen: [...profile.archiveSeen],
    settings: { ...profile.settings },
    easterEggsSeen: [...profile.easterEggsSeen],
  };
}

export class Persistence {
  private readonly key: string;
  private readonly mem: Record<string, string> = {};
  private profile: Profile;

  constructor(key: string = STORAGE_KEY) {
    this.key = key;
    this.profile = this.load();
  }

  // ------------------------------------------------------------------
  // Public API
  // ------------------------------------------------------------------

  load(): Profile {
    let parsed: Partial<Profile> | null = null;
    const raw = this.readRaw();
    if (raw !== null && raw !== '') {
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = null;
      }
    }

    const rawSettings = parsed && parsed.settings ? parsed.settings : undefined;
    const settings = isSettings(rawSettings)
      ? { volume: this.clampVolume(rawSettings.volume), muted: rawSettings.muted }
      : { ...DEFAULT_PROFILE.settings };

    this.profile = {
      playerName: typeof parsed?.playerName === 'string' ? parsed.playerName : undefined,
      character: isPixelCharacter(parsed?.character) ? parsed.character : null,
      endingsSeen: isStringArray(parsed?.endingsSeen)
        ? [...parsed.endingsSeen]
        : [...DEFAULT_PROFILE.endingsSeen],
      archiveSeen: isStringArray(parsed?.archiveSeen)
        ? [...parsed.archiveSeen]
        : [...DEFAULT_PROFILE.archiveSeen],
      settings,
      easterEggsSeen: isStringArray(parsed?.easterEggsSeen)
        ? [...parsed.easterEggsSeen]
        : [...DEFAULT_PROFILE.easterEggsSeen],
    };
    return cloneProfile(this.profile);
  }

  save(partial: Partial<Profile>): void {
    if (partial.playerName !== undefined) this.profile.playerName = partial.playerName;
    if (partial.character !== undefined) this.profile.character = partial.character;
    if (partial.endingsSeen !== undefined) this.profile.endingsSeen = [...partial.endingsSeen];
    if (partial.archiveSeen !== undefined) this.profile.archiveSeen = [...partial.archiveSeen];
    if (partial.settings !== undefined) {
      this.profile.settings = {
        volume: this.clampVolume(partial.settings.volume),
        muted: partial.settings.muted,
      };
    }
    if (partial.easterEggsSeen !== undefined) {
      this.profile.easterEggsSeen = [...partial.easterEggsSeen];
    }
    this.persist();
  }

  getCharacter(): PixelCharacter | null {
    return this.profile.character ?? null;
  }

  setCharacter(character: PixelCharacter | null): void {
    this.profile.character = character;
    this.persist();
  }

  recordEnding(endingType: string): void {
    if (endingType && !this.profile.endingsSeen.includes(endingType)) {
      this.profile.endingsSeen = [...this.profile.endingsSeen, endingType];
      this.persist();
    }
  }

  getEndingsSeen(): string[] {
    return [...this.profile.endingsSeen];
  }

  recordArchiveDoc(docId: string): void {
    if (docId && !this.profile.archiveSeen.includes(docId)) {
      this.profile.archiveSeen = [...this.profile.archiveSeen, docId];
      this.persist();
    }
  }

  getArchiveSeen(): string[] {
    return [...this.profile.archiveSeen];
  }

  recordEasterEgg(id: string): void {
    if (id && !this.profile.easterEggsSeen.includes(id)) {
      this.profile.easterEggsSeen = [...this.profile.easterEggsSeen, id];
      this.persist();
    }
  }

  getSettings(): { volume: number; muted: boolean } {
    return { ...this.profile.settings };
  }

  setSettings(settings: { volume: number; muted: boolean }): void {
    this.profile.settings = {
      volume: this.clampVolume(settings.volume),
      muted: settings.muted,
    };
    this.persist();
  }

  clear(): void {
    this.profile = {
      playerName: undefined,
      character: null,
      endingsSeen: [],
      archiveSeen: [],
      settings: { ...DEFAULT_PROFILE.settings },
      easterEggsSeen: [],
    };
    this.removeRaw();
  }

  // ------------------------------------------------------------------
  // Storage
  // ------------------------------------------------------------------

  private persist(): void {
    this.writeRaw(JSON.stringify(this.profile));
  }

  private clampVolume(value: number): number {
    return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : DEFAULT_VOLUME;
  }

  private readRaw(): string | null {
    try {
      return localStorage.getItem(this.key);
    } catch {
      // localStorage unavailable (e.g. private mode): fall back to memory.
      return this.mem[this.key] ?? null;
    }
  }

  private writeRaw(value: string): void {
    try {
      localStorage.setItem(this.key, value);
    } catch {
      this.mem[this.key] = value;
    }
  }

  private removeRaw(): void {
    try {
      localStorage.removeItem(this.key);
    } catch {
      delete this.mem[this.key];
    }
  }
}

// ------------------------------------------------------------------
// Shared instance
// ------------------------------------------------------------------

export const persistence = new Persistence();
