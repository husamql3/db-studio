import type { EditorLanguage } from "@db-studio/shared/types";
import * as monaco from "monaco-editor";
import { type Ref, useEffect, useImperativeHandle, useRef } from "react";
import { toast } from "sonner";
import { useActiveConnection } from "@/hooks/use-database-engine";
import { useMonacoEditor } from "@/hooks/use-monaco-editor";
import { useTablesWithColumns } from "@/hooks/use-tables-with-columns";
import { registerSqlLanguage } from "../utils/sql-language";

export type CodeEditorHandle = {
	format: () => void;
	/** The highlighted text, or the whole editor when nothing but whitespace is highlighted. */
	getExecutableQuery: () => string;
};

const formatDocument = (editor: monaco.editor.IStandaloneCodeEditor) => {
	editor.trigger("keyboard", "editor.action.formatDocument", {});
	toast.success("Query formatted");
};

/** The highlighted text, or "" when the selection is empty or only whitespace. */
const selectedText = (editor: monaco.editor.ICodeEditor) => {
	const selection = editor.getSelection();

	if (!selection || selection.isEmpty()) return "";
	const text = editor.getModel()?.getValueInRange(selection) ?? "";

	return text.trim() ? text : "";
};

const executableQuery = (editor: monaco.editor.ICodeEditor) =>
	selectedText(editor) || editor.getValue();

export const CodeEditor = ({
	ref,
	initialQuery,
	language,
	onQueryChange,
	onExecuteQuery,
	onSaveQuery,
	onSelectionChange,
}: {
	ref: Ref<CodeEditorHandle>;
	initialQuery: string;
	language: EditorLanguage;
	onQueryChange: (query: string) => void;
	onExecuteQuery: (query: string) => void;
	onSaveQuery?: (query: string) => void;
	/** Whether some non-whitespace text is highlighted, so Run runs only that. */
	onSelectionChange?: (hasSelection: boolean) => void;
}) => {
	const hostRef = useRef<HTMLDivElement>(null);
	const { editorRef, create } = useMonacoEditor();
	const isSql = language === "pgsql";
	const { tables } = useTablesWithColumns({ enabled: isSql });
	const dbType = useActiveConnection()?.dbType ?? null;

	useImperativeHandle(
		ref,
		() => ({
			format: () => {
				if (editorRef.current) formatDocument(editorRef.current);
			},
			getExecutableQuery: () => (editorRef.current ? executableQuery(editorRef.current) : ""),
		}),
		[],
	);

	// The editor is created once per query; reading these through a ref keeps a new callback or
	// the schema loading from recreating it mid-typing.
	const latest = useRef({
		onQueryChange,
		onExecuteQuery,
		onSaveQuery,
		onSelectionChange,
		tables,
	});

	useEffect(() => {
		latest.current = { onQueryChange, onExecuteQuery, onSaveQuery, onSelectionChange, tables };
	});

	useEffect(() => {
		if (!hostRef.current) return;

		const disposables = isSql
			? registerSqlLanguage(() => latest.current.tables ?? [], dbType)
			: [];

		const editor = create(hostRef.current, {
			value: initialQuery,
			language,
			lineNumbers: "on",
			roundedSelection: true,
			scrollBeyondLastLine: true,
			scrollbar: {
				horizontal: "auto",
				vertical: "auto",
				useShadows: false,
				verticalHasArrows: false,
				horizontalHasArrows: false,
				arrowSize: 0,
			},
			suggest: {
				showKeywords: true,
				showSnippets: true,
			},
			quickSuggestions: {
				other: true,
				comments: false,
				strings: false,
			},
		});

		// An action, not a command, so tests and the command palette can trigger it by id.
		editor.addAction({
			id: "runner.execute",
			label: "Run Query",
			keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter],
			run: () => latest.current.onExecuteQuery(executableQuery(editor)),
		});

		editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyF, () =>
			formatDocument(editor),
		);

		editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
			latest.current.onSaveQuery?.(editor.getValue());
		});

		latest.current.onSelectionChange?.(false);

		disposables.push(
			editor.onDidChangeModelContent(() => latest.current.onQueryChange(editor.getValue())),
			editor.onDidChangeCursorSelection(() =>
				latest.current.onSelectionChange?.(selectedText(editor) !== ""),
			),
		);

		return () => {
			for (const disposable of disposables) disposable.dispose();
			editor.dispose();
		};
	}, [initialQuery, language, dbType]);

	return (
		<div
			ref={hostRef}
			className="flex-1 min-h-0"
		/>
	);
};
