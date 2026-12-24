# Buddy Shark

<p align="center">
  <strong>Install in minutes. Build with focus.</strong><br/>
  Um coding agent terminal-first e desktop GUI nativa, pronto para trabalhar.
</p>

<p align="center">
  <a href="https://buddyshark.dev"><img src="https://img.shields.io/badge/website-buddyshark.dev-39A7FF?style=flat&colorA=222222" alt="Website"></a>
  <a href="https://github.com/LucasEntweihen/buddy-shark/releases"><img src="https://img.shields.io/github/v/release/LucasEntweihen/buddy-shark?label=buddy-shark&color=8FE6FF&style=flat&colorA=222222" alt="Buddy Shark release"></a>
  <a href="https://github.com/LucasEntweihen/buddy-shark/actions"><img src="https://img.shields.io/github/actions/workflow/status/LucasEntweihen/buddy-shark/ci.yml?label=Buddy%20Shark%20CI&color=3FB950&style=flat&colorA=222222" alt="Buddy Shark CI"></a>
  <a href="https://github.com/LucasEntweihen/buddy-shark/blob/main/LICENSE"><img src="https://img.shields.io/github/license/LucasEntweihen/buddy-shark?style=flat&colorA=222222&colorB=58A6FF" alt="License"></a>
</p>

Buddy Shark (`buddyshark`) é um agente de programação para terminal e **desktop GUI nativa** com modelos, sessões,
ferramentas de código, **Shark Orchestrator** (estilo Antigravity / Claude Code), subagentes e modos especializados já integrados (v2.1.0). Ele
prioriza execução prática: ler o repositório, editar com segurança, validar o
resultado e manter o contexto útil em sessões longas.

O projeto é um fork público independente construído sobre a base do
[Oh My Shark](https://github.com/can1357/oh-my-pi), que por sua vez descende do
[Pi](https://github.com/badlogic/pi-mono). Oh My Shark fornece a fundação de agente,
ferramentas e runtime; o Buddy Shark mantém identidade, comandos, branding, releases,
configuração e fluxos próprios.

> **Proporção de escopo:** este README documenta o Buddy Shark como produto principal.
> Conceitos herdados do Oh My Shark aparecem apenas onde ajudam a explicar a base
> arquitetural compartilhada; comandos e URLs abaixo são do Buddy Shark.

## O que há de novo na v2.1.0

- **GUI desktop completamente reescrita** baseada na base oficial do OMSK GUI, com split views, session library, agent hub, models & roles, providers, scheduled tasks, statistics, MCP, skills & plugins, hooks & resources, SSH hosts, commands & voice, relay collaboration e settings.
- **Mente em teia (Mind Web)**: grafo visual de sessões, agentes e conhecimentos conectados, com aparência similar ao Obsidian, integrado ao Orchestrator Studio.
- **Orca Multi-Chat**: controle de mais de um chat simultaneamente, de forma inteligente, considerando os modelos disponíveis e terminais para rodar OpenCode, o próprio OMSK, a CLI do antigravity ou qualquer outro harness/agente.
- **UI Generativa**: superfícies generativas dentro de mensagens de chat (cards, tabelas, visualizações) baseadas na abordagem do OpenUI.
- **Providers e modelos atualizados**: catálogo expandido com 60+ providers, fallbacks automáticos, detecção de capacidade de thinking, e otimização de uso de token.
- **Sidecar rebuild para Windows**: `buddyshark.exe` recompilado com código-fonte atual, resolvendo problemas de conexão com modelos (503 content safety screening) e User-Agent incorreto.
- **Correções críticas da GUI**: caixa de entrada sem sobreposição de texto, ícone da janela correto, desabilitação de aceleração de hardware para evitar crash do renderer no Windows.

## Instalação

### Instalação verificada — recomendada

A instalação verificada baixa um release publicado, valida a attestation do
script e deixa o instalador conferir os hashes dos assets antes de substituir o
binário existente.

**macOS / Linux**

```sh
curl -fSLO https://github.com/LucasEntweihen/buddy-shark/releases/latest/download/install.sh
sh install.sh
```

**Windows PowerShell**

```powershell
irm https://github.com/LucasEntweihen/buddy-shark/releases/latest/download/install.ps1 -OutFile install.ps1
& ([scriptblock]::Create((Get-Content .\install.ps1 -Raw)))
```

### Instalação rápida

**macOS / Linux**

```sh
curl -fsSL https://buddyshark.dev/install | sh
```

**Windows PowerShell**

```powershell
irm https://buddyshark.dev/install.ps1 | iex
```

Os instaladores são direcionados aos releases do Buddy Shark, verificam `SHA256SUMS.txt`
e executam um smoke test antes de concluir. Builds macOS são ad-hoc signed e
builds Windows são unsigned; Gatekeeper ou SmartScreen pode exibir um aviso.

## Primeiros passos

```sh
buddyshark --version
buddyshark --help
```

Na primeira execução, o Buddy Shark cria sua configuração isolada em:

- `~/.buddyshark/agent` no macOS/Linux;
- `%USERPROFILE%\.buddyshark\agent` no Windows.

A configuração usa arquivos simples, preserva escolhas do usuário e não é
sobrescrita por reinstalações. O catálogo de modelos é inicializado apenas
quando ainda não existe.

Para iniciar uma sessão em um diretório específico:

```sh
buddyshark --cwd ./meu-projeto
```

Durante a sessão, use `/help` para descobrir comandos disponíveis e `/model`
para trocar o modelo ativo. Os papéis `default`, `smol`, `slow` e `plan`
separam tarefas normais, trabalho leve, raciocínio aprofundado e planejamento.

## O que torna o Buddy Shark diferente

### Identidade e modos próprios

O Buddy Shark combina um agente terminal-first com modos que alteram o contrato de
execução, a profundidade de raciocínio e a coordenação do trabalho:

| Comando / palavra-chave | Função |
| --- | --- |
| `promaxthink` | Raciocínio máximo com autoverificação antes da resposta. |
| `ultrathink` | Maior esforço de raciocínio suportado pelo modelo ativo. |
| `workflowz` | Fluxos persistentes com avaliação interativa e workpools. |
| `orchestrate` | Decomposição do trabalho e despacho de subagentes. |
| `deepseaneuron` | Maior densidade de sinal durante o raciocínio. |
| `fastthinkworkerz` | Execução rápida para reduzir latência em tarefas simples. |
| `/doomania` | Painel crítico, permissivo e criativo antes de tarefas exigentes. |
| `/xlr8` | Modo de aceleração; `/xlr8 --basic` ativa o fluxo autônomo básico. |

### Mente em Teia (Mind Web)

O Buddy Shark inclui um grafo visual de sessões, agentes e conhecimentos conectados, acessível pelo Orchestrator Studio. Cada sessão, agente, tarefa e artefato é um nó na teia, permitindo navegação não-linear pelo contexto do projeto, similar ao Obsidian.

O grafo suporta detecção de comunidades, busca full-text, layout forçado direcionado, nós coloridos por tipo de artefato (decisão, símbolo, arquivo, teste, erro, correção) e exportação do grafo para análise externa.

### Orca Multi-Chat

Controle simultâneo de múltiplos chats, cada qual com seu próprio modelo, provedor, cwd e histórico. Ideal para comparar respostas de diferentes provedores, rodar terminais paralelos (OpenCode, OMSK, CLI do antigravity, etc.) e orquestrar trabalho distribuído.

Cada célula do Orca pode usar um modelo diferente, com fallback automático entre provedores quando um fica indisponível. Terminais independentes permitem rodar múltiplos harnesses simultaneamente no mesmo workspace.

### UI Generativa

Mensagens de chat podem conter superfícies generativas (cards, tabelas, visualizações interativas) renderizadas dinamicamente com base no conteúdo da resposta do modelo, baseada na abordagem do OpenUI.

### Ferramentas orientadas ao repositório

O agente trabalha com uma superfície única de ferramentas para reduzir
ambiguidade entre arquivos, código e execução:

- `read` para arquivos, diretórios, arquivos compactados, SQLite, documentos e URLs;
- `write` para criar ou substituir arquivos e entradas suportadas;
- `edit` para patches ancorados por hash, rejeitando alterações em conteúdo obsoleto;
- `grep` e `glob` para busca por conteúdo e descoberta de caminhos;
- `lsp` para diagnósticos, navegação, referências, renames e code actions;
- `bash` para executar comandos no workspace;
- `eval` para células persistentes de Python e JavaScript;
- `browser` para páginas e sessões Chromium, quando habilitado;
- `task`, `hub` e `todo` para subagentes, jobs e execução por fases.

### Sessões longas sem perder o fio

- Compaction mantém o contexto utilizável em conversas extensas.
- Fallbacks trocam de modelo quando há limite, erro ou indisponibilidade.
- Sessões podem ser retomadas a partir do armazenamento local.
- Configurações e escolhas permanecem fora do binário instalado.

### Subagentes com propósito

Tarefas complexas podem ser divididas entre workers especializados. O fluxo
principal continua responsável por reunir resultados, validar mudanças e
entregar uma conclusão única. Use `orchestrate` ou `workflowz` quando o trabalho
realmente tiver partes independentes; tarefas pequenas devem permanecer simples.

## Modelos e autenticação

O Buddy Shark oferece catálogo de modelos e papéis configuráveis. Use suas próprias
credenciais quando necessário; nenhuma chave é exigida para instalar o CLI.

Exemplo de login e seleção durante uma sessão:

```text
/login
/model
```

Para provedores adicionais, consulte os arquivos de configuração criados em
`~/.buddyshark/agent` ou `%USERPROFILE%\.buddyshark\agent`. Não copie configurações do
Oh My Shark diretamente: nomes de provedores, versões, endpoints e capacidades podem
divergir entre os projetos.

## Atualização segura

```sh
buddyshark update
```

O updater do Buddy Shark trabalha com releases standalone, checksums e smoke tests.
Ele não substitui um binário funcional quando a nova versão não passa pelas
verificações. Use `buddyshark update --check` para consultar disponibilidade sem
instalar e `buddyshark update --force` apenas quando a substituição for intencional.

### Atualizacao automatica da GUI (desktop)

A GUI do Buddy Shark (Electron) verifica atualizacoes automaticamente a cada
4 horas. Quando um novo release e detectado:

1. O download inicia sozinho (`autoDownload: true`).
2. A instalacao e agendada para a proxima saida do app (`quitAndInstall`).
3. O usuario nao precisa clicar em nada: a atualizacao e 100% transparente.

O feed de releases aponta para `LucasEntweihen/buddy-shark`. Caso a rede esteja
indisponivel, o loop de verificacao reseta apos 5 falhas consecutivas para
evitar consumo desnecessario, e o usuario pode forcar uma verificacao
manual a qualquer momento pelo menu da aplicacao.

#### Variaveis de ambiente do auto-update da GUI

| Variavel | Descricao | Exemplo |
|---|---|---|
| `OMP_DISABLE_AUTO_UPDATE` | Desabilita totalmente o auto-update da GUI quando definido como `1`. Útil para ambientes corporativos, kiosks ou testes offline. | `OMP_DISABLE_AUTO_UPDATE=1` |
| `OMP_UPDATE_INTERVAL_MS` / `OMSK_UPDATE_INTERVAL_MS` | Intervalo (ms) entre verificacoes automaticas de atualizacao. Minimo 60.000 ms (1 minuto). Padrao: 14.400.000 ms (4 horas). | `OMP_UPDATE_INTERVAL_MS=3600000` |
| `HTTP_PROXY` / `HTTPS_PROXY` | Proxy para todas as requisicoes de rede do auto-update (metadata, SHA256SUMS, download do binario). | `HTTPS_PROXY=http://proxy:8080` |

#### Modo kiosk / headless

Quando a GUI e executada sem janelas visiveis (modo kiosk, headless ou servidores de CI), o auto-update da GUI e automaticamente suprimido. Isso evita downloads e instalacoes em ambientes sem usuario presente para aceitar a reinstalacao na proxima saida do app.

## Build e Deploy para Windows

O app desktop do Buddy Shark para Windows pode ser construído e empacotado
manualmente (workaround para a falha do `electron-builder --dir` com
`ERR_REQUIRE_ESM` no `@noble/hashes`):

```sh
cd packages/gui
bun run build
# Empacotar package.json + out/ em resources/app.asar via @electron/asar
# Copiar electron runtime, renomear electron.exe -> Buddy Shark.exe
# Copiar resources/buddyshark.exe e resources/icon.ico
# Criar atalho .lnk com WorkingDirectory e IconLocation
```

### Instalação verificada (recomendada)

Baixe o release publicado do GitHub e execute o instalador verificado.

## Desenvolvimento local

Requisitos principais: [Bun](https://bun.sh) e toolchain nativa quando o
trabalho envolver os módulos Rust/N-API.

```sh
bun install
bun run build:native
bun run dev
```

Smoke check do CLI:

```sh
bun run dev -- --version
```

Testes:

```sh
bun test
```

O monorepo contém o agente, catálogo de modelos, cliente multi-provider, TUI,
bindings nativos, memória local, browser relay, estatísticas e ferramentas de
suporte. A arquitetura combina TypeScript/Bun para orquestração e Rust/N-API
para operações de alto volume, como busca, shell, AST, PTY e processamento de
texto.

### Pacote desktop (GUI)

O pacote `packages/gui` constrói o Electron GUI para Windows, macOS e Linux.
Para Windows, o empacotamento manual via `app.asar` é necessário devido a
limitações do `electron-builder --dir` com dependências ESM.

## Pacotes principais

| Pacote | Responsabilidade |
| --- | --- |
| `packages/coding-agent` | CLI, sessões, ferramentas, modos e SDK do agente. |
| `packages/ai` | Streaming, providers e integração de modelos. |
| `packages/catalog` | Catálogo de modelos, providers e regras de compatibilidade. |
| `packages/agent` | Runtime de agente, tool calling e estado. |
| `packages/tui` | Interface terminal com renderização diferencial. |
| `packages/natives` | Bindings N-API para operações nativas. |
| `packages/mnemopi` | Memória local baseada em SQLite. |
| `packages/browser-relay` | Integração opcional com abas Chrome existentes. |
| `packages/gui` | Desktop GUI (Electron + React) para Buddy Shark. |
| `packages/utils` | Utilitários compartilhados de ambiente, processos e streams. |

Crates Rust relevantes:

- `crates/pi-natives` — addon N-API principal;
- `crates/pi-shell` — shell embarcado, PTY e processos;
- `crates/pi-ast` — sumarização e utilitários AST;
- `crates/pi-walker` — walker ignore-aware compartilhado por busca e workspace;
- `crates/pi-iso` — isolamento de tarefas;
- `crates/pi-builtins` — builtins e utilitários executados no shell.

## Relação com o Oh My Shark

O [Oh My Shark](https://github.com/can1357/oh-my-pi) é uma referência upstream e
parte importante da linhagem técnica do Buddy Shark. O Buddy Shark não é um espelho automático:

- melhorias upstream são avaliadas antes de serem portadas;
- branding, comandos especiais e releases pertencem ao Buddy Shark;
- versões de catálogo e APIs podem ser diferentes;
- alterações de arquitetura que removam recursos do Buddy Shark não são incorporadas
  automaticamente.

A referência do Oh My Shark é usada principalmente para ideias de superfície de agente:
ferramentas nativas, LSP, sessões, subagentes, memória e extensibilidade. A
experiência final, a distribuição e os contratos de compatibilidade são os do
Buddy Shark.

## Contribuindo

Issues e pull requests são bem-vindos. Antes de alterar código:

1. leia [`AGENTS.md`](AGENTS.md);
2. preserve os comandos e modos especializados do Buddy Shark;
3. mantenha compatibilidade com Windows, macOS e Linux quando aplicável;
4. execute os testes e o smoke check relevantes;
5. use Conventional Commits em minúsculas, sem pontuação final.

Consulte [`CONTRIBUTING.md`](CONTRIBUTING.md) para o fluxo de contribuição.

## Licença

Buddy Shark é distribuído sob a [licença MIT](LICENSE). Componentes de terceiros
mantêm suas respectivas licenças e avisos. O projeto reconhece a linhagem
Pi → Oh My Shark → Buddy Shark e os respectivos mantenedores upstream.

- [Site](https://buddyshark.dev)
- [Repositório](https://github.com/LucasEntweihen/buddy-shark)
- [Oh My Shark](https://github.com/can1357/oh-my-pi)
- [Issues](https://github.com/LucasEntweihen/buddy-shark/issues)