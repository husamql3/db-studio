import * as monaco from "monaco-editor";
import { useEffect, useRef } from "react";
import { useTheme } from "@/hooks/use-theme";
import {
	MONACO_DARK_THEME,
	MONACO_LIGHT_THEME,
	registerMonacoThemes,
} from "@/lib/monaco-theme";
import { usePersonalPreferencesStore } from "@/stores/personal-preferences.store";

/**
 * Makes Monaco editors on the app's theme and the personal editor preferences, and keeps the one
 * it made last on them as they change. The caller disposes what `create` returns.
 */
export const useMonacoEditor = () => {
	const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
	const theme = useTheme().isDark ? MONACO_DARK_THEME : MONACO_LIGHT_THEME;
	const { fontSize, tabSize, wordWrap } = usePersonalPreferencesStore().editor;
	const wrap = wordWrap ? "on" : "off";

	useEffect(() => {
		if (editorRef.current) monaco.editor.setTheme(theme);
	}, [theme]);

	useEffect(() => {
		editorRef.current?.updateOptions({ fontSize, wordWrap: wrap });
		editorRef.current?.getModel()?.updateOptions({ tabSize });
	}, [fontSize, tabSize, wrap]);

	const create = (
		host: HTMLElement,
		options: monaco.editor.IStandaloneEditorConstructionOptions,
	) => {
		registerMonacoThemes();

		const editor = monaco.editor.create(host, {
			theme,
			fontSize,
			tabSize,
			wordWrap: wrap,
			insertSpaces: true,
			minimap: { enabled: false },
			folding: true,
			bracketPairColorization: { enabled: true },
			automaticLayout: true,
			...options,
		});

		editorRef.current = editor;
		editor.onDidDispose(() => {
			if (editorRef.current === editor) editorRef.current = null;
		});

		return editor;
	};

	return { editorRef, create };
};
