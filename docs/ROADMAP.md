# DEVELOPMENT ROADMAP — THE GLASS IN BETWEEN

**Project**: The Glass In Between  
**Version**: 1.0 | 28 December 2026  
**Source**: Game Design Document, Tasks/Rounds/Systems, Developer Lore Bible

---

## Phase 0 — Project Initiation (COMPLETE)
- [x] Create project directory `C:\Users\Pc\The Glass In Between\`
- [x] Extract text from 3 design PDFs via pdftotext
- [x] Read and analyze all 3 design documents
- [x] Create PROJECT_AUDIT.md
- [x] Create PLUGIN_CAPABILITIES.md
- [x] Create ROADMAP.md (this file)

---

## Phase 1 — Development Foundation (COMPLETE)
- [x] Initialize git repository
- [x] Create package.json (root, client, server)
- [x] Configure TypeScript (tsconfig.json for client and server)
- [x] Configure esbuild for client bundling
- [x] Set up Express + Socket.io server skeleton
- [x] Create HTML entry point with Canvas element
- [x] Create basic game loop (requestAnimationFrame)
- [x] Set up dev server with hot reload
- [x] Verify: server starts on port 3000, Socket.io polling + WebSocket upgrades respond, client bundle builds (106.7KB), TypeScript clean on both client and server

---

## Phase 2 — Core Engine & Networking (COMPLETE)
- [x] Shared types (game state, player, message, task, round) — Task now has phase and serverLogic fields
- [x] Server-authoritative room management (create, join, leave) — rooms Map, createRoom, getRoom
- [x] Socket.io connection handling with validation — player:join, chat:send, task:action, voice:confession, player:ready, disconnect, game:start, phase:advance
- [x] Game state machine (lobby → broadcast → glass_hour → task_one → interval → task_two → ledger → match_end) — PHASE_CYCLE, advanceGamePhase()
- [x] Client-server state sync (full state:update on every change)
- [x] Player connection/disconnection handling — disconnect sets connected=false, emits state:update
- [x] All 12 tasks defined with server-authoritative validation (handleTaskAction per task type)
- [x] Eliminated players blocked from task actions and chat
- [x] Verify: server starts on port 3000, Socket.io polling + WebSocket respond, TypeScript clean

---

## Phase 3 — Participant Chamber Vertical Slice
- [ ] Pixel art rendering system (Canvas 2D, pixel-perfect scaling)
- [ ] Chamber layout (glass panes, player positions)
- [ ] Character maker (16×16 grid, optional 32×32, palette, tools, preview)
- [ ] Player character sprites behind glass with expressions (calm, afraid, angry, smiling)
- [ ] Glass reflections and light system (central visual motif)
- [ ] Light/dark chamber states
- [ ] Verify: player can draw a character and see it behind glass in multiplayer

---

## Phase 4 — Rounds, Tasks & Betrayal System
- [ ] Round structure: Broadcast → Glass Hour → Task One → Interval → Task Two → Ledger
- [ ] 6 rounds with themes (Invitation, Scarcity, Rumor, Alliance, Reckoning, The Door)
- [ ] Task system (shared, private, pair, vote, evidence types)
- [ ] Initial tasks: The Introduction, The Gift, The Promise, The Last Question
- [ ] Betrayal tokens (3 per player, secret, finite)
- [ ] Life points (3 per player, elimination)
- [ ] Server validation of all task actions
- [ ] Verify: a full task can be played with 4 players, with betrayal detection

---

## Phase 5 — Communication System
- [ ] Three chat channels: Room (all), Circle (2-3), Whisper (1)
- [ ] Visual indicators: who is whispering with whom (light lines across glass)
- [ ] Message length limits
- [ ] Mute/block/Report (one tap)
- [ ] Voice line display (typewriter effect)
- [ ] The Voice (radio dialogue, broadcast lines, reactive lines)
- [ ] Verify: players can whisper to each other, others see the flicker but not content

---

## Phase 6 — Spectator / Ghost System
- [ ] Elimination → ghost state (player becomes a Whisper)
- [ ] Ghost communication: charges + random message pool
- [ ] Spectator chooses WHO receives message, not WHAT
- [ ] Messages may be true/false/partial/misleading/cryptic
- [ ] No unrestricted spectator chat
- [ ] Prevent duplicate charges, invalid recipients
- [ ] Verify: eliminated player can send exactly one charged message to one living player

---

## Phase 7 — Audio & Atmosphere
- [ ] Web Audio API implementation
- [ ] The Voice (deep, calm, articulate radio voice)
- [ ] Ambience (ventilation hum, chamber sounds)
- [ ] UI sounds (typewriter text, glass reflections)
- [ ] Music (opening lullaby, round themes, ending music)
- [ ] Spatial/audio distortion through glass effect
- [ ] Verify: voice lines play with correct timing and distortion

---

## Phase 8 — Archive System & Lore
- [ ] Archive UI (documents, recordings, photographs)
- [ ] Hidden information shuffling each match
- [ ] Easter eggs: impossible timestamp, empty participant number, lullaby, reversed reflection, THE WALL IS NOT THE BOUNDARY, director's chair
- [ ] Developer-only canon consistency
- [ ] Verify: archive files unlock across runs, Easter eggs trigger correctly

---

## Phase 9 — Endings & Reveal Screen
- [ ] Ending I: The Last Survivor (fake win, inherit Institute)
- [ ] Ending II: The Empty Room (escape alone, hollow freedom)
- [ ] Ending III: The Good Person (help others, message found and deleted)
- [ ] Ending IV: The Architect (take control, become new voice)
- [ ] Ending V: The Silence (withdraw, facility decays)
- [ ] Secret Ending VI: The Glass Between Two (dual authorization, escape together)
- [ ] Reveal screen (who trusted, who used, who abandoned, evidence display)
- [ ] Persistence (profile, ending collection, archive unlocks)
- [ ] Verify: all 6 endings reachable, secret ending is hard but possible

---

## Phase 10 — Single Player & NPCs
- [ ] NPC participants with claims, beliefs, memories
- [ ] Mixed rooms (NPCs fill empty seats)
- [ ] Whisper NPCs (Child, Number, Former Winner, Missing One, Echo)
- [ ] NPC behavior: truth rates that change over time
- [ ] Verify: single-player match plays through all 6 rounds with NPCs

---

## Phase 11 — Polish, Optimize & Ship
- [ ] Mobile optimization (portrait/landscape, touch targets)
- [ ] Performance optimization (canvas rendering, audio, network)
- [ ] E2E testing (chrome-devtools-mcp)
- [ ] Security audit (spectator messages, elimination, state validation)
- [ ] Content warnings, easy room exit
- [ ] Final build and deployment
- [ ] Verify: full 45-60 minute match plays smoothly on phone and PC

---

## Current Status: Phase 0 complete, ready to begin Phase 1
