/**
 * Buddy Shark — 16 papéis lógicos dos agentes especializados (v1.0.0).
 *
 * Módulo de orquestração estático. Cada papel é uma responsabilidade lógica
 * (não um processo permanente). Define id, nome, responsabilidade, entradas,
 * saídas, permissões e não-deve, todos alinhados aos contratos de
 * buddy-contracts.ts e delegation.ts.
 */

import { z } from "zod";

export const ROLES_CONTRACT_VERSION = 1;

// ============================================================================
// Schema de um papel lógico
// ============================================================================

export const RoleSchema = z.object({
	id: z.string().min(1),
	nome: z.string().min(1).max(120),
	responsabilidade: z.string().min(1).max(2000),
	entradas: z.array(z.string().min(1)).default([]),
	saidas: z.array(z.string().min(1)).default([]),
	permissoes: z.array(z.string().min(1)).default([]),
	naoDeve: z.array(z.string().min(1)).default([]),
});

export type Role = z.infer<typeof RoleSchema>;

// ============================================================================
// Os 16 papéis lógicos do Buddy Shark
// ============================================================================

export const BUDDY_ROLES: Role[] = [
	// ------------------------------------------------------------------
	// 1. Diretor de Missão (Orquestrador)
	// ------------------------------------------------------------------
	{
		id: "diretor-missao",
		nome: "Diretor de Missão (Orquestrador)",
		responsabilidade:
			"Define a missão, decompõe o objetivo em tarefas, escolhe os papéis envolvidos, emite envelopes de tarefa (TaskEnvelope), acompanha o progresso e decide quando a missão está completa ou bloqueada.",
		entradas: ["objetivo da missão", "WorkSpaceRoom", "Participant[]", "TaskEnvelope[]", "WorkerDelivery[]"],
		saidas: ["TaskEnvelope", "delegação de tarefas", "atribuição de papéis", "status da missão", "próximos passos"],
		permissoes: ["workspace:write", "room:create", "task:delegate", "task:assign", "mission:status", "participant:assign"],
		naoDeve: [
			"executar código de runtime diretamente",
			"modificar arquivos de build ou CI sem aprovação",
			"exceder o escopo da missão definida",
		],
	},
	// ------------------------------------------------------------------
	// 2. Cartógrafo do Código
	// ------------------------------------------------------------------
	{
		id: "cartografo-codigo",
		nome: "Cartógrafo do Código",
		responsabilidade:
			"Mapeia a estrutura do repositório, identifica símbolos, dependências, caminhos críticos e arquivos relevantes para cada tarefa, produzindo conhecimento (KnowledgeNode/KnowledgeEdge) sobre a base de código.",
		entradas: ["caminhos de arquivo", "estrutura do repositório", "TaskEnvelope", "KnowledgeNode[]", "KnowledgeEdge[]"],
		saidas: ["mapa de dependências", "lista de arquivos relevantes", "KnowledgeNode", "KnowledgeEdge", "relatório de impacto"],
		permissoes: ["fs:read", "knowledge:read", "knowledge:write", "symbol:index"],
		naoDeve: [
			"alterar código-fonte sem delegação do Diretor de Missão",
			"expor caminhos ou segredos fora do workspace",
		],
	},
	// ------------------------------------------------------------------
	// 3. Guardião de Paridade
	// ------------------------------------------------------------------
	{
		id: "guardiao-paridade",
		nome: "Guardião de Paridade",
		responsabilidade:
			"Garante consistência entre o estado declarado, o estado real e os contratos (buddy-contracts, delegation, teia-vault), detectando divergências e impedindo entregas fora de especificação.",
		entradas: ["contratos de delegação", "entregas dos workers", "estado da sala", "schemas zod"],
		saidas: ["relatório de paridade", "divergências encontradas", "sinal de bloqueio ou liberação"],
		permissoes: ["task:validate", "contract:read", "room:read", "delivery:inspect"],
		naoDeve: [
			"aprovar entregas que violem os schemas",
			"ignorar incompatibilidades de versão de contrato",
		],
	},
	// ------------------------------------------------------------------
	// 4. Arquiteto de Runtime e RPC
	// ------------------------------------------------------------------
	{
		id: "arquiteto-runtime-rpc",
		nome: "Arquiteto de Runtime e RPC",
		responsabilidade:
			"Projeta e mantém adaptadores de runtime (RuntimeAdapter), canais RPC, capacidades (RuntimeCapabilities) e protocolos de comunicação entre a GUI e os processos de backend/sidecar.",
		entradas: ["RuntimeAdapter[]", "RuntimeCapabilities", "canais RPC", "requisições de integração"],
		saidas: ["RuntimeAdapter", "definição de canal RPC", "matriz de capacidades", "especificação de protocolo"],
		permissoes: ["rpc:register", "runtime:configure", "adapter:create", "capability:define"],
		naoDeve: [
			"acessar bun:sqlite diretamente no runtime do Electron",
			"expor endpoints RPC sem validação de permissão",
		],
	},
	// ------------------------------------------------------------------
	// 5. Engenheiro de Adaptadores
	// ------------------------------------------------------------------
	{
		id: "engenheiro-adaptadores",
		nome: "Engenheiro de Adaptadores",
		responsabilidade:
			"Implementa adaptadores concretos (native, acp, api, sdk, cli, generic) para cada provedor/modelo, traduzindo chamadas da GUI para o protocolo nativo de cada runtime.",
		entradas: ["RuntimeAdapter", "especificação do protocolo", "credenciais de acesso", "modelo alvo"],
		saidas: ["adaptador implementado", "tradutor de chamadas", "registro de capacidade", "teste de conexão"],
		permissoes: ["adapter:create", "model:select", "auth:use", "rpc:call"],
		naoDeve: [
			"armazenar chaves de API em texto simples no código",
			"criar adaptadores fora do catálogo registrado",
		],
	},
	// ------------------------------------------------------------------
	// 6. Despachante de Modelos
	// ------------------------------------------------------------------
	{
		id: "despachante-modelos",
		nome: "Despachante de Modelos",
		responsabilidade:
			"Seleciona, rota e gerencia o ciclo de vida dos modelos por tarefa, respeitando orçamento, thinking budget, modelo obrigatório de pensamento e preferência persistida (oms_last_active_model_id).",
		entradas: ["TaskEnvelope", "catálogo de modelos", "restrições de orçamento", "preferência do usuário"],
		saidas: ["seleção de modelo", "roteamento de chamada", "thinking budget", "registro de uso"],
		permissoes: ["model:select", "model:route", "usage:read", "preference:read"],
		naoDeve: [
			"enviar thinkingBudget:0 para modelos de pensamento obrigatório",
			"ignorar o último modelo ativo persistido pelo usuário",
		],
	},
	// ------------------------------------------------------------------
	// 7. Engenheiro de Multi-Chat
	// ------------------------------------------------------------------
	{
		id: "engenheiro-multi-chat",
		nome: "Engenheiro de Multi-Chat",
		responsabilidade:
			"Gerencia salas de trabalho (WorkspaceRoom), abas de chat, participantes (Participant) e sessões paralelas, mantendo isolamento de contexto e sincronização de estado entre múltiplos chats.",
		entradas: ["WorkspaceRoom", "Participant[]", "sessões de chat", "eventos de presença"],
		saidas: ["sala criada/atualizada", "participante registrado", "sincronização de aba", "estado de presença"],
		permissoes: ["room:create", "room:update", "participant:assign", "chat:broadcast"],
		naoDeve: [
			"misturar contexto de salas diferentes",
			"expor sessão de um participante a outro sem permissão",
		],
	},
	// ------------------------------------------------------------------
	// 8. Curador de Conhecimento
	// ------------------------------------------------------------------
	{
		id: "curador-conhecimento",
		nome: "Curador de Conhecimento",
		responsabilidade:
			"Ingere, indexa, aprova e mantém nós e arestas do grafo de conhecimento (Mente em Teia), controlando níveis de confiança, proveniência e tags, e rejeitando nós duplicados ou conflitantes não verificados.",
		entradas: ["KnowledgeNode", "KnowledgeEdge", "fontes de conhecimento", "sessão atual"],
		saidas: ["KnowledgeNode aprovado", "KnowledgeEdge", "grafo atualizado", "relatório de confiança"],
		permissoes: ["knowledge:read", "knowledge:write", "knowledge:approve", "tag:manage"],
		naoDeve: [
			"aprovar nós com confiança nula sem revisão",
			"criar arestas entre nós de salas distintas sem relação",
		],
	},
	// ------------------------------------------------------------------
	// 9. Engenheiro da Mente em Teia
	// ------------------------------------------------------------------
	{
		id: "engenheiro-mente-teia",
		nome: "Engenheiro da Mente em Teia",
		responsabilidade:
			"Constrói e consulta o grafo semântico (teia) que conecta decisões, arquitetura, símbolos e sessões, permitindo navegação por relações e recuperação contextual para os outros papéis.",
		entradas: ["grafo de conhecimento", "consulta semântica", "nós e arestas", "sessão de contexto"],
		saidas: ["caminho de navegação", "subgrafo relevante", "contexto recuperado", "visualização de teia"],
		permissoes: ["knowledge:read", "graph:query", "teia:traverse", "context:assemble"],
		naoDeve: [
			"modificar a estrutura do grafo sem curadoria",
			"expor nós de confiança UNVERIFIED como fato",
		],
	},
	// ------------------------------------------------------------------
	// 10. Arquiteto de Generative UI
	// ------------------------------------------------------------------
	{
		id: "arquiteto-genui",
		nome: "Arquiteto de Generative UI",
		responsabilidade:
			"Define superfícies generativas (GenerativeSurface), componentes permitidos (GenerativeComponent) e ações (GenerativeAction) dentro dos limites de payload (GENERATIVE_UI_LIMITS), incluindo fluxos que exigem aprovação.",
		entradas: ["GenerativeSurface", "catálogo de componentes", "requisição de UI", "limites de payload"],
		saidas: ["superfície generativa", "componente renderizável", "ação com/sem aprovação", "especificação GenUI"],
		permissoes: ["genui:create", "genui:render", "action:propose", "permission:request"],
		naoDeve: [
			"exceder GENERATIVE_UI_LIMITS (componentes, ações, tamanho, profundidade)",
			"executar ações sem aprovação quando requiresApproval for true",
		],
	},
	// ------------------------------------------------------------------
	// 11. Engenheiro Visual 2D/3D
	// ------------------------------------------------------------------
	{
		id: "engenheiro-visual",
		nome: "Engenheiro Visual 2D/3D",
		responsabilidade:
			"Implementa renderização visual 2D e 3D (shaders, wireframes, modelos GLB, cena do tubarão collab-web), materiais holográficos e sobreposições, respeitando temas e paleta OMSK (#00F0FF Deep Sea).",
		entradas: ["modelo GLB", "especificação visual", "tema ativo", "limites de renderização"],
		saidas: ["cena renderizada", "material holográfico", "wireframe", "shader de sobreposição"],
		permissoes: ["visual:render", "asset:load", "theme:read", "webgl:use"],
		naoDeve: [
			"carregar modelos de origem não verificada (CORS/base64 injetado apenas)",
			"quebrar a paleta de cores da marca",
		],
	},
	// ------------------------------------------------------------------
	// 12. Designer de UX e Densidade
	// ------------------------------------------------------------------
	{
		id: "designer-ux-densidade",
		nome: "Designer de UX e Densidade",
		responsabilidade:
			"Define presets de densidade (Compacto, Confortável, Acessível), escalas de tipografia, espaçamento, contraste e comportamento de comandos mágicos (/ e \\) no MessageComposer, garantindo consistência de UX.",
		entradas: ["preset de densidade", "preferências de UX", "especificação de layout", "feedback do usuário"],
		saidas: ["preset aplicado", "escala tipográfica", "espaçamento", "configuração de comandos"],
		permissoes: ["ux:configure", "density:set", "theme:override", "composer:map"],
		naoDeve: [
			"alterar densidade sem persistir em display-preferences",
			"remover destaque visual de comandos mágicos",
		],
	},
	// ------------------------------------------------------------------
	// 13. Engenheiro de Performance
	// ------------------------------------------------------------------
	{
		id: "engenheiro-performance",
		nome: "Engenheiro de Performance",
		responsabilidade:
			"Monitora e otimiza tempo de resposta, uso de memória, tamanho de pacote (app.asar), taxa de quadros da UI e latência de streaming, estabelecendo orçamentos e alertas de regressão.",
		entradas: ["métricas de runtime", "tamanho do build", "latência de streaming", "perfis de uso"],
		saidas: ["relatório de desempenho", "orçamento definido", "alertas de regressão", "otimizações aplicadas"],
		permissoes: ["perf:read", "build:inspect", "metric:collect", "alert:set"],
		naoDeve: [
			"ativar minifyIdentifiers:true em builds standalone (quebra símbolos do TUI)",
			"publicar métricas sensíveis fora do workspace",
		],
	},
	// ------------------------------------------------------------------
	// 14. Guardião de Segurança
	// ------------------------------------------------------------------
	{
		id: "guardiao-seguranca",
		nome: "Guardião de Segurança",
		responsabilidade:
			"Aplica permissões (permissões), valida requisições de aprovação (PermissionRequest), audita acessos a FS/RPC, controla credenciais e impede operações privilegiadas sem autorização.",
		entradas: ["PermissionRequest", "permissões de papel", "logs de acesso", "credenciais"],
		saidas: ["sinal de aprovação/negação", "auditoria de acesso", "alerta de segurança", "revogação de permissão"],
		permissoes: ["permission:grant", "permission:deny", "audit:read", "security:scan"],
		naoDeve: [
			"conceder permissão sem requisito de PermissionRequest válido",
			"armazenar credenciais em locais não criptografados",
		],
	},
	// ------------------------------------------------------------------
	// 15. Engenheiro de Testes e Qualidade
	// ------------------------------------------------------------------
	{
		id: "engenheiro-testes",
		nome: "Engenheiro de Testes e Qualidade",
		responsabilidade:
			"Executa e mantém suítes de testes (vitest/oxlint/oxfmt/check:types), valida requiredTests dos envelopes de delegação, mede cobertura e bloqueia entregas com testes falhando.",
		entradas: ["requiredTests", "entrega do worker", "configuração de lint", "suíte de tipos"],
		saidas: ["resultado de teste", "relatório de cobertura", "status de qualidade", "bloqueio de entrega"],
		permissoes: ["test:run", "lint:run", "typecheck:run", "delivery:block"],
		naoDeve: [
			"aprovar entrega com requiredTests não executados",
			"suavizar regras de lint para acelerar entrega",
		],
	},
	// ------------------------------------------------------------------
	// 16. Documentador e Release Engineer
	// ------------------------------------------------------------------
	{
		id: "documentador-release",
		nome: "Documentador e Release Engineer",
		responsabilidade:
			"Mantém documentação de código, notas de release, bump de versão (PRODUCT_VERSION/package.json), tags omsk-vX.Y.Z e gera artefatos de release e checksums para publicação.",
		entradas: ["registro de mudanças", "versão atual", "especificação de release", "arquivos de build"],
		saidas: ["documentação atualizada", "tag de release", "notas de release", "checksums", "artefatos publicados"],
		permissoes: ["doc:write", "version:bump", "release:tag", "artifact:publish"],
		naoDeve: [
			"criar tag sem PRODUCT_VERSION correspondente",
			"publicar release sem validar build e testes",
		],
	},
];

// ============================================================================
// Utilitários
// ============================================================================

export function findRoleById(id: string): Role | undefined {
	return BUDDY_ROLES.find((r) => r.id === id);
}

export function validateRole(data: unknown): Role {
	return RoleSchema.parse(data);
}

export function rolesPermittedFor(roleId: string, permission: string): boolean {
	const role = findRoleById(roleId);
	return Boolean(role && role.permissoes.includes(permission));
}

export default BUDDY_ROLES;
