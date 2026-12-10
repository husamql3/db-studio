import type { ExecuteQueryResult } from "@db-studio/shared/types";
import { useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useIsKeyValue } from "@/hooks/use-is-key-value";
import { useTablesList } from "@/hooks/use-tables-list";
import { useTablesWithColumns } from "@/hooks/use-tables-with-columns";
import { useDatabaseStore } from "@/stores/database.store";
import { useQueriesStore } from "@/stores/queries.store";
import type { CodeEditorHandle } from "../components/code-editor";
import { QueryResultContainer } from "../components/query-result-container";
import { RunnerHeader } from "../components/runner-header";
import { useExecuteQuery } from "../hooks/use-execute-query";
import { PLACEHOLDER_QUERIES, starterQuery } from "../placeholders";
import { useQueryHistoryStore } from "../stores/query-history.store";
import { useRunnerDraftStore } from "../stores/runner-draft.store";
import { type RunnerRequest, useRunnerRequestStore } from "../stores/runner-request.store";

const CodeEditor = lazy(() =>
	import("../components/code-editor").then((module) => ({
		default: module.CodeEditor,
	})),
);

type QueryResult = {
	data: ExecuteQueryResult;
	queryId: string;
};

export const RunnerScreen = ({
	queryId,
	initialQuery,
	embedded = false,
}: {
	queryId?: string;
	initialQuery?: string;
	/** Shown inside another screen (routines): a minimal toolbar, and no queries from the assistant. */
	embedded?: boolean;
}) => {
	const navigate = useNavigate();
	const editorRef = useRef<CodeEditorHandle>(null);
	const [queryResult, setQueryResult] = useState<QueryResult | undefined>(undefined);
	const { getQuery, updateQuery, toggleFavorite, addQuery } = useQueriesStore();
	const query = queryId ? getQuery(queryId) : null;
	const isFavorite = query?.isFavorite ?? false;
	const { executeQuery, isExecutingQuery, executeQueryError } = useExecuteQuery();
	const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
	const [currentQuery, setCurrentQuery] = useState<string>("");
	const [lastExecutedQuery, setLastExecutedQuery] = useState("");
	const [isResultsOpen, setIsResultsOpen] = useState(false);
	const [hasSelection, setHasSelection] = useState(false);
	const engine = useDatabaseEngine();
	const editorLanguage = engine?.editorLanguage ?? "pgsql";
	const isKeyValue = useIsKeyValue();
	const runnerRequest = useRunnerRequestStore((state) => state.request);

	// Tagged with the query it was sent to, so opening another saved query shows that one again.
	const [inserted, setInserted] = useState<(RunnerRequest & { queryId?: string }) | null>(
		null,
	);

	const insertedQuery = inserted?.queryId === queryId ? inserted : null;
	const { tables } = useTablesWithColumns({ enabled: editorLanguage === "pgsql" });
	// The bare `/runner` scratchpad survives leaving the runner; saved and handed-in queries do not.
	const isScratchpad = !queryId && !initialQuery;
	const { setDraft } = useRunnerDraftStore();
	const { recordExecution } = useQueryHistoryStore();
	// Read once: the editor is recreated whenever its initial query changes.
	const [restoredDraft] = useState(() => useRunnerDraftStore.getState().draft);
	const placeholder = PLACEHOLDER_QUERIES[editorLanguage];
	// The editor saves its opening text as the draft too, so the bare placeholder is no draft.
	const draft = restoredDraft === placeholder ? null : restoredDraft;
	const { dbType } = useDatabaseStore();
	const { tablesList } = useTablesList();
	const starter = dbType ? starterQuery(dbType, tablesList?.[0]) : placeholder;
	// Pinned on the first edit, so tables loading or changing later cannot replace typed text.
	const [editedStart, setEditedStart] = useState<string | null>(null);
	const scratchpadQuery = editedStart ?? draft ?? starter;

	const getInitialQuery = useCallback(() => {
		if (insertedQuery) return insertedQuery.query;

		if (initialQuery) return initialQuery;

		if (!query) return isScratchpad ? scratchpadQuery : placeholder;

		return query?.query ?? placeholder;
	}, [query, initialQuery, insertedQuery, isScratchpad, scratchpadQuery, placeholder]);

	const handleQueryChange = useCallback(
		(text: string) => {
			setCurrentQuery(text);

			if (!isScratchpad) return;
			setDraft(text);

			if (text !== scratchpadQuery) setEditedStart(scratchpadQuery);
		},
		[isScratchpad, setDraft, scratchpadQuery],
	);

	const handleExecuteQuery = useCallback(
		(query: string) => {
			if (!query.trim()) {
				toast.error("Query is empty!");

				return;
			}

			const command = query.trim().match(/^\S+/)?.[0]?.toUpperCase();

			if (isKeyValue && (command === "FLUSHDB" || command === "FLUSHALL")) {
				const confirmation = window.prompt(
					`This permanently deletes Redis data. Type ${command} to continue.`,
				);

				if (confirmation !== command) return;
			}

			setLastExecutedQuery(query);
			setIsResultsOpen(true);

			executeQuery(
				{ query },
				{
					onSuccess: (data) => {
						setQueryResult({ data, queryId: queryId ?? "" });
						recordExecution({
							query,
							durationMs: data.duration,
							rowCount: data.rowCount,
							error: data.error,
						});
					},
					onError: (error) => recordExecution({ query, error: error.message }),
				},
			);
		},
		[isKeyValue, executeQuery, queryId, recordExecution],
	);

	useEffect(() => {
		if (embedded || !runnerRequest) return;
		useRunnerRequestStore.setState({ request: null });
		setInserted({ ...runnerRequest, queryId });

		if (runnerRequest.run) handleExecuteQuery(runnerRequest.query);
	}, [embedded, runnerRequest, queryId, handleExecuteQuery]);

	const handleFavorite = useCallback(() => {
		if (!queryId) return;
		toggleFavorite(queryId);
		toast.success(isFavorite ? "Query unfavorited" : "Query favorited");
	}, [toggleFavorite, queryId, isFavorite]);

	const handleSaveQuery = useCallback(() => {
		if (!currentQuery) return;

		if (!queryId) {
			const newQueryId = addQuery(currentQuery);

			if (isScratchpad) setDraft(null);
			navigate({
				to: "/runner/$queryId",
				params: { queryId: newQueryId },
			});
		} else {
			updateQuery(queryId, { query: currentQuery });
		}

		setHasUnsavedChanges(false);
		toast.success("Query saved");
	}, [currentQuery, queryId, updateQuery, addQuery, navigate, isScratchpad, setDraft]);

	return (
		<div className="flex-1 min-h-0 w-full flex flex-col">
			<RunnerHeader
				isExecutingQuery={isExecutingQuery}
				// Monaco keeps its selection when the button takes focus, so it is still readable here.
				handleButtonClick={() =>
					handleExecuteQuery(editorRef.current?.getExecutableQuery() ?? currentQuery)
				}
				handleFormatQuery={() => editorRef.current?.format()}
				handleSaveQuery={handleSaveQuery}
				handleFavorite={handleFavorite}
				isFavorite={isFavorite}
				queryId={queryId ?? ""}
				hasUnsavedChanges={hasUnsavedChanges}
				queryResult={queryResult?.data ?? null}
				currentQuery={currentQuery}
				hasSelection={hasSelection}
				minimal={embedded}
			/>

			<Suspense fallback={<div className="flex-1 bg-background size-full" />}>
				<CodeEditor
					// A new key reloads the editor even when the same query is sent twice.
					key={insertedQuery?.id}
					initialQuery={getInitialQuery()}
					queryId={queryId}
					savedQuery={query?.query ?? ""}
					language={editorLanguage}
					schemaTables={tables}
					onQueryChange={handleQueryChange}
					onUnsavedChanges={setHasUnsavedChanges}
					ref={editorRef}
					onExecuteQuery={handleExecuteQuery}
					onSaveQuery={handleSaveQuery}
					onSelectionChange={setHasSelection}
				/>
			</Suspense>

			{isResultsOpen && (
				<QueryResultContainer
					results={queryResult?.data ?? null}
					isLoading={isExecutingQuery}
					error={executeQueryError}
					lastExecutedQuery={lastExecutedQuery}
					onClose={() => setIsResultsOpen(false)}
				/>
			)}
		</div>
	);
};
