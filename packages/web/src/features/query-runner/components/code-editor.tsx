import * as monaco from "monaco-editor";
import { type Ref, useEffect, useImperativeHandle, useRef } from "react";
import { toast } from "sonner";
import { useTheme } from "@/hooks/use-theme";
import {
	MONACO_DARK_THEME,
	MONACO_LIGHT_THEME,
	registerMonacoThemes,
} from "@/lib/monaco-theme";
import type { SchemaGraphTable } from "@/shared/api";
import { usePersonalPreferencesStore } from "@/stores/personal-preferences.store";
import {
	BUILTIN_FUNCTIONS,
	BUILTIN_TYPES,
	DATA_TYPES,
	FUNCTIONS,
	KEYWORDS,
	OPERATORS,
	SUGGESTIONS,
} from "../runner-editor";
import { schemaCompletions } from "../schema-completions";

export type CodeEditorHandle = {
	format: () => void;
	/** The highlighted text, or the whole editor when nothing but whitespace is highlighted. */
	getExecutableQuery: () => string;
};

interface CodeEditorProps {
	ref: Ref<CodeEditorHandle>;
	initialQuery: string;
	queryId?: string;
	savedQuery: string;
	language: "pgsql" | "json" | "plaintext";
	/** Tables and columns the SQL completion suggests; read at suggestion time. */
	schemaTables?: SchemaGraphTable[];
	onQueryChange: (query: string) => void;
	onUnsavedChanges: (hasChanges: boolean) => void;
	onExecuteQuery: (query: string) => void;
	onSaveQuery: () => void;
	/** Whether some non-whitespace text is highlighted, so Run runs only that. */
	onSelectionChange: (hasSelection: boolean) => void;
}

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
	queryId,
	savedQuery,
	language,
	schemaTables,
	onQueryChange,
	onUnsavedChanges,
	onExecuteQuery,
	onSaveQuery,
	onSelectionChange,
}: CodeEditorProps) => {
	const monacoEl = useRef<HTMLDivElement>(null);
	const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
	const { isDark } = useTheme();
	const { editor: editorPreferences } = usePersonalPreferencesStore();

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

	// The editor is created once per query; reading callbacks through a ref keeps a new
	// callback identity from disposing it mid-typing.
	const callbacksRef = useRef({
		onQueryChange,
		onUnsavedChanges,
		onExecuteQuery,
		onSaveQuery,
		onSelectionChange,
	});

	// Same for the schema: tables loading or changing must not recreate the editor.
	const schemaTablesRef = useRef(schemaTables);

	useEffect(() => {
		callbacksRef.current = {
			onQueryChange,
			onUnsavedChanges,
			onExecuteQuery,
			onSaveQuery,
			onSelectionChange,
		};
		schemaTablesRef.current = schemaTables;
	});

	useEffect(() => {
		if (editorRef.current) {
			monaco.editor.setTheme(isDark ? MONACO_DARK_THEME : MONACO_LIGHT_THEME);
		}
	}, [isDark]);

	useEffect(() => {
		editorRef.current?.updateOptions({
			fontSize: editorPreferences.fontSize,
			wordWrap: editorPreferences.wordWrap ? "on" : "off",
		});
		editorRef.current?.getModel()?.updateOptions({ tabSize: editorPreferences.tabSize });
	}, [editorPreferences.fontSize, editorPreferences.wordWrap, editorPreferences.tabSize]);

	useEffect(() => {
		if (!monacoEl.current) return;
		registerMonacoThemes();
		const languageDisposables: monaco.IDisposable[] = [];

		if (language === "pgsql") {
			monaco.languages.register({ id: "pgsql" });

			languageDisposables.push(
				monaco.languages.registerDocumentFormattingEditProvider("pgsql", {
					provideDocumentFormattingEdits: (model) => {
						const text = model.getValue();

						const formatted = text
							.replace(/\s+/g, " ")
							.replace(/\s*,\s*/g, ",\n\t")
							.replace(
								/\b(SELECT|FROM|WHERE|JOIN|LEFT JOIN|RIGHT JOIN|INNER JOIN|GROUP BY|ORDER BY|HAVING|LIMIT|OFFSET)\b/gi,
								"\n$1",
							)
							.replace(/\b(AND|OR)\b/gi, "\n\t$1")
							.trim()
							.split("\n")
							.map((line) => {
								const trimmed = line.trim();

								if (
									trimmed.startsWith("AND") ||
									trimmed.startsWith("OR") ||
									/^[^A-Z]/.test(trimmed)
								) {
									return `\t${trimmed}`;
								}

								return trimmed;
							})
							.join("\n");

						return [
							{
								range: model.getFullModelRange(),
								text: formatted,
							},
						];
					},
				}),
			);

			monaco.languages.setMonarchTokensProvider("pgsql", {
				defaultToken: "",
				tokenPostfix: ".sql",
				ignoreCase: true,

				keywords: KEYWORDS,
				operators: OPERATORS,
				builtinFunctions: BUILTIN_FUNCTIONS,
				builtinTypes: BUILTIN_TYPES,

				tokenizer: {
					root: [
						{ include: "@comments" },
						{ include: "@whitespace" },
						{ include: "@numbers" },
						{ include: "@strings" },
						{ include: "@complexIdentifiers" },
						[/[;,.]/, "delimiter"],
						[/[()]/, "@brackets"],
						[
							/[\w@#$]+/,
							{
								cases: {
									"@keywords": "keyword",
									"@operators": "operator",
									"@builtinFunctions": "predefined",
									"@builtinTypes": "type",
									"@default": "identifier",
								},
							},
						],
						[/[<>=!%&+\-*/|~^]/, "operator"],
					],
					whitespace: [[/\s+/, "white"]],
					comments: [
						[/--+.*/, "comment"],
						[/\/\*/, { token: "comment.quote", next: "@comment" }],
					],
					comment: [
						[/[^*/]+/, "comment"],
						[/\*\//, { token: "comment.quote", next: "@pop" }],
						[/./, "comment"],
					],
					numbers: [
						[/0[xX][0-9a-fA-F]*/, "number"],
						[/[$][+-]*\d*(\.\d*)?/, "number"],
						[/((\d+(\.\d*)?)|(\.\d+))([eE][-+]?\d+)?/, "number"],
					],
					strings: [
						[/'/, { token: "string", next: "@string" }],
						[/"/, { token: "string.double", next: "@stringDouble" }],
					],
					string: [
						[/[^']+/, "string"],
						[/''/, "string"],
						[/'/, { token: "string", next: "@pop" }],
					],
					stringDouble: [
						[/[^"]+/, "string.double"],
						[/""/, "string.double"],
						[/"/, { token: "string.double", next: "@pop" }],
					],
					complexIdentifiers: [
						[/"/, { token: "identifier.quote", next: "@quotedIdentifier" }],
					],
					quotedIdentifier: [
						[/[^"]+/, "identifier"],
						[/""/, "identifier"],
						[/"/, { token: "identifier.quote", next: "@pop" }],
					],
				},
			});

			languageDisposables.push(
				monaco.languages.registerCompletionItemProvider("pgsql", {
					triggerCharacters: ["."],
					provideCompletionItems: (model, position) => {
						const word = model.getWordUntilPosition(position);

						const range = {
							startLineNumber: position.lineNumber,
							endLineNumber: position.lineNumber,
							startColumn: word.startColumn,
							endColumn: word.endColumn,
						};

						const schema = schemaCompletions(
							schemaTablesRef.current ?? [],
							model.getValueInRange({ ...range, startColumn: 1 }),
						);

						const schemaSuggestions = schema.items.map((item) => ({
							label: { label: item.label, description: item.detail },
							kind:
								item.kind === "table"
									? monaco.languages.CompletionItemKind.Class
									: monaco.languages.CompletionItemKind.Field,
							insertText: item.label,
							// Ahead of keywords that match as well.
							sortText: `${item.kind === "table" ? 0 : 1}${item.label}`,
							range,
						}));

						if (schema.afterDot) return { suggestions: schemaSuggestions };

						const suggestions = [
							...schemaSuggestions,
							...SUGGESTIONS.map((kw) => ({
								label: kw,
								kind: monaco.languages.CompletionItemKind.Keyword,
								insertText: kw,
								range,
							})),
							...FUNCTIONS.map((fn) => ({
								label: fn,
								kind: monaco.languages.CompletionItemKind.Function,
								insertText: fn.includes("(*)") ? fn : fn.replace("()", "($0)"),
								insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
								range,
							})),
							...DATA_TYPES.map((type) => ({
								label: type,
								kind: monaco.languages.CompletionItemKind.TypeParameter,
								insertText: type,
								range,
							})),
							{
								label: "select-template",
								kind: monaco.languages.CompletionItemKind.Snippet,
								insertText: [
									"SELECT ${1:columns}",
									"FROM ${2:table}",
									"WHERE ${3:condition};",
								].join("\n"),
								insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
								documentation: "SELECT statement template",
								range,
							},
							{
								label: "create-table-template",
								kind: monaco.languages.CompletionItemKind.Snippet,
								insertText: [
									"CREATE TABLE ${1:table_name} (",
									"    ${2:id} SERIAL PRIMARY KEY,",
									"    ${3:column_name} ${4:VARCHAR(255)} ${5:NOT NULL},",
									"    created_at TIMESTAMP DEFAULT NOW()",
									");",
								].join("\n"),
								insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
								documentation: "CREATE TABLE template",
								range,
							},
							{
								label: "insert-template",
								kind: monaco.languages.CompletionItemKind.Snippet,
								insertText: [
									"INSERT INTO ${1:table} (${2:columns})",
									"VALUES (${3:values})",
									"RETURNING *;",
								].join("\n"),
								insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
								documentation: "INSERT statement template",
								range,
							},
						];

						return { suggestions };
					},
				}),
			);
		}

		const editorInstance = monaco.editor.create(monacoEl.current, {
			value: initialQuery,
			language,
			theme: isDark ? MONACO_DARK_THEME : MONACO_LIGHT_THEME,
			fontSize: editorPreferences.fontSize,
			minimap: { enabled: false },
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
			automaticLayout: true,
			tabSize: editorPreferences.tabSize,
			insertSpaces: true,
			wordWrap: editorPreferences.wordWrap ? "on" : "off",
			folding: true,
			bracketPairColorization: {
				enabled: true,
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

		editorRef.current = editorInstance;

		editorInstance.addAction({
			id: "runner.execute",
			label: "Run Query",
			keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter],
			run: () => callbacksRef.current.onExecuteQuery(executableQuery(editorInstance)),
		});

		editorInstance.addCommand(
			monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyF,
			() => formatDocument(editorInstance),
		);

		editorInstance.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
			callbacksRef.current.onSaveQuery();
		});

		callbacksRef.current.onQueryChange(editorInstance.getValue());
		callbacksRef.current.onSelectionChange(false);

		if (queryId) {
			const initialValue = editorInstance.getValue();
			callbacksRef.current.onUnsavedChanges(initialValue !== savedQuery);
		} else {
			callbacksRef.current.onUnsavedChanges(false);
		}

		const disposable = editorInstance.onDidChangeModelContent(() => {
			const currentValue = editorInstance.getValue();
			callbacksRef.current.onQueryChange(currentValue);

			if (!queryId) {
				callbacksRef.current.onUnsavedChanges(false);

				return;
			}

			callbacksRef.current.onUnsavedChanges(currentValue !== savedQuery);
		});

		const selectionDisposable = editorInstance.onDidChangeCursorSelection(() => {
			callbacksRef.current.onSelectionChange(selectedText(editorInstance) !== "");
		});

		return () => {
			for (const d of languageDisposables) d.dispose();
			disposable.dispose();
			selectionDisposable.dispose();
			editorInstance.dispose();
		};
	}, [initialQuery, queryId, savedQuery, language]);

	return (
		<div
			ref={monacoEl}
			className="flex-1 min-h-0"
		/>
	);
};
