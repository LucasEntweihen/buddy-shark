/**
 * GitHub release updates with two macOS installation paths:
 *
 * - certificate-signed builds keep electron-updater/Squirrel's staged ZIP
 *   replacement flow;
 * - ad-hoc-signed builds download the architecture-matched DMG, verify its
 *   release-metadata SHA-512, and hand replacement to Finder.
 *
 * Downloads remain user-initiated and report progress through one shared
 * renderer state machine. An interrupted transfer keeps its `.partial` and
 * continues from that offset on the next attempt.
 */

import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { app, BrowserWindow, ipcMain, Notification, net, shell } from "electron";
import type { UpdateInfo } from "electron-updater";
import pkg from "electron-updater";
import type { UpdateInstallMode, UpdateStatus } from "../shared/ipc-types";
import { IPC_COMMANDS, IPC_EVENTS } from "../shared/ipc-types";
import { mainT } from "./i18n";
import { releaseAssetUrl } from "./release-config";
import {
	hasStableMacSigningIdentity,
	installerPartialPath,
	type MacInstallerArchitecture,
	type MacInstallerAsset,
	planInstallerTransfer,
	selectMacInstaller,
	settleIncompleteUpdateCheck,
	sha512FileBase64,
	sweepInstallerPartials,
} from "./updater-state";

const { autoUpdater } = pkg;

const DEFAULT_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000; // 4 hours
function checkIntervalMs(): number {
	const env = process.env.BUDDY_UPDATE_INTERVAL_MS || process.env.BUDDY_UPDATE_INTERVAL_MS;
	if (env) {
		const parsed = Number.parseInt(env, 10);
		if (Number.isFinite(parsed) && parsed > 60_000) return parsed; // min 1 minuto
	}
	return DEFAULT_CHECK_INTERVAL_MS;
}
const PROGRESS_INTERVAL_MS = 100;

function proxyOptions(): Record<string, string> | undefined {
	const proxy = process.env.HTTP_PROXY || process.env.HTTPS_PROXY || process.env.http_proxy || process.env.https_proxy;
	if (!proxy) return undefined;
	return { proxy };
}

/**
 * App version for the updates row. `app.getVersion()` reads the HOST
 * package.json — the Electron binary's own when unpacked (dev shows
 * "36.9.5"), so dev resolves the project's package.json from the bundle
 * location instead. Packaged builds keep app.getVersion().
 */
export function appVersion(): string {
	if (app.isPackaged) return app.getVersion();
	try {
		// out/main/index.js → ../../package.json (dev bundle layout).
		const raw = fs.readFileSync(path.join(__dirname, "../../package.json"), "utf8");
		const parsed: unknown = JSON.parse(raw);
		if (parsed && typeof parsed === "object" && "version" in parsed && typeof parsed.version === "string") {
			return parsed.version;
		}
	} catch {}
	return app.getVersion();
}

/** Current status, replayed to any window that asks (renderer boot/refresh). */
let current: UpdateStatus = { state: "idle" };
let installMode: UpdateInstallMode = "automatic";
let activeUpdate: UpdateInfo | undefined;
let manualInstaller: MacInstallerAsset | undefined;
let downloadedInstallerPath: string | undefined;

function detectInstallMode(): UpdateInstallMode {
	if (process.platform !== "darwin") return "automatic";

	// Test seam for unpackaged preview builds; never overrides a release bundle.
	if (!app.isPackaged) {
		const override = process.env.BUDDY_DEV_UPDATE_MODE || process.env.BUDDY_DEV_UPDATE_MODE;
		if (override === "automatic" || override === "manual") return override;
	}

	const result = spawnSync("/usr/bin/codesign", ["-dv", "--verbose=4", process.execPath], {
		encoding: "utf8",
	});
	if (result.status !== 0) return "manual";
	return hasStableMacSigningIdentity(`${result.stdout}${result.stderr}`) ? "automatic" : "manual";
}

function availableDownloadPath(fileName: string): string {
	const downloadsDirectory = app.getPath("downloads");
	const extension = path.extname(fileName);
	const stem = path.basename(fileName, extension);
	let candidate = path.join(downloadsDirectory, fileName);
	for (let suffix = 2; fs.existsSync(candidate); suffix += 1) {
		candidate = path.join(downloadsDirectory, `${stem} (${suffix})${extension}`);
	}
	return candidate;
}

async function fileSize(filePath: string): Promise<number> {
	try {
		return (await fs.promises.stat(filePath)).size;
	} catch {
		return 0;
	}
}

async function openManualInstaller(filePath: string): Promise<void> {
	shell.showItemInFolder(filePath);
	const openError = await shell.openPath(filePath);
	if (openError) throw new Error(mainT("updates.openInstallerFailed"));
}

async function downloadManualInstaller(version: string, asset: MacInstallerAsset): Promise<void> {
	const destinationPath = availableDownloadPath(asset.name);
	const partialPath = installerPartialPath(destinationPath);
	const assetUrl = releaseAssetUrl(version, asset.name);
	// Partials of releases this one superseded can never be continued.
	await sweepInstallerPartials(path.dirname(partialPath), partialPath);

	let existing = await fileSize(partialPath);
	if (asset.size !== undefined && existing > asset.size) {
		await fs.promises.rm(partialPath, { force: true });
		existing = 0;
	}
	const response = await net.fetch(assetUrl, { headers: { range: `bytes=${existing}-` }, ...proxyOptions() });
	const plan = planInstallerTransfer(existing, {
		status: response.status,
		contentRange: response.headers.get("content-range") ?? undefined,
	});
	if (!response.ok || !response.body) {
		// A 416 means the offset is past the release's bytes, so the partial could
		// never complete; everything else leaves it for the next attempt.
		if (response.status === 416) await fs.promises.rm(partialPath, { force: true });
		throw new Error(`${mainT("updates.downloadFailed")} (${response.status})`);
	}

	const contentLength = Number(response.headers.get("content-length"));
	const total = asset.size ?? (Number.isFinite(contentLength) ? contentLength + plan.offset : 0);
	const startedAt = performance.now();
	let transferred = plan.offset;
	let lastProgressAt = 0;
	const file = await fs.promises.open(partialPath, plan.append ? "a" : "w");

	try {
		const reader = response.body.getReader();
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			let offset = 0;
			while (offset < value.byteLength) {
				const { bytesWritten } = await file.write(value, offset, value.byteLength - offset);
				offset += bytesWritten;
			}
			transferred += value.byteLength;
			const now = performance.now();
			if (now - lastProgressAt >= PROGRESS_INTERVAL_MS || (total > 0 && transferred === total)) {
				const elapsedSeconds = Math.max((now - startedAt) / 1000, 0.001);
				broadcast({
					state: "downloading",
					version,
					mode: "manual",
					percent: total > 0 ? Math.min(100, Math.round((transferred / total) * 100)) : 0,
					bytesPerSecond: Math.round(transferred / elapsedSeconds),
					transferred,
					total,
				});
				lastProgressAt = now;
			}
		}
		await file.sync();
	} finally {
		// Bytes already written stay: an interrupted transfer resumes from here.
		await file.close();
	}

	if ((await sha512FileBase64(partialPath)) !== asset.sha512) {
		await fs.promises.rm(partialPath, { force: true });
		throw new Error(mainT("updates.hashMismatch"));
	}

	await fs.promises.rename(partialPath, destinationPath);
	downloadedInstallerPath = destinationPath;
	await openManualInstaller(destinationPath);
	broadcast({ state: "downloaded", version, mode: "manual" });
}

function broadcast(status: UpdateStatus): void {
	current = status;
	for (const win of BrowserWindow.getAllWindows()) {
		win.webContents.send(IPC_EVENTS.UPDATER_STATUS, status);
	}
}

/** Release-notes excerpt for the banner; updater carries HTML/markdown-ish notes. */
function notesOf(info: { releaseNotes?: unknown }): string | undefined {
	const notes = info.releaseNotes;
	if (typeof notes === "string") return notes.slice(0, 500);
	if (Array.isArray(notes)) {
		const first = notes[0] as { note?: string } | undefined;
		return first?.note?.slice(0, 500);
	}
	return undefined;
}

export function setupUpdater(): void {
	if (process.env.OMP_DISABLE_AUTO_UPDATE === "1") {
		// Auto-update desabilitado via variavel de ambiente.
		// Útil para ambientes corporativos, kiosks ou testes offline.
		return;
	}
	installMode = detectInstallMode();
	// Installs interrupted by older builds keyed the partial by process id, which
	// nothing could ever continue — those orphans are the only debris a startup
	// sweep can identify for sure.
	if (process.platform === "darwin") void sweepInstallerPartials(app.getPath("downloads"));
	// 100% automático: baixar e instalar sozinho (não exige ação do usuário).
	// Windows e Linux usam installMode === "automatic" (detectInstallMode);
	// apenas macOS ad-hoc pode cair em "manual".
	autoUpdater.autoDownload = true;
	autoUpdater.autoInstallOnAppQuit = installMode === "automatic";
	// Dev/preview verification gate: electron-updater skips unpackaged apps
	// unless forced. Pair with BUDDY_DEV_UPDATE_MODE=manual (or BUDDY_DEV_UPDATE_MODE=manual) to exercise the DMG path.
	if (process.env.BUDDY_DEV_UPDATE_CHECK === "1" || process.env.BUDDY_DEV_UPDATE_CHECK === "1") {
		autoUpdater.forceDevUpdateConfig = true;
	}

	autoUpdater.on("checking-for-update", () => {
		console.log("[updater] checking-for-update");
		broadcast({ state: "checking" });
	});
	autoUpdater.on("update-available", info => {
		console.log(`[updater] update-available v${info.version}`);
		// Notificacao nativa do Windows quando uma nova versao esta disponivel.
		if (process.platform === "win32") {
			try {
				new Notification({
					title: "Buddy Shark — Nova versão disponível",
					body: `Versão ${info.version} baixada e será instalada automaticamente na próxima saída.`,
					silent: true,
				}).show();
			} catch {
				// Notificacao nao suportada: ignora silenciosamente.
			}
		}
		activeUpdate = info;
		manualInstaller = undefined;
		downloadedInstallerPath = undefined;
		if (installMode === "manual") {
			const architecture: MacInstallerArchitecture | undefined =
				process.arch === "arm64" ? "arm64" : process.arch === "x64" ? "x64" : undefined;
			if (!architecture) {
				console.error("[updater] unsupported architecture");
				broadcast({ state: "error", message: mainT("updates.unsupportedArchitecture") });
				return;
			}
			manualInstaller = selectMacInstaller(info.files, info.version, architecture);
			if (!manualInstaller) {
				console.error("[updater] installer missing");
				broadcast({ state: "error", message: mainT("updates.installerMissing") });
				return;
			}
		}
		broadcast({ state: "available", version: info.version, notes: notesOf(info), mode: installMode });
	});
	autoUpdater.on("update-not-available", () => {
		console.log(`[updater] update-not-available v${appVersion()}`);
		broadcast({ state: "not-available", version: appVersion() });
	});
	autoUpdater.on("download-progress", progress => {
		if (installMode !== "automatic") return;
		broadcast({
			state: "downloading",
			version: activeUpdate?.version ?? appVersion(),
			mode: "automatic",
			percent: Math.round(progress.percent),
			bytesPerSecond: progress.bytesPerSecond,
			transferred: progress.transferred,
			total: progress.total,
		});
	});
	autoUpdater.on("update-downloaded", info => {
		console.log(`[updater] update-downloaded v${info.version}`);
		broadcast({ state: "downloaded", version: info.version, mode: "automatic" });
		if (process.platform === "win32") {
			try {
				new Notification({
					title: "Buddy Shark — Atualização pronta",
					body: `Versão ${info.version} baixada e será instalada automaticamente na próxima saída.`,
					silent: true,
				}).show();
			} catch {
				// Notificacao nao suportada: ignora silenciosamente.
			}
		}
		if (installMode === "automatic") {
			// Instala na próxima saída do app (autoInstallOnAppQuit já está true).
			void autoUpdater.quitAndInstall();
		}
	});
	autoUpdater.on("error", error => {
		console.error(`[updater] error: ${error.message}`);
		// Passive poll failures remain unobtrusive. Explicit IPC actions catch
		// and rebroadcast the same failure as user-visible.
		broadcast({ state: "error", message: error.message, showInBanner: false });
	});

	ipcMain.handle(IPC_COMMANDS.UPDATER_CHECK, async () => {
		broadcast({ state: "checking" });
		try {
			await autoUpdater.checkForUpdates();
			const settled = settleIncompleteUpdateCheck(current, true, mainT("updates.noResult"));
			if (settled !== current) broadcast(settled);
		} catch (error) {
			broadcast({
				state: "error",
				message: error instanceof Error ? error.message : String(error),
				showInBanner: true,
			});
		}
		return current;
	});
	ipcMain.handle(IPC_COMMANDS.UPDATER_DOWNLOAD, async () => {
		if (current.state !== "available") return current;
		try {
			if (current.mode === "manual") {
				if (!manualInstaller) throw new Error(mainT("updates.installerMissing"));
				broadcast({
					state: "downloading",
					version: current.version,
					mode: "manual",
					percent: 0,
					bytesPerSecond: 0,
					transferred: 0,
					total: manualInstaller.size ?? 0,
				});
				await downloadManualInstaller(activeUpdate?.version ?? current.version, manualInstaller);
			} else {
				await autoUpdater.downloadUpdate();
			}
		} catch (error) {
			broadcast({
				state: "error",
				message: error instanceof Error ? error.message : String(error),
				showInBanner: true,
			});
		}
		return current;
	});
	ipcMain.handle(IPC_COMMANDS.UPDATER_APPLY, async () => {
		if (current.state !== "downloaded") return;
		if (current.mode === "manual") {
			if (!downloadedInstallerPath) {
				broadcast({ state: "error", message: mainT("updates.installerMissing"), showInBanner: true });
				return;
			}
			try {
				await openManualInstaller(downloadedInstallerPath);
			} catch (error) {
				broadcast({
					state: "error",
					message: error instanceof Error ? error.message : String(error),
					showInBanner: true,
				});
			}
			return;
		}
		autoUpdater.quitAndInstall();
	});
	ipcMain.handle(IPC_COMMANDS.UPDATER_GET_STATUS, () => current);
	ipcMain.handle(IPC_COMMANDS.UPDATER_VERSION, () => appVersion());

	let updateCheckFailures = 0;
	const MAX_UPDATE_CHECK_FAILURES = 5;

	function scheduleNextCheck(delayMs: number): void {
		setTimeout(() => {
			autoUpdater
				.checkForUpdates()
				.then(() => {
					updateCheckFailures = 0;
					const settled = settleIncompleteUpdateCheck(current, false);
					if (settled !== current) broadcast(settled);
				})
				.catch(() => {
					updateCheckFailures += 1;
					if (updateCheckFailures < MAX_UPDATE_CHECK_FAILURES) {
						scheduleNextCheck(checkIntervalMs());
					}
					// After max failures, go idle to avoid a hot loop on a broken
					// network. The user can always trigger a manual check.
				});
		}, delayMs);
	}

	// First check once the app settles; then every 4h with backoff on failure.
	setTimeout(() => {
		autoUpdater
			.checkForUpdates()
			.then(() => {
				updateCheckFailures = 0;
				const settled = settleIncompleteUpdateCheck(current, false);
				if (settled !== current) broadcast(settled);
			})
			.catch(() => broadcast({ state: "idle" }));
	}, 3000);
	scheduleNextCheck(checkIntervalMs());
}
