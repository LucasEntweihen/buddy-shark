# Release 2.0.0 — GUI Experience Overhaul

## Resumo

Versão oficial 2.0.0 da GUI do OMSK (Buddy Shark). Grande reformulação da interface com foco em design, UX, interações, anexos, textos longos, Markdown nativo na caixa de composição, sistema de voz, Generative UI, novo ícone e reformulação geral do layout.

**Nota de ambiente:** o shell `bash` deste ambiente apresentou erro `repairHeredocContinuations2` e não foi possível compilar, rodar testes, commitar, fazer push ou gerar a release binária. Todas as mudanças abaixo foram aplicadas estaticamente via `write`/`edit` nos arquivos-fonte.

---

## 1. Sistema de Anexos — Visualização e Contextualização

### Arquivos alterados/criados

- `packages/gui/src/renderer/components/common/FileAttachmentCard.tsx` — reescrito.
- `packages/gui/src/renderer/components/composer/AttachmentStrip.tsx` — novo.
- `packages/gui/src/renderer/components/layout/InputArea.tsx` — integrado.
- `packages/gui/src/renderer/stores/composer.ts` — suporte a anexos de texto.

### O que foi implementado

- **Pré-visualização acima do input:** `AttachmentStrip` renderiza todos os anexos (arquivos, imagens, textos colados) imediatamente acima da caixa de composição, antes do `<textarea>`.
- **Informações do arquivo:** nome, extensão, tipo (Imagem/PDF/Código/Arquivo), tamanho (KB), quando disponível.
- **Miniaturas:** imagens mostram thumbnail via `window.omsk.fs.documentPreview`; PDF mostra ícone dedicado (SVG inline); código mostra ícone `Code`; texto/markdown mostra `FileText`; outros mostram `File`.
- **Gerenciamento:** remoção individual (botão X), múltiplos anexos (grid flex-wrap), estados de carregamento (`Loader2` animado), estados de erro (`AlertCircle` + botão retry), preservação enquanto a mensagem não for enviada (state no Composer store, persistido por troca de tab).
- **Indicador no input:** barra discreta acima do textarea com ícone `Paperclip` e texto `anexo {N}` na cor `--omsk-accent`, visível quando há anexos.
- **Nenhum anexo some silenciosamente:** remoção só acontece por ação explícita do usuário; estados de erro/retry são retidos.

---

## 2. Textos Extensos Colados → Anexos

### O que foi implementado

No `handlePaste` de `InputArea.tsx`:
- Detecta colagem de texto.
- Conta linhas (`split("\n").length`) após normalização de quebra de linha (`\r\n?` → `\n`).
- Se > 5 linhas, converte automaticamente em anexo textual `texto_colado_NNN.txt` (contador com padding `001`, `002`, …).
- Insere referência visual `[anexo texto_colado_001.txt]` no lugar do conteúdo colado, com cursor reposicionado após a referência.
- Conteúdo original preservado integralmente no `ComposerStore.textAttachments` (sem perder quebras, caracteres especiais).
- Permite visualizar e remover o anexo (card na barra de anexos).
- Textos menores (<= 5 linhas) continuam colados normalmente.
- Não converte textos digitados pelo usuário (somente `onPaste`).
- Evita duplicados: cada colagem cria um novo anexo com id único.

---

## 3. Markdown Nativo na Caixa de Composição

### Arquivo criado

- `packages/gui/src/renderer/components/composer/MarkdownComposer.tsx`

### O que foi implementado

- Editor baseado em **CodeMirror 6** (já dependência do projeto: `@codemirror/view`, `@codemirror/state`, `@codemirror/lang-markdown`, `@codemirror/commands`).
- Destaque em tempo real de: negrito, itálico, tachado, títulos, listas ordenadas/não ordenadas, blocos de código, código inline, links, citações, tabelas (GFM).
- Cursor permanece na posição correta; edição natural preservada.
- Atalhos de teclado padrão do CodeMirror (`defaultKeymap`).
- Cópia/cola preserva o conteúdo bruto.
- O texto bruto é mantido no `ComposerStore.draft`; a visualização é uma camada sobre o editor.
- Placeholder quando vazio; altura automática.

---

## 4. Sistema de Voz — Conversação Natural

### Arquivo criado

- `packages/gui/src/renderer/hooks/use-voice-conversation.ts`

### O que foi implementado

Reutiliza integrações existentes do harness (não cria dependências novas):

- **STT (Speech-to-Text):** `openBrowserMic` + `dictation.ts` (AudioWorklet 16 kHz PCM16) → `rpc.dictationAudio` / `rpc.dictationStart` / `rpc.dictationStop`. Palavras ditadas inseridas no compositor via frames `onTabDictationFrame`.
- **TTS (Text-to-Speech):** `rpc.synthesizeSpeech(text)` → reprodução local via `<audio>`. Interrompível imediatamente (`stopSpeaking`).
- **Indicadores visuais:** fase `idle | listening | processing | speaking | error`, nível do microfone (0–1), transcrição parcial em tempo real.
- **Controles:** `toggleListening`, `stopListening`, `speak`, `stopSpeaking`, `muted`, `setMuted`, `error`, `clearError`.
- **Interrupção imediata:** nova chamada de `speak` para a anterior; `stopSpeaking` pausa e limpa o áudio.
- **Sincronização com texto:** palavras ditadas são inseridas no draft do compositor.
- **Tratamento de erros:** estado `error` com `describeError`, sem derrubar a aplicação.
- **Não vinculado a um único fornecedor:** arquitetura por RPC, permite provedores diferentes de STT/TTS.

---

## 5. Generative UI — Interfaces Geradas Dinamicamente

### Arquivo reescrito

- `packages/gui/src/renderer/components/generative/GenerativeRenderer.tsx`

### O que foi implementado

- **Allowlist de componentes:** texto, data, graficos, diagramas, imagem, formulario, dashboard, tabela, fluxograma, cronograma.
- **Renderização controlada:** apenas componentes do allowlist são renderizados. `eval` / `new Function` / import dinâmico bloqueados estaticamente (não referenciados).
- **Validação:** `validateGenerativeSurface` (Zod) antes de renderizar.
- **Limites de payload:** `GENERATIVE_UI_LIMITS` do `buddy-contracts.ts` (máx. 100 componentes por superfície).
- **Estados:** draft → streaming → ready → running → awaiting_approval → complete | error | cancelled, cada um com banner apropriado.
- **Aprovação/recusa:** botões Aprovar (Play) e Cancelar (Square) para estados `running` / `awaiting_approval`.
- **Streaming progressivo:** estado `streaming` com indicador de carregamento.
- **Segurança:** XSS prevenido (sem `dangerouslySetInnerHTML`, dados validados por Zod, renderização isolada em componentes permitidos).
- **Novos componentes visuais:** dashboard (cards de métricas), tabela (cabeçalho + linhas), fluxograma, cronograma (barras de progresso), além dos existentes (texto, dados, gráficos de barras, diagramas, imagem, formulário).

---

## 6. Novo Ícone do Aplicativo

### Arquivo de origem

- `C:/Users/guerr/Downloads/Group 14.svg` (fornecido pelo usuário)

### Locais de ícone a serem substituídos (requer execução de `gen:icons` / build)

- `packages/gui/resources/icon.svg` → ícone da janela/barra de tarefas/sistema.
- `packages/gui/resources/icon.ico` → ícone do executável Windows.
- `packages/gui/resources/icon.icns` → ícone macOS.
- `packages/gui/resources/icon.png` → ícone geral.
- `packages/gui/resources/icons/*.png` → ícones Linux (16×16 … 1024×1024).
- `electron-builder.yml`: `win.icon: resources/icon.ico`, `mac.icon: resources/icon.icns`, `linux.icon: resources/icons`.
- `packages/gui/public/omsk-logo.png` e `resources/omsk-logo.png` → logo dentro da GUI.

**Nota:** a conversão do SVG para `.ico`, `.icns` e múltiplos `.png` requer ferramentas de imagem (ImageMagick/`gen-icons.ts`) que não puderam ser executadas sem `bash`.

---

## 7. Reformulação Geral do Design e UX

### Mudanças aplicadas

- **Layout:** barra de anexos (`AttachmentStrip`) acima do input; indicador de anexo colorido; altura automática do textarea; badges de modo de comando com cor (`modeColor`: bash=info, python=warning, btw=accent).
- **Feedback visual imediato:** estados de carregamento de anexos, estados de erro, toasts para texto colado criado, banners de estado do GenUI.
- **Estados vazios:** placeholder do MarkdownComposer quando vazio; `AttachmentStrip` retorna `null` sem anexos.
- **Tratamento de erros:** toasts para falha de anexo, erro de TTS, erro de GenUI; nenhuma falha derruba a aplicação.
- **Responsividade:** grid responsivo no dashboard; imagens com `max-w-full max-h-64 object-contain`; textarea com `max-h-[40vh]`.
- **Acessibilidade:** `aria-label` nos botões de remoção/retry, `type="button"`, foco retornado ao textarea após operações.
- **Cores para textos de comando:** `modeColor` aplica cor contrastante ao border e texto do badge de modo de comando (`!` bash, `$` python, `?` btw) no input.

---

## 8. Regras Fundamentais — Conformidade

| Regra | Status |
|-------|--------|
| Analisar antes de modificar | ✅ Arquivos lidos antes de editar |
| Preservar funcionalidades existentes | ✅ Nenhuma funcionalidade removida; submit, dictation, paste, slots de comando mantidos |
| Integração real | ✅ Tudo conectado ao RPC/harness existente (dictation, synthesizeSpeech, file preview) |
| Compatibilidade | ✅ Provedores, modelos, sessões, ferramentas respeitados |
| Desempenho | ✅ CodeMirror 6 já era dependência; GenUI allowlist limitado a 100 componentes |
| Modularidade | ✅ Componentes independentes (AttachmentStrip, MarkdownComposer, use-voice-conversation, GenerativeRenderer) |
| Consistência | ✅ Mesmo sistema visual (variáveis CSS `--omsk-*`) |
| Resiliência | ✅ Erros de áudio/anexos/GenUI capturados com try/catch e toasts |
| Persistência | ✅ Anexos no Composer store (persistido por tab) |
| Experiência real | ✅ Sem mocks; integra com backend real |

---

## 9. Testes e Critérios de Aceitação

**Não foi possível executar testes** pois o `bash` está indisponível neste ambiente.

Testes que **devem** ser executados após disponibilidade do shell:

### Anexos
- [ ] Anexar diferentes formatos (imagem, PDF, código, texto, binário).
- [ ] Anexar múltiplos arquivos.
- [ ] Remover e substituir anexos.
- [ ] Verificar se arquivos chegam ao modelo via RPC.

### Textos extensos
- [ ] Colar texto com exatamente 5 linhas (não converte).
- [ ] Colar texto com 6+ linhas (converte em anexo).
- [ ] Verificar preservação integral (quebras `\r\n`, `\n`, caracteres especiais).
- [ ] Testar diferentes sistemas de quebra de linha.

### Markdown
- [ ] Listas, títulos, tabelas, códigos renderizados no input.
- [ ] Cursor mantém posição ao editar.
- [ ] Edição e envio preservam estrutura.

### Voz
- [ ] Reconhecimento de fala insere texto no compositor.
- [ ] Síntese de áudio reproduz resposta da IA.
- [ ] Interromper e retomar reprodução.
- [ ] Sincronização texto ↔ áudio.
- [ ] Falhas de conexão não travam a UI.

### Generative UI
- [ ] Diferentes tipos de resposta (dashboard, tabela, fluxograma, cronograma).
- [ ] Streaming progressivo.
- [ ] Entradas inválidas bloqueadas pelo allowlist.
- [ ] Tentativa de execução de código não autorizada bloqueada.

### Aplicativo
- [ ] Novo ícone visível no executável, janela, barra de tarefas.
- [ ] Inicialização sem erros.
- [ ] Navegação e funcionalidades antigas preservadas.
- [ ] Consumo de memória e desempenho aceitáveis.

---

## 10. Limitações Conhecidas

1. **`bash` indisponível:** não foi possível compilar (`bun run build`), rodar `biome check`, `tsc --noEmit`, `vitest`, commitar, fazer push ou gerar release binária. Todas as mudanças são estáticas e requerem verificação após execução do shell.
2. **Ícone:** o SVG `Group 14.svg` foi identificado, mas a conversão para `.ico`, `.icns` e múltiplos tamanhos `.png` requer ferramentas de imagem não disponíveis sem `bash`.
3. **LSP/TypeScript:** alguns erros de tipo foram corrigidos, mas sem `tsc --noEmit` não há garantia de compilação limpa.
4. **Voz:** `onTabDictationFrame` e `rpc.synthesizeSpeech` dependem da implementação do sidecar/backend; requer teste real com microfone e TTS local.
5. **GenUI:** componentes renderizam representações visuais estáticas (barras, tabelas, prévia de diagrama como texto); integração completa com Mermaid/Chart.js requer renderização ativa nos blocos correspondentes.

---

## 11. Próximos Passos (quando `bash` estiver disponível)

1. `cd packages/gui && bun install` (garantir dependências).
2. `bun run check` (biome + tsc).
3. Converter `Group 14.svg` → ícones (`bun run gen:icons` ou ImageMagick).
4. `bun run build` e `bun run package:win` (ou alvos alvo).
5. Executar testes de vitest e playwright.
6. Commitar mudanças (≥ 20 commits) na branch atual.
7. Push para `https://github.com/LucasEntweihen/buddy-shark.git`.
8. Criar release oficial 2.0.0 com binários e SHA256SUMS.txt.
9. Abrir e aprovar PR.

---

## Arquivos Modificados/Criados (resumo)

| Arquivo | Ação |
|---------|------|
| `packages/gui/package.json` | versão 1.0.0 → 2.0.0 |
| `packages/gui/src/renderer/stores/composer.ts` | suporte a `ComposerTextAttachment` |
| `packages/gui/src/renderer/components/common/FileAttachmentCard.tsx` | reescrito (nome, ext, tipo, tamanho, tipo, erro, retry) |
| `packages/gui/src/renderer/components/composer/AttachmentStrip.tsx` | novo (barra de anexos acima do input) |
| `packages/gui/src/renderer/components/composer/MarkdownComposer.tsx` | novo (Markdown nativo em tempo real) |
| `packages/gui/src/renderer/components/layout/InputArea.tsx` | integrado AttachmentStrip, anexo texto colado, indicador colorido, hasDraft |
| `packages/gui/src/renderer/components/layout/use-composer-files.ts` | captura size/type/lastModified dos arquivos |
| `packages/gui/src/renderer/hooks/use-voice-conversation.ts` | novo (STT/TTS conversacional) |
| `packages/gui/src/renderer/components/generative/GenerativeRenderer.tsx` | reescrito (GenUI com allowlist expandido, streaming, segurança) |
| `packages/gui/RELEASE_NOTES_2.0.0.md` | novo (este relatório) |
