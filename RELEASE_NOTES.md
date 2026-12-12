# OhMyShark v0.8.0 — GUI Type Hardening, Generative Workspace Wiring & OMP Parity Matrix

Release de manutenção e consolidação da **GUI Desktop OhMyShark (`packages/gui`)**.

## Destaques

### 1. GUI Desktop — Type hardening & real fluxos

+- **MindWebGraph (Mente em Teia)**: guardas de nulidade no ciclo de vida do canvas (`ctx`/`canvas`), `requestAnimationFrame` tipado, handler de busca tipado, remoção de prop inválida no `Badge` e tipagem correta de `nodeColor`.
+- **ConcurrentChatView**: acesso tipado ao `sessionRuntimeStore` via genérico, eliminação de casts `any`.
+- **App.tsx**: `GenerativeWorkspace` importado lazy e adicionado ao mapa de páginas de workspace (`generativeWorkspaceOpen`).
+- **stores/ui.ts**: `activeWorkspacePage` usa cast `keyof UiStore` em vez de `Record<string, unknown>`; `WorkspacePageId` e `openGenerativeWorkspace` alinhados à chave `generativeWorkspaceOpen`.

### 2. Qualidade e documentação

+- Remoção de imports não utilizados (`useT`, `cx`) em `MindWebGraph`.
+- Bump de versão `0.7.0` → `0.8.0` e seção `Fixed` no `CHANGELOG.md`.
+- Matriz de paridade `docs/gui-research/OMP-GUI-PARITY-MATRIX.md` (status, arquivos OMSK, contratos RPC, regra de regressão).

### 3. Validação

+- `bun run check:types`: 0 erros.
+- `bun run test`: 265/266 passando (1 timeout pré-existente e não relacionado, em `workspace-explorer.test.ts`).
+- `bun run build`: build de produção concluído com sucesso.

---

# OhMyShark v0.2.0 — Liquid Glass GUI Overhaul, ASCII Shark Ocean Aquarium & Cross-Platform Optimization

Release major da experiência **OhMyShark (`omsk` / `ohms`)**, trazendo remodelação técnica e visual completa da GUI Desktop nativa junto aos binários autônomos e instaladores cross-platform.

## Destaques

### 1. GUI Desktop OhMyShark (`packages/gui`)
- **Aquário ASCII Oceânico & Liquid Glass**: cada conversa e cada aba vazia gera proceduralmente um fundo marinho ASCII exclusivo (variações de água, raios volumétricos, corais, algas, cardumes, bolhas e múltiplos tubarões animados em diferentes espécies e comportamentos) visto por trás de uma camada óptica de **Liquid Glass** com refração SVG e desfoque configurável.
- **Identidade 100% OMSK & Novo Ícone**: remoção integral de referências legadas de interface ao sistema anterior em todos os 5 idiomas (`en`, `pt`, `zh`, `ru`, `th`), menus nativos e metadados; adoção do novo brasão `OMSK logo.png` em `.ico`, `.icns`, `.png` e tray.
- **Tema Escuro Padrão, Presets & Studio de Cores**: inicialização escura nativa (`Shark Ocean` sem flash claro), novos presets escuros (`Bioluminescent Reef`, `Crimson Trench`, `Midnight Obsidian`) e customizador manual ao vivo de cores, oceano, tubarões e vidro.
- **Navegação por Abas Completa & Layout Otimizado**: fixar abas (`Pin`), renomeação inline com duplo clique, duplicar, reabrir aba fechada, setas de rolagem horizontal, filtro no seletor de abas, botões táteis modernizados e efeitos sonoros sintetizados opcionais.

### 2. Manutenção, Testes & Empacotamento Cross-Platform
- Correção completa das suítes Vitest da GUI em Windows/macOS/Linux (incluindo fallback seguro de SQLite sem `fts5`, execução de fixtures via Bun e paridade total nos 5 idiomas).
- Empacotamento completo pela pipeline de release com os 6 binários CLI (`omsk-*` / `ohms-*`), instaladores nativos desktop (Windows Setup/Portable, Linux AppImage/DEB, macOS DMG/ZIP), configurações, `SHA256SUMS.txt` e attestations.

---
# OhMyShark v0.1.5 — Full Antigravity AI Ecosystem, Unrestricted Gemini 4 / Claude 5.5 Capacity & Universal Release

Release completa consolidando o ecossistema **Google Antigravity** (`google-antigravity` e `antigravity-cli`) em capacidade total e garantindo builds cross-platform integradas (CLI + Native Desktop GUI + instaladores).

## Destaques

### 1. Sistema Completo de Login e Consumo Antigravity (`google-antigravity` & `antigravity-cli`)
- **Provisionamento e Failover Multi-Endpoint (`packages/ai/src/registry/oauth/google-antigravity.ts`, `usage/google-antigravity.ts`)**: failover automático entre `daily-cloudcode-pa.googleapis.com`, `daily-cloudcode-pa.sandbox.googleapis.com` e `cloudcode-pa.googleapis.com` em falhas transitórias; preferência pelo tier pago/`isDefault` em contas Pro/Ultra; recuperação automática de `projectId` no refresh de tokens importados.
- **Capacidade Irrestrita e Todos os Modelos (`packages/catalog`)**: versão do cliente Antigravity atualizada (`2.34.0`), suporte a `thinkingLevel` em string (`xhigh`, `HIGH`, `MEDIUM`, `LOW`), descoberta automática de `imageGenerationModelIds`, perfis completos e paridade no catálogo para **Gemini 4 Carbon** (1M / 262k), **Gemini 4 Hydrogen** (1M / 262k + `xhigh`), **Gemini 4 Neon** (1M / 262k + `xhigh`), **Gemini 4 Argon**, **Claude 5.5 Opus/Sonnet** (1M / 128k), **Gemini 3.x** e **GPT-OSS 120B**.
- **Resiliência do `antigravity-cli` & Importação (`antigravity-cli/binary.ts`, `credentials.ts`, `host.ts`, `auth-broker-cli.ts`, `login-cli.ts`)**: busca recursiva por `agy`/`antigravity` em arquivos compactados, fallback para binário no PATH, suporte a `expiry` em epoch numérico, preservação de `project_id` no `auth-broker import` e exibição imediata da contagem de modelos desbloqueados após o login.

### 2. Engenharia de Release & Auto-Updater (`omsk update`)
- **Resiliência de Rede e Integridade (`packages/coding-agent/src/cli/update-cli.ts`)**: retry com backoff em erros transitórios de DNS/rede (`ENOTFOUND`, `EAI_AGAIN`, `ECONNRESET`, `ETIMEDOUT`), fallback automático para web redirect e `SHA256SUMS.txt`, e aborto imediato em divergências determinísticas de tamanho/hash.
- **Correção de CI & Empacotamento Cross-Platform**: `bun.lock` sincronizado para `--frozen-lockfile` e metadados `homepage` adicionados em `@ohms/gui` para viabilizar pacotes Linux (`.deb` / AppImage) junto aos binários CLI (`omsk-*` / `ohms-*` Windows/Linux/macOS x64/arm64) e instaladores.

---
# OhMyShark v0.1.2 — Correção de Inicialização Windows VT & Restauração do Design OMSK

Release de correção imediata garantindo execução limpa do binário compilado `omsk` / `ohms` e restauração integral da identidade visual OMSK na inicialização do terminal.

## Correções
- **Correção definitiva de `TypeError: enableConsoleVtInput is not a function` (`packages/natives/native/index.js`, `packages/tui/src/terminal.ts`)**: adicionados fallbacks nativos via `kernel32.dll` (`bun:ffi`) para `enableConsoleVtInput` / `restoreConsoleInputMode`, fallback seguro para `translateWindowsAltGrSequence`, fallback compatível para `diffLineRunsWithin` e guardas defensivas no `ProcessTerminal`.
- **Restauração do Design OMSK na TUI (`packages/tui/src/prompt/welcome.ts`, `packages/tui/src/prompt/composer.ts`, `packages/coding-agent`)**: restaurado o **Deep Sea Cockpit** padrão (`tui.layout = "cockpit"`), a arte **ASCII Shark** em gradiente azul oceânico, o cabeçalho `ohmyshark v0.1.2 · made by LucasEntweihen`, os painéis de Missão/Changes/Checks/LSP/Sessões Recentes e dicas do OMSK (removendo o banner/logo `███ omp` e o aviso de nerdfont).
