/**
 * AttachmentStrip — pré-visualização de anexos acima da caixa de composição.
 *
 * Cada anexo mostra nome, extensão, tipo, tamanho, thumbnail/preview e
 * controles de remoção/retry. Estados de carregamento e erro são renderizados
 * inline no próprio card, nunca sumindo silenciosamente.
 */

import { useCallback, useMemo } from "react";
import { FileAttachmentCard } from "../common/FileAttachmentCard";
import type { ComposerFile, ComposerImage } from "../../stores/composer";
import { composerFileKey } from "../../stores/composer";
import { cx } from "../../lib/format";

export interface AttachmentFile extends ComposerFile {
	size?: number;
	type?: string;
	lastModified?: number;
	previewUrl?: string;
	thumbnailUrl?: string;
	loading?: boolean;
	error?: string | null;
	onRetry?: () => void;
}

interface AttachmentStripProps {
	files: AttachmentFile[];
	images: ComposerImage[];
	onRemoveFile: (key: string) => void;
	onRemoveImage: (index: number) => void;
	onRetryFile?: (key: string) => void;
	className?: string;
}

export function AttachmentStrip({
	files,
	images,
	onRemoveFile,
	onRemoveImage,
	onRetryFile,
	className,
}: AttachmentStripProps) {
	const all = useMemo(() => {
		const fileNodes = files.map((file, index) => ({
			id: `file:${composerFileKey(file)}`,
			kind: "file" as const,
			index,
			file,
		}));
		const imageNodes = images.map((image, index) => ({
			id: `image:${index}`,
			kind: "image" as const,
			index,
			image,
		}));
		return [...fileNodes, ...imageNodes];
	}, [files, images]);

	if (all.length === 0) return null;

	const handleRemoveFile = useCallback(
		(key: string) => {
			onRemoveFile(key);
		},
		[onRemoveFile],
	);

	const handleRemoveImage = useCallback(
		(index: number) => {
			onRemoveImage(index);
		},
		[onRemoveImage],
	);

	return (
		<div
			className={cx(
				"flex flex-wrap items-start gap-2 mb-2 px-2",
				className,
			)}
			data-attachment-strip
		>
			{all.map(node => {
				if (node.kind === "file") {
					const { file } = node;
					return (
						<FileAttachmentCard
							key={node.id}
							name={file.name}
							path={file.path}
							mention={file.mention}
							size={file.size}
							type={file.type}
							lastModified={file.lastModified}
							previewUrl={file.previewUrl}
							thumbnailUrl={file.thumbnailUrl}
							loading={file.loading}
							error={file.error}
							onRetry={() => onRetryFile?.(composerFileKey(file))}
							onRemove={() => handleRemoveFile(composerFileKey(file))}
						/>
					);
				}
				const { image } = node;
				return (
					<FileAttachmentCard
						key={node.id}
						name={`imagem-${node.index + 1}`}
						previewUrl={image.preview}
						loading={false}
						onRemove={() => handleRemoveImage(node.index)}
					/>
				);
			})}
		</div>
	);
}

AttachmentStrip.displayName = "AttachmentStrip";
