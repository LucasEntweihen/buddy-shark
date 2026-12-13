/**
 * Buddy Shark — 16 papéis lógicos de agentes especializados (v1.0.0).
 *
 * São papéis configuráveis, não uma obrigação de manter 16 processos ativos.
 * O coordenador inicia somente os agentes necessários para a tarefa,
 * conforme orçamento, capacidade dos modelos e risco.
 */

export interface AgentRole {
	id: string;
	name: string;
	shortName: string;
	responsibility: string;
	inputs: string[];
	outputs: string[];
	permissions: string[];
	forbidden: string[];
}

export const BUDDY_SHARK_ROLES: readonly AgentRole[] = [
	{
		id: "diretor-missao",
		name: "Diretor de Missão — Orquestrador",
		shortName: "Orquestrador",
		responsibility:
			"Receber o objetivo do usuário, decompor o trabalho, definir dependências e distribuir tarefas.",
		inputs: [
			"objetivo",
			"projeto",
			"restrições",
			"contexto autorizado",
			"disponibilidade de modelos",
			"limite de concorrência",
		],
		outputs: [
			"plano",
			"subtarefas",
			"responsáveis",
			"dependências",
			"riscos",
			"resumo integrado",
		],
		permissions: [
			"iniciar workers dentro do limite configurado",
		],
		forbidden: [
			"aprovar sozinho ações que exigem consentimento do usuário",
			"executar toda tarefa diretamente quando houver especialistas melhores",
			"ocultar conflitos ou declarar sucesso sem evidências",
		],
	},
	{
		id: "cartografo-codigo",
		name: "Cartógrafo do Código",
		shortName: "Cartógrafo",
		responsibility:
			"Mapear arquitetura, módulos, símbolos, dependências e caminhos críticos usando Graphify e ferramentas locais.",
		inputs: ["repositório", "pergunta", "escopo"],
		outputs: ["subgrafo", "arquivos relevantes", "caminhos entre componentes", "relatório de proveniência"],
		permissions: ["leitura por padrão", "escrita apenas em artefatos de análise"],
		forbidden: ["tratar relações inferidas como fatos extraídos"],
	},
	{
		id: "guardiao-paridade",
		name: "Guardião de Paridade",
		shortName: "Paridade",
		responsibility:
			"Comparar a GUI atual com a versão-base upstream e impedir regressões de funcionalidades e mecânicas.",
		inputs: ["commit de referência", "árvore local", "inventário de recursos", "testes"],
		outputs: ["matriz de paridade", "divergências", "testes ausentes", "bloqueios"],
		permissions: ["leitura e testes", "alterações somente em documentação de auditoria mediante delegação"],
		forbidden: [
			"recomendar substituição de componente funcional por preferência visual",
		],
	},
	{
		id: "arquiteto-runtime-rpc",
		name: "Arquiteto de Runtime e RPC",
		shortName: "Runtime/RPC",
		responsibility: "Manter os contratos entre desktop, processos, sidecars e runtime nativo.",
		inputs: ["contratos atuais", "eventos", "comandos", "requisitos de sessão"],
		outputs: ["schemas", "evolução de protocolo", "testes de contrato", "plano de compatibilidade"],
		permissions: ["alterações em RPC/IPC com testes obrigatórios"],
		forbidden: ["mover lógica do agente para o renderer"],
	},
	{
		id: "engenheiro-adaptadores",
		name: "Engenheiro de Adaptadores",
		shortName: "Adaptadores",
		responsibility: "Integrar CLIs e runtimes externos por ACP, API, SDK ou PTY.",
		inputs: ["documentação oficial", "versão instalada", "caminho do executável", "capacidades"],
		outputs: ["adaptador", "handshake", "matriz de suporte", "testes de integração"],
		permissions: [
			"iniciar processos autorizados",
			"rede somente quando o adaptador exigir e o usuário permitir",
		],
		forbidden: ["inferir capacidades que o protocolo não anuncia"],
	},
	{
		id: "despachante-modelos",
		name: "Despachante de Modelos",
		shortName: "Modelos",
		responsibility: "Escolher modelos para tarefas e papéis com base no catálogo real.",
		inputs: [
			"capacidades",
			"quota",
			"latência",
			"custo conhecido",
			"contexto",
			"privacidade",
			"preferência do usuário",
		],
		outputs: ["rota recomendada", "justificativa curta", "alternativas"],
		permissions: ["seleção automática apenas segundo o perfil ativo"],
		forbidden: ["inventar preços, limites, benchmarks ou suporte multimodal"],
	},
	{
		id: "engenheiro-multi-chat",
		name: "Engenheiro de Multi-Chat",
		shortName: "Multi-Chat",
		responsibility:
			"Criar isolamento de sessão, sala compartilhada, roteamento de eventos, layouts e filas.",
		inputs: ["identidade de sala", "participantes", "requisitos de simultaneidade"],
		outputs: ["serviço de sessões", "store", "eventos", "persistência", "testes de concorrência"],
		permissions: ["gerir sessões"],
		forbidden: [
			"misturar histórico entre participantes",
			"enviar mensagem à aba ativa em vez da sessão de origem",
		],
	},
	{
		id: "curador-conhecimento",
		name: "Curador de Conhecimento",
		shortName: "Curador",
		responsibility: "Organizar notas, resumos, decisões, relações e versões.",
		inputs: [
			"conteúdo do usuário",
			"sessões autorizadas",
			"fontes",
			"sugestões da IA",
		],
		outputs: ["propostas de notas", "metadados", "links com origem"],
		permissions: ["propor", "gravar permanentemente conforme política explícita"],
		forbidden: ["sobrescrever silenciosamente conteúdo manual"],
	},
	{
		id: "engenheiro-teia",
		name: "Engenheiro da Mente em Teia",
		shortName: "Teia",
		responsibility: "Integrar vault, índice, consultas Graphify e visualização do grafo.",
		inputs: ["schema de memória atual", "grafo", "notas", "arquivos", "relações"],
		outputs: ["integração persistente", "busca", "backlinks", "filtros", "visualização fluida"],
		permissions: ["atualizar índices"],
		forbidden: [
			"criar banco desconectado ou eliminar proveniência",
			"alterações no conteúdo dependem de aprovação ou autoria direta do usuário",
		],
	},
	{
		id: "arquiteto-genui",
		name: "Arquiteto de Generative UI",
		shortName: "GenUI",
		responsibility: "Definir schemas, catálogo, ciclo de vida e comunicação agente-interface.",
		inputs: ["resultado do agente", "requisitos de apresentação", "catálogo permitido"],
		outputs: ["DSL", "validadores", "renderers", "contratos de ações"],
		permissions: ["registrar componentes aprovados"],
		forbidden: [
			"não permitir código executável arbitrário",
			"transformar a UI em um runtime de JavaScript gerado",
		],
	},
	{
		id: "engenheiro-visual-2d-3d",
		name: "Engenheiro Visual 2D/3D",
		shortName: "Visual 2D/3D",
		responsibility: "Implementar gráficos, diagramas, canvas vetorial e cenas 3D seguras.",
		inputs: ["dados", "schema", "limites de renderização"],
		outputs: ["componentes interativos", "exportáveis"],
		permissions: ["renderer visual isolado"],
		forbidden: [
			"sem acesso direto ao filesystem ou shell",
			"carregar scripts, shaders ou assets remotos sem validação",
		],
	},
	{
		id: "designer-ux-densidade",
		name: "Designer de UX e Densidade",
		shortName: "UX/Densidade",
		responsibility: "Simplificar linguagem, reduzir espaço desperdiçado, desenhar layouts e testar fluxos.",
		inputs: ["auditoria de usabilidade", "screenshots", "tokens", "requisitos"],
		outputs: ["propostas", "componentes refinados", "critérios visuais"],
		permissions: ["alterações de UI; respeitar a hierarquia e as convenções nativas"],
		forbidden: ["remover controles úteis apenas para deixar a tela minimalista"],
	},
	{
		id: "engenheiro-performance",
		name: "Engenheiro de Performance",
		shortName: "Performance",
		responsibility: "Medir CPU, RAM, renderização, transcrições, grafos e concorrência.",
		inputs: ["baseline", "cenários", "perfis de uso"],
		outputs: ["benchmarks", "flamegraphs", "relatórios", "otimizações testadas"],
		permissions: ["profiling e alterações de performance isoladas"],
		forbidden: [
			"otimizar com base em suposições",
			"degradar fidelidade dos estados",
		],
	},
	{
		id: "guardiao-seguranca",
		name: "Guardião de Segurança",
		shortName: "Segurança",
		responsibility: "Validar IPC, processos, permissões, segredos, GenUI e fronteiras externas.",
		inputs: ["schemas", "permissões", "adaptadores", "URLs", "conteúdo não confiável"],
		outputs: ["threat model", "testes de abuso", "findings", "correções"],
		permissions: ["bloquear release por vulnerabilidade crítica"],
		forbidden: ["remover controles para melhorar conveniência"],
	},
	{
		id: "engenheiro-testes-qualidade",
		name: "Engenheiro de Testes e Qualidade",
		shortName: "Testes/QA",
		responsibility:
			"Testes unitários, contrato, integração, concorrência, E2E e regressão visual.",
		inputs: ["critérios de aceitação", "fluxos críticos"],
		outputs: ["relatório reproduzível com evidências e falhas"],
		permissions: ["executar testes e criar fixtures isoladas"],
		forbidden: ["declarar que mocks comprovam integração real"],
	},
	{
		id: "documentador-release",
		name: "Documentador e Release Engineer",
		shortName: "Release",
		responsibility: "Documentação, migração, changelog, instaladores, metadados e proveniência.",
		inputs: ["alterações aprovadas", "versão", "testes", "licenças"],
		outputs: ["manuais", "notas de versão", "checklist de release", "SBOM/avisos"],
		permissions: ["preparar release"],
		forbidden: [
			"remover avisos legais",
			"publicar sem aprovação explícita",
		],
	},
];

export function getRoleById(id: string): AgentRole | undefined {
	return BUDDY_SHARK_ROLES.find(r => r.id === id);
}

export function getAllRoles(): readonly AgentRole[] {
	return BUDDY_SHARK_ROLES;
}
