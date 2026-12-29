# PLUGIN & CAPABILITY MAP — THE GLASS IN BETWEEN

**Project**: The Glass In Between  
**Version**: 1.0 | 28 December 2026  
**Purpose**: Catalog what tools, skills, agents, and MCP integrations can do for this project, and how each maps to development work.

---

## 1. Claude Code Agents (via Agent tool)

| Agent | Best For | Project Use |
|-------|----------|-------------|
| `claude` | Catch-all, any task | General implementation, debugging |
| `ecc:architect` | System design, tech decisions | Architecture review before major systems |
| `ecc:code-reviewer` | Code quality, security, maintainability | **Mandatory** review after all code changes |
| `ecc:typescript-reviewer` | TS/JS type safety, async, web security | Review frontend/client code |
| `ecc:code-explorer` | Trace execution paths, map dependencies | Onboarding to new subsystems |
| `ecc:performance-optimizer` | Bottlenecks, bundle size, render perf | Canvas rendering, audio, network optimization |
| `ecc:security-reviewer` | Injection, SSRF, unsafe crypto, OWASP | Server validation, spectator message security |
| `ecc:build-error-resolver` | Build/type errors, minimal diffs | Fixing build failures |
| `ecc:test-coverage` / `ecc:tdd-guide` | Test-first, coverage targets | Unit tests for game logic |
| `ecc:simplify` | Reuse, simplification, efficiency | Refactoring after features work |
| `ecc:silent-failure-hunter` | Swallowed errors, missing propagation | Error handling audit |

## 2. Skills (via Skill tool)

| Skill | Best For | Project Use |
|-------|----------|-------------|
| `ecc:feature-dev` | Guided feature development | Implementing individual game systems |
| `ecc:prp-plan` / `ecc:prp-implement` | Feature implementation plans | Planning each round/task system |
| `ecc:tdd-workflow` | Test-driven development | Writing tests before game logic |
| `ecc:workflow-authoring` | Multi-agent orchestration | Large phases (audit, build, polish) |
| `ecc:update-codemaps` | Architecture codemaps | Documenting code structure as it grows |
| `ecc:update-docs` | Documentation generation | Keeping README and docs current |
| `ecc:learn-eval` / `ecc:learn` | Pattern extraction, skill creation | Codifying reusable game-dev patterns |
| `ecc:hookify` | Hook rules for behavior enforcement | Enforcing security rules, no-prototype rule |

## 3. MCP Integrations

| Integration | Tools | Relevance |
|-------------|-------|-----------|
| `chrome-devtools-mcp` | Navigate, click, screenshot, console, network, performance | E2E testing of browser game, debugging canvas rendering, audio testing |
| Roblox Studio MCP | `get_best_practices`, `get_roblox_skill`, Luau tools | **NOT relevant** — this is a browser game, not Roblox |
| `roterminal` | Game analytics, search, compare | **NOT relevant** |
| `headroom` | Compress, retrieve, stats | May be useful for asset compression later |

## 4. Shell & System Tools

| Tool | Path | Use |
|------|------|-----|
| `pdftotext` | `/mingw64/bin/pdftotext` | PDF text extraction (already used for 3 design docs) |
| `node` / `npm` | To verify | Runtime, package management |
| `npx` | To verify | Running esbuild, tsc, etc. |
| `git` | Available | Version control (repo not yet initialized) |
| `python3` | Available | Fallback scripting |

## 5. What Each Capability CANNOT Do (limitations)

| Capability | Limitation |
|------------|------------|
| Roblox Studio tools | Cannot build a browser game; Luau is not TypeScript/JavaScript |
| `ecc:architect` / `ecc:code-reviewer` | Give advice, cannot write files directly |
| `pdftotext` | Extracts text only; cannot extract images or audio from PDFs |
| `chrome-devtools-mcp` | Requires a running browser instance; cannot create game assets |

## 6. Recommended Tool Usage by Phase

| Phase | Primary Tools | Purpose |
|-------|---------------|---------|
| Phase 0 (Audit) | Bash, Read, Write | Audit complete — PROJECT_AUDIT.md + PLUGIN_CAPABILITIES.md + ROADMAP.md |
| Phase 1 (Foundation) | Bash, Write, Node/npm, tsc, esbuild | Project scaffolding, dev server, canvas bootstrap |
| Phase 2 (Core Engine) | `ecc:architect`, `ecc:typescript-reviewer`, `ecc:build-error-resolver` | Game loop, state machine, networking |
| Phase 3 (Participant Chamber) | `ecc:code-reviewer`, `ecc:performance-optimizer` | Pixel rendering, character maker, glass system |
| Phase 4 (Rounds & Tasks) | `ecc:tdd-guide`, `ecc:security-reviewer` | Task logic, betrayal system, server validation |
| Phase 5 (Chat & Comms) | `ecc:security-reviewer` | Room/Circle/Whisper channels, spectator system |
| Phase 6 (Audio & Voice) | `ecc:performance-optimizer` | Web Audio, voice lines, ambience |
| Phase 7 (Archive & Lore) | `ecc:feature-dev` | Archive system, Easter eggs, documents |
| Phase 8 (Endings & Reveal) | `ecc:code-reviewer` | 6 endings, reveal screen, persistence |
| Phase 9 (Single Player/NPCs) | `ecc:architect` | NPC AI, mixed rooms |
| Phase 10 (Polish & Optimize) | `ecc:performance-optimizer`, `chrome-devtools-mcp` | Performance, mobile testing, E2E |
| Phase 11 (Final) | `ecc:code-reviewer`, `ecc:security-reviewer` | Security audit, final testing, build |

## 7. Constraints to Enforce

1. **No Roblox** — This is a browser game. Do not use Roblox Studio MCP tools or Luau.
2. **Minimal dependencies** — Vanilla TypeScript + Canvas + Socket.io. No heavy frameworks unless justified.
3. **Server-authoritative** — All gameplay decisions validated on the server.
4. **Security first** — Spectator messages, elimination, and state changes must be validated.
5. **No primitive placeholders** — No blocks for art, no beeps for audio. Real pixel art and real audio design.
