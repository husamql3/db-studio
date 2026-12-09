import type { ExecuteQueryResult } from "@db-studio/shared/types";
import { useNavigate } from "@tanstack/react-router";
import { lazy, Suspense, useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useIsKeyValue } from "@/hooks/use-is-key-value";
import { useQueriesStore } from "@/stores/queries.store";
import type { CodeEditorHandle } from "../components/code-editor";
import { QueryResultContainer } from "../components/query-result-container";
import { RunnerHeader } from "../components/runner-header";
import { useExecuteQuery } from "../hooks/use-execute-query";
import { PLACEHOLDER_QUERIES } from "../placeholders";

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
	minimalToolbar = false,
}: {
	queryId?: string;
	initialQuery?: string;
	minimalToolbar?: boolean;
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
	const engine = useDatabaseEngine();
	const editorLanguage = engine?.editorLanguage ?? "pgsql";
	const isKeyValue = useIsKeyValue();

	const getInitialQuery = useCallback(() => {
		if (initialQuery) return initialQuery;
		const placeholder = PLACEHOLDER_QUERIES[editorLanguage];

		if (!query) return placeholder;

		return query?.query ?? placeholder;
	}, [query, editorLanguage, initialQuery]);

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
				{ onSuccess: (data) => setQueryResult({ data, queryId: queryId ?? "" }) },
			);
		},
		[isKeyValue, executeQuery, queryId],
	);

	const handleFavorite = useCallback(() => {
		if (!queryId) return;
		toggleFavorite(queryId);
		toast.success(isFavorite ? "Query unfavorited" : "Query favorited");
	}, [toggleFavorite, queryId, isFavorite]);

	const handleSaveQuery = useCallback(() => {
		if (!currentQuery) return;

		if (!queryId) {
			const newQueryId = addQuery(currentQuery);
			navigate({
				to: "/runner/$queryId",
				params: { queryId: newQueryId },
			});
		} else {
			updateQuery(queryId, { query: currentQuery });
		}

		setHasUnsavedChanges(false);
		toast.success("Query saved");
	}, [currentQuery, queryId, updateQuery, addQuery, navigate]);

	return (
		<div className="flex-1 min-h-0 w-full flex flex-col">
			<RunnerHeader
				isExecutingQuery={isExecutingQuery}
				handleButtonClick={() => handleExecuteQuery(currentQuery)}
				handleFormatQuery={() => editorRef.current?.format()}
				handleSaveQuery={handleSaveQuery}
				handleFavorite={handleFavorite}
				isFavorite={isFavorite}
				queryId={queryId ?? ""}
				hasUnsavedChanges={hasUnsavedChanges}
				queryResult={queryResult?.data ?? null}
				currentQuery={currentQuery}
				minimal={minimalToolbar}
			/>

			<Suspense fallback={<div className="flex-1 bg-background size-full" />}>
				<CodeEditor
					initialQuery={getInitialQuery()}
					queryId={queryId}
					savedQuery={query?.query ?? ""}
					language={editorLanguage}
					onQueryChange={setCurrentQuery}
					onUnsavedChanges={setHasUnsavedChanges}
					ref={editorRef}
					onExecuteQuery={handleExecuteQuery}
					onSaveQuery={handleSaveQuery}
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
