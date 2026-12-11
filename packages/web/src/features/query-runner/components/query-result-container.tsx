import type { ExecuteQueryResult } from "@db-studio/shared/types";
import { Button } from "@db-studio/ui/button";
import { DataGrid } from "@db-studio/ui/data-grid";
import { Spinner } from "@db-studio/ui/spinner";
import { cn } from "@db-studio/ui/utils";
import type { ColumnDef } from "@tanstack/react-table";
import JsonView from "@uiw/react-json-view";
import { X } from "lucide-react";
import { useMemo } from "react";
import { CopyButton } from "@/components/copy-button";
import { useTheme } from "@/hooks/use-theme";
import { JSON_VIEW_DARK, JSON_VIEW_LIGHT } from "@/lib/json-view-theme";
import type { ApiError } from "@/shared/api";
import { askAssistant } from "@/stores/assistant-request.store";
import { formatCellValue } from "@/utils/format-cell-value";
import type { useExecuteQuery } from "../hooks/use-execute-query";
import type { ResultView } from "../result-view";

const QueryError = ({ error, query }: { error: ApiError; query: string }) => (
	<div className="flex h-full p-2">
		<div className="space-y-2 text-sm">
			<div className="whitespace-pre-wrap">Error: {error.message}</div>
			<Button
				type="button"
				variant="outline"
				size="sm"
				onClick={() =>
					askAssistant(
						`Fix this failing query. Explain the cause and return the complete corrected query in a fenced code block.\n\nQuery:\n${query}\n\nError:\n${error.message}`,
					)
				}
			>
				Suggest fix
			</Button>
		</div>
	</div>
);

type ResultRow = ExecuteQueryResult["rows"][number];

const ResultGrid = ({ result }: { result: ExecuteQueryResult }) => {
	const columns = useMemo(
		() =>
			result.columns.map((name): ColumnDef<ResultRow> => ({
				id: name,
				header: name,
				// Not accessorKey: a dot in a result column's name is not a path.
				accessorFn: (row) => row[name],
				cell: ({ getValue }) => formatCellValue(getValue()),
			})),
		[result.columns],
	);

	const isEmpty = result.rows.length === 0;

	return (
		// Without rows the grid keeps its header's height, so the note sits right under it.
		<div className={cn("flex flex-col", !isEmpty && "h-full")}>
			<DataGrid
				columns={columns}
				data={result.rows}
				renderCellAccessory={(value) => <CopyButton value={formatCellValue(value)} />}
			/>
			{isEmpty && (
				<p className="flex h-24 items-center justify-center text-muted-foreground">
					0 rows returned
				</p>
			)}
		</div>
	);
};

const QueryResult = ({ result, view }: { result: ExecuteQueryResult; view: ResultView }) => {
	const { isDark } = useTheme();

	if (result.rows.length > 0 && view === "json") {
		return (
			<div className="p-2">
				<JsonView
					value={result.rows}
					objectSortKeys={true}
					displayObjectSize={false}
					displayDataTypes={false}
					indentWidth={14}
					collapsed={2}
					shortenTextAfterLength={100}
					highlightUpdates={false}
					style={isDark ? JSON_VIEW_DARK : JSON_VIEW_LIGHT}
					enableClipboard={false}
					className="size-full"
				/>
			</div>
		);
	}

	// Column headers stay visible for a read that matched nothing.
	if (result.rows.length > 0 || result.columns.length > 0) {
		return <ResultGrid result={result} />;
	}

	return (
		<p className="p-2 text-sm font-mono whitespace-pre-wrap">
			{result.message ?? "0 rows returned"}
		</p>
	);
};

export const QueryResultContainer = ({
	execution,
	view,
}: {
	execution: ReturnType<typeof useExecuteQuery>;
	view: ResultView;
}) => (
	<section
		aria-label="Query results"
		className="h-[45%] min-h-40 max-h-[65%] shrink-0 border-t border-border flex flex-col bg-background text-foreground w-full"
	>
		<header className="h-7 shrink-0 flex items-center justify-between border-b border-border pl-2 text-xs text-muted-foreground">
			Results
			<Button
				type="button"
				variant="ghost"
				size="icon-sm"
				aria-label="Close the results"
				onClick={execution.reset}
			>
				<X />
			</Button>
		</header>
		<div className="flex-1 min-h-0 overflow-auto w-full">
			{execution.status === "pending" && (
				<div className="flex items-center justify-center h-full">
					<Spinner
						size="size-8"
						color="bg-[#d4d4d4]"
					/>
				</div>
			)}
			{execution.status === "error" && (
				<QueryError
					error={execution.error}
					query={execution.variables}
				/>
			)}
			{execution.status === "success" && (
				<QueryResult
					result={execution.data}
					view={view}
				/>
			)}
		</div>
	</section>
);
