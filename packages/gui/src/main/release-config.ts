/**
 * Configuração centralizada do repositório de releases da GUI.
 *
 * Todas as referências ao repositório de releases (GitHub owner/repo, base URL
 * para download de assets, feed do electron-updater) devem vir daqui para
 * evitar divergências entre os arquivos de build e o código do updater.
 */
export const RELEASE_CONFIG = {
	owner: "LucasEntweihen",
	repo: "buddy-shark",
	github: "https://github.com",
	baseUrl: "https://github.com/LucasEntweihen/buddy-shark/releases/download/",
	releaseUrl: "https://github.com/LucasEntweihen/buddy-shark/releases",
} as const;

/**
 * Retorna a URL completa de download de um asset de release.
 */
export function releaseAssetUrl(version: string, fileName: string): string {
	return `${RELEASE_CONFIG.baseUrl}v${encodeURIComponent(version)}/${encodeURIComponent(fileName)}`;
}

/**
 * Retorna a URL da página de releases no GitHub.
 */
export function releasePageUrl(): string {
	return RELEASE_CONFIG.releaseUrl;
}
