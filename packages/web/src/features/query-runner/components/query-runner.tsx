import { EDITOR_LANGUAGES } from "@db-studio/shared/types";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import {
	lazy,
	type ReactNode,
	type Ref,
	Suspense,
	useImperativeHandle,
	useRef,
	useState,
} from "react";
import { toast } from "sonner";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useExecuteQuery } from "../hooks/use-execute-query";
import { RESULT_VIEWS } from "../utils/result-view";
import type { CodeEditorHandle } from "./code-editor";
import { QueryResultContainer } from "./query-result-container";
import { RunnerHeader } from "./runner-header";

const CodeEditor = lazy(() =>
	import("./code-editor").then((module) => ({
		default: module.CodeEditor,
	})),
);

export type QueryRunnerHandle = {
	load: (query: string, run: boolean) => void;
	format: () => void;
};

export const QueryRunner = ({
	ref,
	initialQuery,
	onQueryChange,
	onSaveQuery,
	children,
}: {
	ref?: Ref<QueryRunnerHandle>;
	/** The editor's text when the runner mounts; the engine's placeholder when absent. */
	initialQuery?: string;
	onQueryChange?: (query: string) => void;
	onSaveQuery?: (query: string) => void;
	/** Toolbar actions after the runner's own, given the editor's text. */
	children?: (query: string) => ReactNode;
}) => {
	const engine = useDatabaseEngine();
	const language = engine?.editorLanguage ?? "pgsql";
	const editorRef = useRef<CodeEditorHandle>(null);

	// Each load makes a new editor, so loading the text it already has still resets it.
	const [loaded, setLoaded] = useState(() => ({
		id: 0,
		query: initialQuery ?? EDITOR_LANGUAGES[language].placeholder,
	}));

	const [query, setQuery] = useState(loaded.query);
	const [hasSelection, setHasSelection] = useState(false);

	const [view, setView] = useQueryState(
		"view",
		parseAsStringLiteral(RESULT_VIEWS).withDefault("table"),
	);

	const execution = useExecuteQuery();

	const changeQuery = (text: string) => {
		setQuery(text);
		onQueryChange?.(text);
	};

	const run = (text: string) => {
		if (!text.trim()) {
			toast.error("Query is empty!");

			return;
		}

		const command = text.trim().match(/^\S+/)?.[0]?.toUpperCase() ?? "";

		if (
			EDITOR_LANGUAGES[language].confirmCommands.includes(command) &&
			window.prompt(
				`This permanently deletes ${engine?.label} data. Type ${command} to continue.`,
			) !== command
		) {
			return;
		}

		execution.mutate(text);
	};

	useImperativeHandle(ref, () => ({
		load: (text, runIt) => {
			setLoaded(({ id }) => ({ id: id + 1, query: text }));
			setQuery(text);
			setHasSelection(false);

			if (runIt) run(text);
			else execution.reset();
		},
		format: () => editorRef.current?.format(),
	}));

	return (
		<div className="flex-1 min-h-0 w-full flex flex-col">
			<RunnerHeader
				query={query}
				hasSelection={hasSelection}
				isExecuting={execution.isPending}
				result={execution.data}
				view={view}
				onViewChange={setView}
				onRun={() => run(editorRef.current?.selection() || query)}
			>
				{children?.(query)}
			</RunnerHeader>

			<Suspense fallback={<div className="flex-1 bg-background size-full" />}>
				<CodeEditor
					key={loaded.id}
					ref={editorRef}
					initialQuery={loaded.query}
					language={language}
					onQueryChange={changeQuery}
					onSelectionChange={setHasSelection}
					onExecuteQuery={run}
					onSaveQuery={onSaveQuery}
				/>
			</Suspense>

			{!execution.isIdle && (
				<QueryResultContainer
					execution={execution}
					view={view}
				/>
			)}
		</div>
	);
};
