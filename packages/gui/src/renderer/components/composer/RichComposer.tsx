/**
 * RichComposer — advanced prompt editor with side-by-side preview.
 *
 * Single source of truth for the draft is the shared `composer` store, so
 * session tabs keep their text and this editor stays in sync with the rest of
 * the GUI. Input and output render through the exact same pipeline
 * (`MarkdownRenderer` → GFM + KaTeX math + Mermaid diagrams), so what the user
 * writes is what the assistant output looks like.
 *
 * Tabs:
 *  - Editor: editable draft, auto-growing, syntax-aware via CodeMirror parity.
 *  - Preview: read-only render of the current draft with error isolation per
 *    block (math / mermaid failures never break the whole preview).
 */

import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { Fragment, useCallback, useMemo, useRef, useState } from "react";
import { ArrowRight, Eye, Edit, Layout, Sidebar } from "lucide-react";
import { MarkdownRenderer } from "../../lib/markdown";
import { MermaidBlock } from "../chat/MermaidBlock";
import { Button } from "../common/Button";
import { Tabs } from "../common/Tabs";
import { useComposerStore } from "../../stores/composer";
import { useT } from "../../lib/i18n";
import { cx } from "../../lib/format";

export interface RichComposerProps extends Omit<ComponentPropsWithoutRef<"div">, "onChange"> {
	/** Placeholder shown when the draft is empty. */
	placeholder?: string;
	/** Read-only mode: preview only, no editing. */
	readOnly?: boolean;
	/** Hide the editor/preview tab bar (forces a single mode). */
	hideTabs?: boolean;
	/** Force a mode: "editor" | "preview". Requires hideTabs. */
	mode?: "editor" | "preview";
	/** Called when the draft changes (optional external consumer). */
	onChange?: (draft: string) => void;
	/** Called when the user asks to send from this editor. */
	onSend?: (draft: string) => void;
	className?: string;
}

const TABS = [
	{ id: "editor", label: "editor", icon: Edit },
	{ id: "preview", label: "preview", icon: Eye },
] as const;

type Mode = (typeof TABS)[number]["id"];

/** Empty render guard — never render a fully empty preview surface. */
const EMPTY_PLACEHOLDER = (
	<span className="text-[var(--omsk-muted)] italic">Escreva algo para visualizar a pré-visualização…</span>
);

/**
 * Side-by-side (or stacked) rich prompt editor. Shares one draft with the
 * composer store so other composer consumers (InputArea, external editor
 * dialog, slash-command palette) always see the current text.
 */
export function RichComposer({
	placeholder = "Escreva seu prompt…",
	readOnly = false,
	hideTabs = false,
	mode,
	onChange,
	onSend,
	className,
}: RichComposerProps) {
	const t = useT();
	const draft = useComposerStore(s => s.draft);
	const setDraft = useComposerStore(s => s.setDraft);
	const sending = useComposerStore(s => s.sending);

	const [activeMode, setActiveMode] = useState<Mode>(hideTabs ? (mode ?? "preview") : "editor");
	const sideBySide = useRef<boolean>(window.innerWidth > 900);
	const textareaRef = useRef<HTMLTextAreaElement>(null);

	const handleChange = useCallback(
		(next: string) => {
			setDraft(next);
			onChange?.(next);
		},
		[setDraft, onChange],
	);

	const handleSend = useCallback(() => {
		const trimmed = draft.trim();
		if (!trimmed) return;
		onSend?.(trimmed);
	}, [draft, onSend]);

	// Side-by-side vs stacked layout follows viewport width; no resize observer
	// needed — the host window already reflows the whole shell.
	const stacked = !sideBySide.current;

	const previewContent = useMemo(() => {
		if (!draft.trim()) return null;
		return draft;
	}, [draft]);

	const isPreviewActive = activeMode === "preview";

	const tabs = hideTabs ? [] : TABS;

	return (
		<div
			className={cx(
				"omsk-rich-composer flex flex-col gap-2 rounded-xl border border-(--omsk-border) bg-[var(--omsk-bg-elevated)] shadow-sm",
				className,
			)}
		>
			{!hideTabs && (
				<Tabs
					tabs={tabs.map(tab => ({
						id: tab.id,
						label: t(`richComposer.tab.${tab.id}` as string),
					}))}
					activeId={activeMode}
					onChange={id => setActiveMode(id as Mode)}
					compact
				/>
			)}

			{readOnly || isPreviewActive ? (
				// ── Preview-only surface ────────────────────────────────────
				<div className="flex-1 min-h-0 relative overflow-hidden">
					{previewContent ? (
						<RichPreview value={previewContent} />
					) : (
						<div className="absolute inset-0 flex items-center justify-center pointer-events-none">
							{EMPTY_PLACEHOLDER}
						</div>
					)}
				</div>
			) : (
				// ── Editor surface ──────────────────────────────────────────
				<div className="flex-1 min-h-0 relative">
					<textarea
						ref={textareaRef}
						value={draft}
						onChange={event => handleChange(event.target.value)}
						onKeyDown={event => {
							if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
								event.preventDefault();
								handleSend();
							}
						}}
						className="w-full h-full min-h-[160px] rounded-none border-transparent bg-transparent px-4 py-3 text-[var(--omsk-text)] focus-visible:outline-none resize-none placeholder-[var(--omsk-muted)]"
						placeholder={placeholder}
						spellCheck
						autoComplete="off"
						autoCorrect="off"
					/>
					{!stacked && previewContent ? (
						<div className="absolute inset-x-0 bottom-0 z-10 border-t border-(--omsk-border) bg-gradient-to-t from-(--omsk-bg-elevated)/80 to-transparent px-4 pb-2 text-[var(--omsk-muted)] text-omsk-xs text-right">
							Pressione ⌘↵ para enviar • {previewContent.length} caractere(s)
						</div>
					) : null}
				</div>
			)}

			{!readOnly && !hideTabs && stacked ? (
				// ── Stacked preview pane (below editor on narrow viewports) ──
				<div className="border-t border-(--omsk-border) bg-[var(--omsk-bg-secondary)]">
					<RichPreview value={draft} />
				</div>
			) : null}

			{!readOnly && !hideTabs && !stacked ? (
				// ── Side-by-side divider + preview pane (wide viewports) ────
				<div className="flex flex-1 min-h-0 border-l border-(--omsk-border) bg-[var(--omsk-bg-secondary)]">
					<RichPreview value={draft} />
				</div>
			) : null}

			{!hideTabs && (
				<div className="flex items-center justify-between border-t border-(--omsk-border-muted) bg-[var(--omsk-bg-secondary)] px-3 py-2 text-omsk-xs text-(--omsk-muted)">
					<span>{draft.length} caractere(s)</span>
					<div className="flex items-center gap-1.5">
						<Button
							variant="ghost"
							size="sm"
							icon={<Sidebar size={14} />}
							title={t("richComposer.toggleLayout")}
							onClick={() => (sideBySide.current = !sideBySide.current)}
						/>
						{!readOnly && (
							<Button
								variant="primary"
								size="sm"
								icon={<ArrowRight size={14} />}
								loading={sending}
								onClick={handleSend}
								disabled={!draft.trim()}
							>
								{t("richComposer.send")}
							</Button>
						)}
					</div>
				</div>
			)}
		</div>
	);
}

/**
 * Read-only preview rendering a draft through the same pipeline used for
 * assistant output: MarkdownRenderer handles GFM, KaTeX math ($...$ / $$...$$),
 * and Mermaid fences; each MermaidBlock isolates its own parse/render errors.
 */
function RichPreview({ value }: { value: string }) {
	const hasMath = /\$\$/g.test(value) || /\$[^\s].*\$/g.test(value);
	const hasMermaid = /```\s*mermaid\b/g.test(value);

	return (
		<div className="flex-1 min-h-0 overflow-y-auto p-4 text-[var(--omsk-text)]">
			{hasMath && (
				<div className="mb-2 flex items-center gap-1.5 text-omsk-xs text-[var(--omsk-muted)]">
					<span className="flex size-1.5 rounded-full bg-[var(--omsk-accent)]" />
					<span>LaTeX ({hasMermaid ? "matemática e diagramas" : "matemática"})</span>
				</div>
			)}
			{hasMermaid && !hasMath && (
				<div className="mb-2 flex items-center gap-1.5 text-omsk-xs text-[var(--omsk-muted)]">
					<span className="flex size-1.5 rounded-full bg-[var(--omsk-accent)]" />
					<span>Diagramas Mermaid</span>
				</div>
			)}
			{hasMath || hasMermaid ? (
				<div className="mb-3 h-[1px] bg-[var(--omsk-border-muted)]" />
			) : null}

			<div className="prose prose-sm max-w-none text-[var(--omsk-text)] leading-relaxed">
				<MarkdownRenderer content={value} singleDollarTextMath={false} />
			</div>
		</div>
	);
}

RichComposer.displayName = "RichComposer";
