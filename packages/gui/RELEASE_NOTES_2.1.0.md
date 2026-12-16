## v2.1.0 — Acesso ao Shell na GUI

### Novo: Terminal (Shell) integrado à GUI

- **Botão de shell na TitleBar**: ícone de terminal na barra superior para abrir um login shell no workspace da aba ativa
- **Atalho de teclado**: `⌘` + `` ` `` ou `⌃` + `` ` `` (overlay-safe, funciona em qualquer contexto da app)
- **Integração com TerminalPanel**: usa o xterm existente no painel lateral da GUI
- **Shell por workspace**: cada aba abre shell no cwd da sua sessão
- **Tratamento de erros**: toast de notificação quando o shell não pode ser aberto

### Desde v2.0.0

- Acesso direto ao shell do sistema a partir da GUI desktop
- Atalho global para abertura rápida de terminal
- Compatível com todos os sistemas (Windows, macOS, Linux)

Tag: v2.1.0 | Repositório: LucasEntweihen/buddy-shark
