import {
	File,
	Image,
	FileText,
	Code,
	X,
	Loader2,
	AlertCircle,
	Play,
} from "lucide-react";
import { useCallback } from "react";
import { useT } from "../../lib/i18n";
import { cx } from "../../lib/format";

const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".avif"]);
const CODE_EXTENSIONS = new Set([
	".ts",
	".tsx",
	".js",
	".jsx",
	".mjs",
	".cjs",
	".py",
	".go",
	".rs",
	".java",
	".kt",
	".swift",
	".c",
	".cpp",
	".h",
	".hpp",
	".cs",
	".rb",
	".php",
	".sh",
	".bash",
	".zsh",
	".fish",
	".ps1",
	".lua",
	".r",
	".dart",
	".scala",
	".clj",
	".hs",
	".ml",
	".fs",
	".ex",
	".exs",
	".erl",
	".pl",
	".toml",
	".yaml",
	".yml",
	".json",
	".jsonc",
	".xml",
	".html",
	".css",
	".scss",
	".sass",
	".less",
	".md",
	".markdown",
	".txt",
	".log",
	".ini",
	".cfg",
	".conf",
	".env",
	".gitignore",
	".dockerfile",
	".sql",
	".graphql",
	".proto",
]);

const PDF_EXTENSIONS = new Set([".pdf"]);

interface FileAttachmentCardProps {
	name?: string;
	path?: string;
	mention?: string;
	size?: number;
	lastModified?: number;
	type?: string;
	onRemove?: () => void;
	removeDisabled?: boolean;
	loading?: boolean;
	error?: string | null;
	onRetry?: () => void;
	previewUrl?: string;
	thumbnailUrl?: string;
}

export function FileAttachmentCard({
	name: nameProp,
	path,
	mention,
	size,
	lastModified,
	type,
	onRemove,
	removeDisabled,
	loading = false,
	error = null,
	onRetry,
	previewUrl,
	thumbnailUrl,
}: FileAttachmentCardProps) {
	const t = useT();
	const name = nameProp ?? (path ? path.split(/[\\/]/).pop() ?? path : "arquivo");
	const ext = name.includes(".") ? name.slice(name.lastIndexOf(".")).toLowerCase() : "";
	const isImage = IMAGE_EXTENSIONS.has(ext);
	const isPdf = PDF_EXTENSIONS.has(ext);
	const isCode = CODE_EXTENSIONS.has(ext);

	const resolvedPreviewUrl = previewUrl || thumbnailUrl;

	const fileSize = size != null ? (size / 1024).toFixed(1) + " KB" : "—";
	const mimeLabel = type || (isImage ? "Imagem" : isPdf ? "PDF" : isCode ? "Código" : "Arquivo");

	const Icon = () => {
		if (isImage) return <Image size={20} />;
		if (isPdf) return <PdfIcon size={20} />;
		if (isCode) return <Code size={20} />;
		if (ext === ".txt" || ext === ".md" || ext === ".markdown") return <FileText size={20} />;
		return <File size={20} />;
	};

	const handleRemove = useCallback(() => {
		onRemove?.();
	}, [onRemove]);

	return (
		<div
			className="group relative flex items-center gap-2 overflow-hidden rounded-xl border bg-[var(--omsk-bg-elevated)] px-3 py-2 text-left hover:border-[var(--omsk-border-accent)] transition-colors"
			data-file-attachment
		>
			{loading && (
				<div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--omsk-border-muted)] bg-[var(--omsk-bg-secondary)] text-[var(--omsk-muted)] animate-pulse">
					<Loader2 size={16} className="animate-spin" />
				</div>
			)}
			{!loading && (
				<button
					type="button"
					className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--omsk-border-muted)] bg-[var(--omsk-bg-secondary)] hover:bg-[var(--omsk-selected-bg)] text-[var(--omsk-muted)] hover:text-[var(--omsk-text)]"
					onClick={previewUrl ? () => void window.open(previewUrl, "_blank") : undefined}
					title={path || name}
				>
					{resolvedPreviewUrl && isImage ? (
						<img
							alt=""
							className="h-full w-full object-cover object-center rounded-md"
							src={resolvedPreviewUrl}
						/>
					) : (
						<Icon />
					)}
				</button>
			)}

			<div className="min-w-0 flex-1 overflow-hidden">
				<div className="flex items-center gap-1.5">
					<span className="block truncate font-medium text-[var(--omsk-text)]" title={name}>
						{name}
					</span>
					{error && (
						<span className="flex items-center gap-1 rounded bg-[var(--omsk-error-dim)] px-1.5 py-0.5 text-[var(--omsk-error)] text-[0.75em] font-mono">
							<AlertCircle size={10} />
							{t("input.attachmentError")}
						</span>
					)}
				</div>
				<div className="flex items-center gap-1.5">
					<span className="truncate text-[0.75em] font-mono text-[var(--omsk-dim)]" title={ext || "—"}>
						{ext || "—"}
					</span>
					<span className="truncate text-[0.75em] font-mono text-[var(--omsk-dim)]" title={mimeLabel}>
						{mimeLabel}
					</span>
					<span className="truncate text-[0.75em] font-mono text-[var(--omsk-dim)]" title={fileSize}>
						{fileSize}
					</span>
				</div>
			</div>

			{error && onRetry && (
				<button
					type="button"
					aria-label={t("input.retryAttachment")}
					onClick={onRetry}
					className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--omsk-border-muted)] bg-[var(--omsk-bg-elevated)] text-[var(--omsk-muted)] hover:text-[var(--omsk-error)] hover:bg-[var(--omsk-error-dim)]"
					title={t("input.retryAttachment")}
				>
					<Play size={12} />
				</button>
			)}

			{onRemove && (
				<button
					type="button"
					aria-label={t("input.removeFileAttachment", { name })}
					disabled={removeDisabled}
					onClick={handleRemove}
					className={cx(
						"flex size-6 shrink-0 items-center justify-center rounded-full border",
						removeDisabled
							? "border-[var(--omsk-border-muted)] bg-[var(--omsk-bg-elevated)] text-[var(--omsk-dim)] disabled:opacity-40"
							: "border-[var(--omsk-border-muted)] bg-[var(--omsk-bg-elevated)] text-[var(--omsk-muted)] hover:bg-[var(--omsk-error-dim)] hover:text-[var(--omsk-error)]",
					)}
				>
					<X size={12} />
				</button>
			)}
		</div>
	);
}

FileAttachmentCard.displayName = "FileAttachmentCard";

function PdfIcon({ size }: { size: number }) {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
			<polyline points="14 2 14 8 20 8" />
		</svg>
	);
}
