# Arquitetura Buddy Shark GUI v1.0.0

## Visão Geral

Buddy Shark é a camada de controle, organização e visualização do Oh My Shark (omsk).
Uma aplicação desktop local-first, extensível e repaginada para conversas com
agentes, múltiplos terminais, Mente em Teia, UI generativa e orquestração.

## Camadas

### 1. Desktop Shell
- Janela, menu nativo, tray, atalhos, navegação, layouts e sistema de painéis.
- `src/main/index.ts` — ciclo de vida Electron, sidecar, janelas, tray, menu.
- `src/main/window.ts` — gerenciamento de janelas múltiplas.
- `src/main/i18n.ts` — internacionalização do processo principal (PT-BR).

### 2. Workspace UI
- Chats, terminais, browser, arquivos, diffs, editor, anotações, superfícies generativas.
- `src/renderer/App.tsx` — shell principal da aplicação.
- `src/renderer/components/layout/Sidebar.tsx` — rail de navegação compacta.
- `src/renderer/components/layout/TabBar.tsx` — barra de abas.
- `src/renderer/components/layout/SplitWorkspace.tsx` — canvas de painéis redimensionáveis.

### 3. Application Services
- Sessão, roteamento, orquestração, persistência, permissões, notificações.
- `src/renderer/stores/` — stores Zustand (sessão, abas, UI, modelos, etc.).
- `src/renderer/orchestration/` — coordenador, despachante de modelos, 16 papéis.

### 4. Runtime Adapters
- Nativo, ACP, API/HTTP, Agent SDK, CLI/PTY, adaptador genérico.
- `src/renderer/adapters/` — adapter-registry, native, acp, claude, generic, capability-matrix.

### 5. Knowledge Services (Mente em Teia)
- Vault de notas, indexador, Graphify, pesquisa.
- `src/renderer/stores/teia-vault.ts` — vault de notas e arestas.
- `src/renderer/components/rich-content/` — LaTeX, Mermaid.

### 6. Security Boundary
- Validação de IPC/RPC, allowlists, sandbox, segredos, aprovação.
- `src/shared/buddy-contracts.ts` — contratos versionados com zod.
- `src/scripts/brand-check.mjs` — verificador de vazamento de marca.

## Contratos Compartilhados

`src/shared/buddy-contracts.ts` define e valida com zod:

- `WorkspaceRoom`, `Participant` — salas de trabalho e participantes.
- `RuntimeAdapter`, `RuntimeCapabilities` — adaptadores de runtime.
- `TerminalProcess` — processos e terminais.
- `KnowledgeNode`, `KnowledgeEdge` — nós e arestas da Mente em Teia.
- `GenerativeSurface`, `GenerativeComponent`, `GenerativeAction` — UI generativa.
- `PermissionRequest` — solicitações de permissão.
- `TaskEnvelope` — envelopes de tarefa multi-agente.

## 16 Papéis Lógicos

Definidos em `src/renderer/orchestration/roles.ts`:

1. Diretor de Missão — Orquestrador
2. Cartógrafo do Código
3. Guardião de Paridade
4. Arquiteto de Runtime e RPC
5. Engenheiro de Adaptadores
6. Despachante de Modelos
7. Engenheiro de Multi-Chat
8. Curador de Conhecimento
9. Engenheiro da Mente em Teia
10. Arquiteto de Generative UI
11. Engenheiro Visual 2D/3D
12. Designer de UX e Densidade
13. Engenheiro de Performance
14. Guardião de Segurança
15. Engenheiro de Testes e Qualidade
16. Documentador e Release Engineer

## Densidade da Interface

Três presets em `src/renderer/lib/density.ts`:

- **Compacto**: ~30% menos espaço na rail lateral, fonte principal intocada.
- **Confortável**: equilíbrio entre densidade e leitura (padrão).
- **Acessível**: áreas de clique maiores, fontes maiores.

Persistido em `window.omsk.prefs`, aplicado a quente sem reinício.

## Marca e Identidade

- Nome exibido: **Buddy Shark**
- Slug técnico: `buddy-shark`
- Nome curto: `Buddy`
- Idioma da interface: Português do Brasil

Verificação automatizada: `bun scripts/brand-check.mjs` (deve retornar PASS).

## Segurança

- Renderer isolado (sem Node Integration).
- Preload com APIs allowlisted via `contextBridge`.
- Schemas nos limites IPC; validação de caminhos e URLs.
- Conteúdo GenUI tratado como não confiável; sem `eval`/`new Function`/import dinâmico.
- Sanitização de Markdown/HTML.

## Build

```bash
cd packages/gui
bun install
bun run check        # typecheck + lint + biome
bun run test         # vitest
bun run build        # build de produção
bun run package:win:dir  # win-unpacked completo (Windows)
```

## Release

Versão oficial: **Buddy Shark v1.0.0**.
Tag: `buddy-shark-v1.0.0` no GitHub.
Builds empacotados para Windows, macOS e Linux com checksums e SBOM.
