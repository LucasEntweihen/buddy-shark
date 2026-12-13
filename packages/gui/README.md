# Buddy Shark — Desktop GUI Oficial

> **Buddy Shark** é a camada de controle, organização e visualização do Oh My Shark (omsk). Uma aplicação desktop local-first, extensível e repaginada para conversas com agentes, múltiplos terminais, Mente em Teia, UI generativa e orquestração de 16 especialidades — tudo em uma única janela.

## 🦈 Identidade

- **Nome exibido:** Buddy Shark
- **Slug técnico:** `buddy-shark`
- **Versão:** 1.0.0
- **Idioma da interface:** Português do Brasil

## 🎯 O que faz

| Área | Resultado |
|------|-----------|
| **Mente em Teia** | Janela de conhecimento inspirada no Obsidian, com Graphify, editor Markdown, backlinks e grafo navegável |
| **Generative UI** | Gráficos, imagens, diagramas, formulários, ferramentas e elementos 2D/3D declarativos e seguros |
| **Multi-chat** | Vários agentes conversando e trabalhando na mesma sala de trabalho |
| **Terminais** | Múltiplas CLIs e processos na mesma janela, com supervisor de PID e isolamento |
| **Modelos** | Distribuição inteligente baseada em capacidades reais e disponibilidade |
| **Markdown / LaTeX / Mermaid** | Editor de prompts e outputs com preview lado a lado |
| **Interface** | ~30% menos espaço ocupado pela navegação (preset compacto) |
| **Linguagem** | Português simples e acessível |
| **Identidade** | Renomeação abrangente para Buddy Shark |
| **Agentes** | 16 especialidades com responsabilidades e permissões definidas |

## 🚀 Começando

### Desenvolvimento

```bash
cd packages/gui
bun install
bun dev            # modo dev com Electron
bun run build      # build de produção (Vite + Electron)
bun run check      # typecheck + lint + biome
bun run test       # vitest
```

### Build empacotado (Windows)

```bash
bun run package:win:dir   # win-unpacked completo (exe + DLLs + recursos)
```

O executável empacotado fica em `dist/win-unpacked/`. Copie a **pasta inteira** (não apenas o .exe) para evitar DLLs ausentes.

## 🏗️ Arquitetura

### Camadas
- **Desktop Shell:** janela, menu nativo, tray, atalhos, navegação, layouts, painéis
- **Workspace UI:** chats, terminais, browser, arquivos, diffs, editor, anotações, superfícies generativas
- **Application Services:** sessão, roteamento, orquestração, persistência, permissões, notificações
- **Runtime Adapters:** nativo, ACP, API/HTTP, Agent SDK, CLI/PTY, adaptador genérico
- **Knowledge Services:** vault de notas, indexador, Mente em Teia, Graphify, pesquisa
- **Security Boundary:** validação de IPC/RPC, allowlists, sandbox, segredos, aprovação

### Contratos compartilhados
`packages/gui/src/shared/buddy-contracts.ts` — WorkspaceRoom, Participant, RuntimeAdapter, TerminalProcess, KnowledgeNode/Edge, GenerativeSurface, PermissionRequest, TaskEnvelope. Validados com zod em ambas as fronteiras.

## 🧩 Mente em Teia

Vault local-first com:
- Editor Markdown com preview e abas múltiplas
- Backlinks (`[[wiki]]`), tags, busca global
- Grafo Graphify (extração local, EXTRACTED vs INFERRED)
- Proveniência completa por nota/aresta
- Captura de conhecimento com revisão IA (diff → aprovar/editar/rejeitar)
- Exportação como Markdown (não depende do Graphify)

## 🎨 Generative UI

Renderer declarativo com allowlist de componentes. Sem `eval`, `new Function`, import dinâmico arbitrário, HTML/JS livre no renderer privilegiado. Sanitização de Markdown/HTML. Estados reais: `draft → streaming → ready → running → awaiting_approval → complete | error | cancelled`.

## 🔐 Segurança

- Renderer isolado (sem Node Integration)
- Preload com APIs allowlisted via `contextBridge`
- Schemas nos limites IPC; validação de caminhos e URLs
- Credenciais em armazenamento seguro da plataforma
- Conteúdo GenUI tratado como não confiável

## 📱 Densidade

Três presets: **Compacto**, **Confortável**, **Acessível**. O Compacto reduz ~30% o espaço da navegação lateral sem comprometer legibilidade. Preferência persistida sem reinício.

## 🏷️ Release

Versão oficial: **Buddy Shark v1.0.0**. Tag `buddy-shark-v1.0.0` no GitHub. Builds empacotados para Windows, macOS e Linux com checksums e SBOM.

## 📄 Licença

MIT. Consulte `LICENSE` e avisos de terceiros em `NOTICE` / `SBOM`.
