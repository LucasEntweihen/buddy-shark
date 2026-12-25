# ADR-008 — Baseline de desempenho (Fase C)

**Status:** aceito  
**Data:** 2026-12-25  
**Autor:** equipe de agentes (buddy-shark)

## Contexto

A auditoria de 2026-12-25 revalidou que `check:types` falhava e que não havia baseline de desempenho mensurado. A Fase C do plano de reconstrução exige medir cenários reais no host Electron antes de qualquer decisão sobre migração para Tauri.

## Decisão

Medir cold start do host Electron com `performance.now()` do processo main até a primeira janela do renderer ficar visível. Coletar 4 amostras (plano pede ≥3) no mesmo hardware, alternando ordem para evitar viés de cache. Não medir sidecar real porque o binário bundled `buddyshark.exe` não está disponível neste checkout (bloqueador documentado na auditoria; recompilação bloqueada por subpaths de `@oh-my-pi/*` e symlinks no Windows sem admin).

## Métricas medidas

| Estatística | Valor (ms) |
|---|---|
| amostras | 4 |
| média | 2016.51 |
| p50 | 2271.82 |
| p95 | 2404.58 |
| p99 | 2404.58 |
| mínimo | 1453.76 |
| máximo | 2404.58 |

**Gate de regressão:** p99 × 1,30 = **3125.96 ms**. Qualquer run de cold start acima desse valor regressa o baseline.

## Ambiente

- Plataforma: win32 x64, Windows 10.0.26300
- CPU: 12 cores, RAM total: 15.71 GB
- Node: v26.3.0, Bun: 1.4.5, Electron: 36.9.5
- Hostname: LucasNote

## Limitações (declaradas)

1. **Sem sidecar real:** o bundled `buddyshark.exe` não está disponível; o transcript não renderiza. A medição é do HOST, não do sidecar.
2. **Sem CPU/RAM/IO por processo:** não houve medição de consumo por processo (gui-runtime.jsonl não foi instrumentado neste run).
3. **Sem teste de instalador Windows:** não há artefato de instalação exercitado.
4. **Um único cenário:** apenas cold start. first-token, streaming, troca de abas, 5k/20k/50k mensagens ainda não foram mensurados com sidecar real.
5. **Erro pré-existente:** `scheduler:validate Invalid task draft` aparece no renderer (não introduzido por esta mudança).

## Artefato

`test-results/baseline-cold-start.json` — JSON completo com amostras, estatísticas e gate.

## Próximo passo

Disponibilizar o sidecar real (ou um fixture que produza transcript válido) para estender o baseline para first token, streaming e consumo por processo, conforme Fase C do plano.
