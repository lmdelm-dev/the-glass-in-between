# PROJECT AUDIT — THE GLASS IN BETWEEN

**Project**: The Glass In Between — browser-based multiplayer psychological horror / social deception game  
**Version**: 1.0 | 28 December 2026  
**Status**: Phase 0 — Project Initiation  
**Source docs**: Game Design Document, Tasks/Rounds/Systems, Developer Lore Bible (all extracted from PDFs in `C:\Users\Pc\Videos\avis\`)

---

## 1. Project Identity

**Genre**: Psychological horror, social narrative, mystery, survival drama  
**Players**: 4–12 multiplayer, single-player with NPCs, mixed rooms  
**Platform**: Browser (phone, tablet, PC), no download, no account to start  
**Engine**: Not yet selected — audit below  
**Core premise**: One announced winner, yet even the winner cannot truly win. Secret possibility: two players escape together.

**Non-negotiable lore constraints** (from Lore Bible):
- No fixed cast, no moral alignment meter, no single correct interpretation
- The voice is a position, not necessarily one person; never supernatural
- Secret Ending VI (The Glass Between Two) must be possible but hard
- Seven-state data model: Event, Witness, Record, Claim, Belief, Relationship, Interpretation
- Never explain every secret; deliberate negative space

---

## 2. Environment & Tooling Audit

### 2.1 Runtime & Build Tools Available

| Tool | Status | Notes |
|------|--------|-------|
| `pdftotext` (`/mingw64/bin/pdftotext`) | Available | Used to extract all 3 design PDFs |
| Node.js / npm | To verify | Needed for dev server + build |
| TypeScript (`tsc`) | To verify | Preferred for type-safe game code |
| esbuild | To verify | Fast bundler for client + server |
| Git | Available | Working dir is not yet a git repo |
| Python 3 | Available | Fallback for scripts |

### 2.2 Claude Code Capabilities Available

| Capability | Relevance to This Project |
|------------|---------------------------|
| `ecc:architect` | System design, tech stack decisions, architecture review |
| `ecc:code-reviewer` | Code quality review (mandatory for all code changes) |
| `ecc:typescript-reviewer` | TS/JS review if using TypeScript |
| `ecc:code-explorer` | Codebase tracing once implementation begins |
| `ecc:performance-optimizer` | Canvas rendering, audio, network optimization |
| `ecc:security-reviewer` | Remote-event validation, spectator message security |
| `ecc:build-error-resolver` / `ecc:build-fix` | Build/type error fixes |
| `ecc:test-coverage` / `ecc:tdd-guide` | Test-driven development enforcement |
| `ecc:workflow-authoring` | Multi-phase orchestration for large tasks |
| `chrome-devtools-mcp` | Browser debugging, performance profiling, screenshot testing |
| Roblox Studio MCP | NOT relevant — this is a browser game, not Roblox |

### 2.3 Skills Available (via Skill tool)

None directly for HTML5 canvas game dev. Relevant generic skills:
- `ecc:feature-dev` — guided feature development
- `ecc:prp-implement` / `ecc:prp-plan` — implementation plans
- `ecc:tdd-workflow` — test-first methodology

---

## 3. Engine / Tech Stack Options

### Option A: Vanilla TypeScript + HTML5 Canvas + Node.js/Socket.io (RECOMMENDED)

**Why**: Matches the GDD exactly — "a web app built with JavaScript or TypeScript, with a real-time connection for rooms and chat." Zero download, works on any browser/device, full control over pixel art rendering and audio.

**Stack**:
- Frontend: TypeScript, HTML5 Canvas 2D API, Web Audio API, Socket.io-client
- Backend: Node.js, Express, Socket.io (server-authoritative game state)
- Build: esbuild (client bundle) + tsc (server)
- Package: npm, single monorepo or two packages

**Pros**: Instant browser play, no engine licensing, full pixel-art control, mobile-friendly, easy to share via link  
**Cons**: Must build networking, state sync, and audio from scratch

### Option B: Phaser 3 (HTML5 game framework)

**Pros**: Built-in sprite/tilemap support, audio, input, state management  
**Cons**: Heavier dependency, may conflict with "do not introduce unnecessary dependencies" constraint

### Option C: Godot 4 (HTML5 export)

**Pros**: Full game engine, visual editor  
**Cons**: Heavier export, not "instant browser play" feel, over-engineered for a visual-novel-style social deception game

**Decision**: Option A — vanilla TypeScript + Canvas + Node.js/Socket.io. Matches the GDD's stated technical path, minimal dependencies, maximum control.

---

## 4. Architecture Overview (planned)

```
client/                 # Browser game (TypeScript + Canvas)
  src/
    game/               # Core game systems: state, rounds, tasks, UI
    ui/                 # Pixel UI: character maker, chat, reveal screen
    audio/              # Web Audio: voice, ambience, SFX
    assets/             # Pixel art sprites, fonts
  index.html            # Entry point
server/                 # Node.js + Express + Socket.io
  src/
    game/               # Round logic, task logic, betrayal system
    rooms/              # Room management, matchmaking
    network/            # Socket.io handlers, validation
shared/                 # Shared types between client and server
assets/                 # Pixel art, audio, fonts
docs/                   # PROJECT_AUDIT.md, PLUGIN_CAPABILITIES.md, ROADMAP.md
```

---

## 5. Key Systems to Build (from design docs)

| System | Source | Priority |
|--------|--------|----------|
| Character maker (16×16/32×32 pixel canvas) | GDD §17 | High |
| 6-round match flow (Broadcast → Glass Hour → Tasks → Interval → Ledger) | Tasks/Rounds §1-2 | High |
| 12 tasks with betrayal points | Tasks/Rounds §4 | High |
| Chat: Room / Circle / Whisper channels | Tasks/Rounds §7 | High |
| Spectator/ghost communication (charges + random pool) | Master prompt | High |
| Betrayal tokens (3 per player) | Tasks/Rounds §5 | High |
| Life points (3 per player, elimination → ghost) | Tasks/Rounds §12 | High |
| Whispers (Child, Number, Former Winner, Missing One, Echo) | Tasks/Rounds §11 | Medium |
| Archive system (documents, recordings, Easter eggs) | Lore Bible §06, §11 | Medium |
| 6 endings + Secret Ending VI | GDD §8, Lore Bible §10 | High |
| Reveal screen (post-match evidence display) | GDD §10 | High |
| The Voice (radio dialogue system) | GDD §4, Lore Bible §03, §09 | High |
| Persistence (profile, archive unlocks, ending collection) | GDD §9 | Medium |

---

## 6. Security Constraints (from master prompt)

- Keep authoritative gameplay decisions on the server; validate all client-originated actions
- Prevent: unauthorized spectator messages, duplicate communication charges, invalid recipient selection, state manipulation, remote-event abuse, unauthorized elimination, information leakage, race conditions
- Do not allow eliminated players to communicate freely
- Do not accidentally reveal identities/locations of living players
- Do not change spectator mechanic into unrestricted spectator chat
- In curl: send untrusted values with `--form-string`, not `-F`

---

## 7. Next Steps

1. Verify Node.js/npm/TypeScript availability
2. Initialize project (package.json, tsconfig, esbuild config)
3. Create PLUGIN_CAPABILITIES.md
4. Create ROADMAP.md (Phase 0 → Phase 11)
5. Begin Phase 1 — Development Foundation (project scaffolding, dev server, canvas bootstrap)
