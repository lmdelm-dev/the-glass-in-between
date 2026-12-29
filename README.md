# The Glass In Between

A browser-based multiplayer psychological horror game about manipulation, manufactured scarcity, and the distance between seeing a person and recognizing them.

**Genre**: Psychological horror / social deception / narrative mystery  
**Players**: 4–12 multiplayer, single-player with NPCs, mixed rooms  
**Platform**: Browser (phone, tablet, PC), no download, no account to start  
**Version**: 1.0 | 28 December 2026

## Core Premise

One person is announced as the winner who can earn freedom. The truth: even the winner cannot truly win. The secret possibility: two players can escape together by refusing the premise that someone else must lose.

## Design Sources

- `docs/PROJECT_AUDIT.md` — project audit, tech stack, architecture
- `docs/PLUGIN_CAPABILITIES.md` — tool, agent, and MCP capability map
- `docs/ROADMAP.md` — 11-phase development roadmap
- `GDD.txt` — Game Design Document (extracted from PDF)
- `Tasks_Rounds_Systems.txt` — Tasks, Rounds and Systems (extracted from PDF)
- `Lore_Bible.txt` — Developer Lore Bible (extracted from PDF)

## Tech Stack

- **Frontend**: TypeScript, HTML5 Canvas 2D, Web Audio API, Socket.io-client
- **Backend**: Node.js, Express, Socket.io (server-authoritative)
- **Build**: esbuild + TypeScript

## Project Structure

```
client/          # Browser game (TypeScript + Canvas)
  src/
    main.ts      # Entry point: Canvas, Socket.io, game loop
  index.html     # Entry HTML
  package.json
  tsconfig.json
server/          # Node.js + Express + Socket.io
  src/
    index.ts     # Server entry: rooms, game state, validation
  package.json
  tsconfig.json
shared/          # Shared types (client + server)
  types/
    game.ts      # Authoritative data model
docs/            # PROJECT_AUDIT.md, PLUGIN_CAPABILITIES.md, ROADMAP.md
assets/          # Pixel art, audio, fonts
```

## Development

```bash
# Install dependencies
cd client && npm install
cd ../server && npm install

# Run server (dev)
cd server && npm run dev   # http://localhost:3000

# Run client (dev, serves on http://localhost:8080)
cd client && npm run dev

# Type-check
cd client && npm run tsc
cd ../server && npx tsc --noEmit
```

## Roadmap

See `docs/ROADMAP.md` for the 11-phase plan from project initiation to final polish.

## Non-Negotiables

- No fixed cast, no moral alignment meter, no single correct interpretation
- Server-authoritative: all gameplay decisions validated on the server
- Security: spectator messages, elimination, and state changes must be validated
- No primitive placeholders: real pixel art, real audio design
- Secret Ending VI (The Glass Between Two) must be possible but hard
