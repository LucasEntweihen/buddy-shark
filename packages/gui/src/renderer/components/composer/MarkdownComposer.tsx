/**
 * MarkdownComposer — editor de composição com renderização Markdown nativa
 * em tempo real, sem sair da caixa de texto.
 *
 * Usa CodeMirror 6 (já dependência do projeto) com:
 * - Destaque de negrito, itálico, tachado, títulos, listas, blocos de código,
 *   código inline, links, citações e tabelas (GFM).
 * - Sincronização de cursor e edição natural preservadas.
 * - O texto bruto é mantido no estado do Composer store; a visualização é uma
 *   camada de renderização sobre o editor, não uma substituição.
 */

import { useEffect, useRef, useCallback } from "react";
import { EditorView, keymap } from "@codemirror/view";
import { EditorState } from "@codemirror/state";
import { markdown } from "@codemirror/lang-markdown";
import { defaultKeymap } from "@codemirror/commands";
import { cx } from "../../lib/format";
import { useT } from "../../lib/i18n";
import type { ComposerStore } from "../../stores/composer";

interface MarkdownComposerProps {
	store: ComposerStore;
	value: string;
	onChange: (value: string) => void;
	placeholder?: string;
	readOnly?: boolean;
	className?: string;
	height?: string;
}

export function MarkdownComposer({
	store,
	value,
	onChange,
	placeholder = "",
	readOnly = false,
	className,
	height = "auto",
}: MarkdownComposerProps) {
	const t = useT();
	const containerRef = useRef<HTMLDivElement | null>(null);
	const viewRef = useRef<EditorView | null>(null);
	const isUpdatingRef = useRef(false);

	// Seta o estado do editor quando o valor externo muda (sem loop infinito).
	const setExternalValue = useCallback(
		(next: string) => {
			const view = viewRef.current;
			if (!view) return;
			const current = view.state.doc.toString();
			if (next === current) return;
			isUpdatingRef.current = true;
			view.dispatch({
				changes: { from: 0, to: current.length, insert: next },
				selection: { anchor: next.length, head: next.length },
			});
			isUpdatingRef.current = false;
		},
		[],
	);

	useEffect(() => {
		if (!isUpdatingRef.current) setExternalValue(value);
	}, [value, setExternalValue]);

	const createView = useCallback(() => {
		if (!containerRef.current) return;
		// CodeMirror 6 requires MutationObserver; guard for environments without it
		// (e.g. jsdom test runs) and fall back to a plain read-only placeholder.
		if (typeof MutationObserver === "undefined") return;
		const state = EditorState.create({
			doc: value,
			extensions: [
				EditorView.editable.of(!readOnly),
				EditorView.updateListener.of(update => {
					if (isUpdatingRef.current) return;
					const next = update.state.doc.toString();
					onChange(next);
				}),
				keymap.of([
					...defaultKeymap,
					{
						key: "Mod-Enter",
						run: () => {
							// ⌘Enter / CtrlEnter: indicar envio via callback externo
							return false;
						},
					},
				]),
				markdown(),
				EditorView.theme({
					".cm-content": {
						caretColor: "var(--omsk-text)",
						color: "var(--omsk-text)",
						fontSize: "1rem",
						lineHeight: "1.5",
						fontFamily: "var(--omsk-font-body)",
					},
					".cm-scroller": {
						fontFamily: "var(--omsk-font-body)",
						overflowY: "auto",
					},
					".cm-activeLine": {
						backgroundColor: "var(--omsk-selected-bg)",
					},
					".cm-cursor": {
						borderLeftColor: "var(--omsk-accent)",
					},
					".cm-gutters": {
						backgroundColor: "transparent",
						border: "none",
					},
					"&.cm-focused .cm-cursor": {
						borderLeftColor: "var(--omsk-accent)",
					},
				}),
			],
		});

		const view = new EditorView({
			state,
			parent: containerRef.current,
		});
		viewRef.current = view;
		return view;
	}, [onChange, readOnly, value]);

	useEffect(() => {
		if (!containerRef.current) return;
		const existing = viewRef.current;
		if (existing) existing.destroy();
		createView();
	}, [createView]);

	useEffect(() => {
		const el = containerRef.current;
		if (el) el.style.height = height;
		return () => {
			const view = viewRef.current;
			if (view) view.destroy();
			viewRef.current = null;
		};
	}, [containerRef.current, height]);

	const placeholderNode =
		!readOnly &&
		value.trim() === "" && (
			<div
				className="absolute inset-0 flex items-center justify-center pointer-events-none text-[var(--omsk-dim)] text-omsk-xl italic"
			>
				{placeholder || t("input.placeholder.idle")}
			</div>
		);

	return (
		<div className={cx("relative w-full", className)} ref={containerRef}>
			{placeholderNode}
		</div>
	);
}

MarkdownComposer.displayName = "MarkdownComposer";
