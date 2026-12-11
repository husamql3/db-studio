import type { ExecuteQueryResult } from "@db-studio/shared/types";
import { Button } from "@db-studio/ui/button";
import { Spinner } from "@db-studio/ui/spinner";
import JsonView from "@uiw/react-json-view";
import { vscodeTheme } from "@uiw/react-json-view/vscode";
import { X } from "lucide-react";
import { useQueryState } from "nuqs";
import { useMemo } from "react";
import { askAssistant } from "@/stores/assistant-request.store";
import { RUNNER_STATE_KEYS } from "../constants";
import { TableView } from "./table-view";

export const QueryResultContainer = ({
	results,
	isLoading,
	error,
	lastExecutedQuery,
	onClose,
}: {
	results: ExecuteQueryResult | null;
	isLoading: boolean;
	error: Error | null;
	lastExecutedQuery: string;
	onClose: () => void;
}) => {
	const [showAs] = useQueryState(RUNNER_STATE_KEYS.SHOW_AS);

	const renderResults = useMemo(() => {
		// Redis answers a failed command with 200 and the reply in `error`.
		const errorMessage = error?.message ?? results?.error;

		if (errorMessage) {
			return (
				<div className="flex h-full p-2">
					<div className="space-y-2 text-sm">
						<div className="whitespace-pre-wrap">Error: {errorMessage}</div>
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={!lastExecutedQuery.trim()}
							onClick={() =>
								askAssistant(
									`Fix this failing query. Explain the cause and return the complete corrected query in a fenced code block.\n\nQuery:\n${lastExecutedQuery}\n\nError:\n${errorMessage}`,
								)
							}
						>
							Suggest fix
						</Button>
					</div>
				</div>
			);
		}

		if (!results) {
			return <p className="p-2 text-sm">Run the query to see the results</p>;
		}

		if (results.rows.length > 0 && showAs === "json") {
			return (
				<div className="p-2">
					<JsonView
						value={results.rows}
						objectSortKeys={true}
						displayObjectSize={false}
						displayDataTypes={false}
						indentWidth={14}
						collapsed={2}
						shortenTextAfterLength={100}
						highlightUpdates={false}
						style={vscodeTheme}
						enableClipboard={false}
						className="size-full"
					/>
				</div>
			);
		}

		// Column headers stay visible for a read that matched nothing.
		if (results.rows.length > 0 || results.columns.length > 0) {
			return <TableView results={results} />;
		}

		return (
			<p className="p-2 text-sm font-mono whitespace-pre-wrap">
				{results.message ?? "0 rows returned"}
			</p>
		);
	}, [showAs, results, error, lastExecutedQuery]);

	return (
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
					onClick={onClose}
				>
					<X />
				</Button>
			</header>
			<div className="flex-1 min-h-0 overflow-auto w-full">
				{isLoading ? (
					<div className="flex items-center justify-center h-full">
						<Spinner
							size="size-8"
							color="bg-[#d4d4d4]"
						/>
					</div>
				) : (
					renderResults
				)}
			</div>
		</section>
	);
};
