/**
 * useVoiceConversation — modo de conversação por voz (STT/TTS) para o compositor.
 *
 * Reutiliza integrações existentes do harness:
 * - Dictation (dictation.ts): microfone → sidecar → palavras no input.
 * - TTS (voice.ts): synthesizeSpeech(text) RPC → reprodução local via <audio>.
 *
 * Estados de UI: idle | listening | processing | speaking | error.
 * Suporta interrupção imediata e sincronização com o texto.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "../lib/i18n";
import { type TabRpc } from "../lib/tab-rpc";
import { openBrowserMic, pcm16ToBase64 } from "../lib/dictation";
import { useComposerStore } from "../stores/composer";
import { describeError } from "../lib/errors";

export type VoicePhase = "idle" | "listening" | "processing" | "speaking" | "error";

export interface VoiceConversation {
	phase: VoicePhase;
	level: number;
	partial: string;
	paused: boolean;
	toggleListening(): void;
	stopListening(): void;
	speak(text: string): void;
	stopSpeaking(): void;
	pauseSpeaking(): void;
	resumeSpeaking(): void;
	muted: boolean;
	setMuted(muted: boolean): void;
	error: string | null;
	clearError(): void;
}

export function useVoiceConversation(options: {
	rpc: TabRpc;
	tabId: string | null;
	enabled?: boolean;
}): VoiceConversation {
	const { rpc, tabId, enabled = true } = options;
	const t = useT();
	const [phase, setPhase] = useState<VoicePhase>("idle");
	const [level, setLevel] = useState(0);
	const [partial, setPartial] = useState("");
	const [muted, setMuted] = useState(false);
const [paused, setPaused] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const sessionRef = useRef<{ stop: () => void } | null>(null);
	const audioRef = useRef<HTMLAudioElement | null>(null);
	const speakPendingRef = useRef<string>("");

	const setErrorState = useCallback((err: string | null) => {
		setError(err);
		if (err) setPhase("error");
	}, []);

	const clearError = useCallback(() => setError(null), []);

	const stopSpeaking = useCallback(() => {
		if (audioRef.current) {
			audioRef.current.pause();
			audioRef.current.src = "";
			audioRef.current.load();
		}
		setPhase("idle");
		speakPendingRef.current = "";
	}, []);

	
	const pauseSpeaking = useCallback(() => {
		if (audioRef.current && !paused) {
			audioRef.current.pause();
			setPaused(true);
			setPhase('idle');
		}
	}, [paused]);

	const resumeSpeaking = useCallback(() => {
		if (audioRef.current && paused) {
			void audioRef.current.play();
			setPaused(false);
			setPhase('speaking');
		}
	}, [paused]);

const speak = useCallback(
		(text: string) => {
			if (!tabId || !enabled) return;
			stopSpeaking();
			speakPendingRef.current = text;
			setPhase("speaking");
			void (async () => {
				try {
					await rpc.synthesizeSpeech(text);
					const audio = new Audio();
					audioRef.current = audio;
					audio.onended = () => {
						setPhase("idle");
						speakPendingRef.current = "";
					};
					audio.onerror = () => {
						setPhase("idle");
						speakPendingRef.current = "";
						setErrorState(t("voice.tts.error"));
					};
					void audio.play();
				} catch (cause) {
					setPhase("idle");
					speakPendingRef.current = "";
					setErrorState(describeError(cause));
				}
			})();
		},
		[tabId, enabled, rpc, t, stopSpeaking, setErrorState],
	);

	function startListening() {
		if (!tabId || !enabled) return;
		setPhase("listening");
		setPartial("");
		setErrorState(null);
		void (async () => {
			try {
				const capture = await openBrowserMic((pcm, lvl) => {
					setLevel(lvl);
					void rpc.dictationAudio(pcm16ToBase64(pcm));
				});
				sessionRef.current = { stop: () => capture.stop() };
				await rpc.dictationStart();
			} catch (cause) {
				setPhase("error");
				setErrorState(describeError(cause));
			}
		})();
	}

	function stopListening() {
		setPhase("processing");
		sessionRef.current?.stop();
		sessionRef.current = null;
		void rpc.dictationStop();
		setTimeout(() => {
			if (phase === "processing") setPhase("idle");
		}, 800);
	}

	const toggleListening = useCallback(() => {
		if (phase === "listening" || phase === "processing") {
			stopListening();
			return;
		}
		startListening();
	}, [phase, startListening, stopListening]);

	useEffect(() => {
		return () => {
			sessionRef.current?.stop();
			stopSpeaking();
		};
	}, [stopSpeaking]);

	useEffect(() => {
		if (!tabId) return;
		const unsubscribe = window.omsk?.events?.onTabDictationFrame?.((frame: unknown) => {
			const f = frame as { phase?: string; partial?: string; level?: number; text?: string } | undefined;
			if (!f) return;
			if (f.phase === "recording") {
				setPhase("listening");
				setPartial(f.partial ?? "");
				setLevel(f.level ?? 0);
			} else if (f.phase === "transcribing") {
				setPhase("processing");
				setPartial(f.partial ?? "");
			} else if (f.phase === "done" || f.text) {
				setPhase("idle");
				setLevel(0);
				const text = f.text ?? f.partial ?? "";
				if (text) {
					const { setDraft } = useComposerStore.getState();
					setDraft(current => (current ? `${current} ${text}` : text));
				}
			}
		});
		return () => unsubscribe?.();
	}, [tabId]);

	return {
		phase,
		level,
		partial,
		paused,
		toggleListening,
		stopListening,
		pauseSpeaking,
		resumeSpeaking,
		speak,
		stopSpeaking,
		muted,
		setMuted,
		error,
		clearError,
	} as VoiceConversation;
}
