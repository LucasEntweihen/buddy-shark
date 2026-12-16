# RESGATE-BASELINE — Buddy Shark

## Contexto
- Repositório: https://github.com/LucasEntweihen/buddy-shark
- Commit auditado do documento: 9871f8eea1d3bf70fe1a93042b2ca9fc995ed3f3
- Commit atual do checkout: cdd6b23efe (fix(updater): apontar feed de atualização para repo buddy-shark)
- Branch: feat/buddy-shark-v1.0
- Remotes: buddy-shark (push/fetch), origin (oh-my-shark), upstream (oh-my-pi)

## Ambiente
- OS: Windows 10.0.26300 x64
- Bun: 1.4.5
- Node: v22.11.0
- Rust: cargo 1.102.0-nightly (c07ac2c4d 2026-11-06)
- Git: 2.47.1.windows.2
- Nix: não instalado
- TypeScript: via workspace catalog (npx tsc não resolvido globalmente)

## Estado dos arquivos sujos (não commitados)
- packages/gui/package.json: zod alterado de "^3.24.0" para "^3.25.0 || ^4.0.0"
- packages/gui/src/renderer/orchestration/coordinator.ts: workersUsed de `let` para `const`
- packages/gui/staging/: app.asar + package.json (artefato de build, não commitar)

## Falhas de CI identificadas (documento)
| Execução | Resultado | Causa registrada | Status no checkout |
|---|---|---|---|
| OhMyShark CI 49159819110 | Type check workspace | coordinator.ts:469 workersUsed nunca reatribuído; 73 warnings + 1 erro | Corrigido no working tree (const) |
| OMP Nix 49159819047 | Evaluate every supported system | Nightly 2026-11-08 não disponível | Nix não instalado localmente; investigar toolchain |
| CI PR 49159783996 | Install pinned bun | bun@>=1.4.0 tratado como versão exata → bun-v>=1.4.0 404 | packageManager ainda "bun@>=1.4.0" |
| CI PR 49159783996 | Fetch release native addons | cp: cannot stat pi_natives.linux-x64-baseline.node | Investigar nome/arquitetura do artefato |
| Upstream Sync 49033233505 | Merge upstream main | refusing to merge unrelated histories | Não forçar merge; auditar histórico |

## Problemas estruturais identificados
1. Marca antiga incompleta: .omp/, .ohms/, scripts, docs, workflows, README raiz ainda OhMyShark
2. brand-check.mjs escaneia só packages/gui/src + scripts, não todo o repositório; lista de termos própria e limitada; exceções genéricas por comentário
3. Duas implementações concorrentes de Generative UI (GenerativeRenderer + GenerativeSurface) sem OpenUI
4. teia-vault.ts vazio (apenas comentário); TeiaVault filtra em memória; KnowledgeGraph é pills em flex-wrap
5. roles.ts com 16 papéis lógicos sem prova de execução real

## Próximas fases
A — Baseline e causa-raiz (P0)
B — Renomeação transversal (P0)
C — GUI e paridade (P0/P1)
D — OpenUI (P1)
E — Mente em Teia (P1)
F — multi-chat, adapters e terminais (P1)
G — UX, densidade, rich content e performance (P2)
H — release candidate (P0 final)
