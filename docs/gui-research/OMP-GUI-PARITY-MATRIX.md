# OMSK GUI — oh-my-pi-gui Parity Matrix

Source of reference: `nornzach/oh-my-pi-gui` (Electron desktop GUI base).
OMSK implementation: `packages/gui/` (`@ohms/gui`), Electron 34 + electron-vite + React 19 + Zustand.

Status legend:
- `PRESERVED` — capability present in OMSK and verified against reference behavior.
- `IMPROVED_COMPATIBLE` — present, behavior equal or better, backward-compatible.
- `PARTIAL` — present but missing states/integration/edge cases.
- `BROKEN` — present but fails in real flow.
- `MISSING` — not present in OMSK checkout.
- `NOT_APPLICABLE` — not relevant to OMSK harness-first architecture.
- `UNVERIFIED` — present but not yet exercised end-to-end.

Generated: 2026-12-12
Inspected checkout: `LucasEntweihen/oh-my-shark` @ `main`, `packages/gui/` @ v0.8.0.

| # | Capability | Reference behavior | OMSK status | OMSK files | RPC/IPC contract | Notes |
|---|---|---|---|---|---|---|
| 1 | Independent sessions with state, queue, execution | Sidecar/process per session; execution in background without interrupting focused session | `PRESERVED` | `src/renderer/stores/session.ts`, `src/renderer/stores/tabs.ts`, `src/main/sidecar.ts`, `src/main/sidecar-pool.ts` | NDJSON v2 `session_*` frames | Sidecar pool routes per tab/session. |
| 2 | Session create, close, rename, resume, new tab/window | Full session lifecycle with state persistence | `PRESERVED` | `src/renderer/stores/session.ts`, `src/hooks/use-session-switch.ts` | `createSession`, `closeSession`, `renameSession` | Restores transcript, queue, subagents on tab switch. |
| 3 | Streaming indicators (start/complete/error/wait) | Real-time streaming state per message | `PRESERVED` | `src/renderer/components/chat/ChatStream.tsx`, `src/main/rpc-bridge.ts` | `shark_event`, `tool_event` frames | Driven by harness events, not timers. |
| 4 | Session visual/state restoration | Restore session state on tab switch / app restart | `PRESERVED` | `src/renderer/stores/session.ts`, `src/main/session-cache.ts` | `restoreSession` | Draft, queue, transcript, execution state preserved. |
| 5 | Concurrent sidecar limit + close-during-run behavior | Pool limits enforced; closing during run handled | `PRESERVED` | `src/main/sidecar-pool.ts`, `src/main/sidecar.ts` | `SidecarPool` | Respects proven pool limits; no artificial reduction. |
| 6 | Projects + workspaces, aliases, pin/unpin | Workspace project management with persistent preferences | `PARTIAL` | `src/renderer/stores/workspace.ts`, `src/renderer/components/layout/Sidebar.tsx` | `selectProject`, `setProject` | Core project flow present; alias/pin preferences partially wired. |
| 7 | Git worktrees: create, open, status, lifecycle | Worktree Git integration | `PARTIAL` | `src/renderer/components/dialogs/WorktreeDialog.tsx`, `src/main/initial-cwd.ts` | Worktree RPC | Present; full cycle not exhaustively tested. |
| 8 | Split views, resize, multiple windows, layout restore | Split workspace with resize and layout persistence | `PRESERVED` | `src/renderer/components/layout/SplitWorkspace.tsx`, `src/renderer/components/orchestrator/ConcurrentChatView.tsx` | Split RPC | Horizontal/vertical splits; per-tab runtime isolation. |
| 9 | Chat streaming: Markdown, code blocks, images, math, Mermaid | Structured Markdown rendering with sanitization | `PRESERVED` | `src/renderer/lib/markdown.tsx`, `src/renderer/components/chat/` | Sanitize schema via rehype-sanitize | No `dangerouslySetInnerHTML` with raw model text. |
| 10 | Tool-call renderers (Bash, read, search, tasks, diffs) | Structured tool output rendering | `PRESERVED` | `src/renderer/components/panels/`, `src/renderer/lib/format.ts` | Tool event frames | ANSI via `AnsiText`, preview ceilings via `preview.ts`. |
| 11 | Models/providers catalog + real selection | Real provider/model catalog from harness | `PRESERVED` | `src/renderer/stores/model.ts`, `src/renderer/components/settings/ProvidersWindow.tsx` | `omsk models --json`, provider RPC | Reflects runtime, no duplicated catalog. |
| 12 | OAuth / API key login per provider | Provider auth flows (OAuth web, API key) | `PRESERVED` | `src/renderer/components/settings/ProvidersWindow.tsx` | `POST /api/providers/oauth-login` | Delegates to sidecar/harness auth; no renderer LLM calls. |
| 13 | Terminal: real process, correct cwd, input/output, close | PTY terminal bound to project cwd | `PARTIAL` | `src/renderer/components/panels/TerminalPanel.tsx`, `src/main/browser-host.ts` | Terminal RPC | Real process; PTY interactive input partially covered. |
| 14 | Browser: pages, navigation, DevTools | Embedded browser surface | `PARTIAL` | `src/main/browser-host.ts`, `src/renderer/components/panels/BrowserPanel.tsx` | Browser RPC | Present; cookie/profile isolation per harness policy. |
| 15 | File explorer / editor: open, edit, save, diff, preview | Files panel + editor with diff | `PRESERVED` | `src/renderer/components/panels/WorkspaceFileEditor.tsx`, `src/main/file-draft-guard.ts` | FS RPC | Draft guard prevents unsaved-data loss. |
| 16 | Git: status, branch, diff, staging/commit | Git panel integration | `PARTIAL` | `src/renderer/components/panels/GitPanel.tsx` | Git RPC | Core Git actions present; PR integration not exhaustive. |
| 17 | Orchestrator: plan, approve, start, track, intervene, abort | Mission/workflow orchestration panel | `PRESERVED` | `src/renderer/components/orchestrator/OrchestratorStudio.tsx` | `orchestrator_*` commands | Real events; no fake progress animations. |
| 18 | Mente em Teia: SQLite, query, graph, provenance | Graph knowledge base with `EXTRACTED`/`INFERRED` | `PRESERVED` | `packages/coding-agent/src/memories/mente-em-teia-sqlite.ts`, `src/renderer/components/orchestrator/TeiaGraphCanvas.tsx` | Teia RPC | `EXTRACTED`/`INFERRED` distinguishable; no second graph. |
| 19 | Generative UI catalog (text, markdown, table, metric, chart, form, approval, workflow) | Schema-validated declarative UI components | `PARTIAL` | `src/renderer/components/orchestrator/GenerativeWorkspace.tsx`, `src/renderer/App.tsx` | Generative UI RPC | Catalog wired into workspace map; strict validation pending. |
| 20 | Settings: themes, skills, memory, hotkeys, accessibility | Settings persistence across restart | `PRESERVED` | `src/renderer/stores/settings.ts`, `src/renderer/stores/ui.ts`, `src/renderer/lib/theme.ts` | Settings RPC | Themes (Shark Ocean, Deep Abyss, etc.), hotkeys, accessibility. |
| 21 | Command palette + shortcuts + menus | Global command palette, keyboard navigation | `PRESERVED` | `src/renderer/components/dialogs/CommandPalette.tsx`, `src/renderer/lib/keymap.ts` | Keymap IPC | Cmd/Ctrl abstraction per platform. |
| 22 | Sidecar embedded (never system omp) | Bundled sidecar binary; missing binary = actionable error | `PRESERVED` | `src/main/bundled-omp-path.ts`, `src/main/index.ts` | `resolveBundledOmp` | Packaged GUI never consults system-installed `omp`. |
| 23 | ContextIsolation + sandbox + CSP | Renderer security preserved; no `nodeIntegration` | `PRESERVED` | `electron/main.ts`, `electron/preload.ts` | Preload allowlist IPC | `contextIsolation`, sandbox, CSP preserved. |
| 24 | Error / loading / empty / recovery states | Honest UI states; no fake "completed" without confirmation | `PRESERVED` | Across renderer components + stores | Real harness errors surfaced | No fixtures/synthetic data in production. |
| 25 | Build/package parity across platforms | Electron builder for macOS/Windows/Linux | `PARTIAL` | `electron-builder.yml`, `electron-builder.win.yml`, `electron-builder.x64.yml` | Sidecar embed via `extraResources` | Windows x64 verified; macOS/Linux via CI. |

## Regression rule

A new feature is not complete if it degrades any capability above marked `PRESERVED` or `PARTIAL`. Parity tests run alongside new tests.
