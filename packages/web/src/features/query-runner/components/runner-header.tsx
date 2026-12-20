import type { ExecuteQueryResult } from "@db-studio/shared/types";
import { Button } from "@db-studio/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@db-studio/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@db-studio/ui/tooltip";
import { Braces, Command, CornerDownLeft, Sparkles, Table, Zap } from "lucide-react";
import type { ReactNode } from "react";
import { askAssistant, draftQueryWithAssistant } from "@/stores/assistant-request.store";
import { isMac } from "@/utils/platform";
import { RESULT_VIEWS, type ResultView } from "../utils/result-view";

export const RunnerHeader = ({
	query,
	isExecuting,
	result,
	view,
	onViewChange,
	onRun,
	hasSelection = false,
	children,
}: {
	query: string;
	isExecuting: boolean;
	result: ExecuteQueryResult | undefined;
	view: ResultView;
	onViewChange: (view: ResultView) => void;
	onRun: () => void;
	/** Text is highlighted in the editor, so Run runs only that. */
	hasSelection?: boolean;
	children?: ReactNode;
}) => (
	<header className="max-h-8 overflow-hidden border-b border-border w-full flex items-center justify-between bg-background text-foreground sticky top-0 left-0 right-0 z-0">
		<div className="flex items-center">
			<Button
				size="segment"
				type="button"
				variant="default"
				className="border-l-0 border-r border-border bg-green-700 text-white hover:bg-green-800 disabled:opacity-50"
				onClick={onRun}
				disabled={isExecuting}
				aria-label={hasSelection ? "Run selection" : "Run"}
			>
				{hasSelection ? "Run selection" : "Run"}
				{isMac ? <Command className="size-3" /> : <span className="text-xs">Ctrl</span>}
				<CornerDownLeft className="size-3" />
			</Button>

			<Tooltip>
				<TooltipTrigger asChild>
					<Button
						size="segment"
						type="button"
						variant="ghost"
						className="border-l-0 border-r border-border"
						aria-label="Generate a query with AI"
						onClick={draftQueryWithAssistant}
					>
						<Sparkles />
					</Button>
				</TooltipTrigger>
				<TooltipContent>Generate with AI</TooltipContent>
			</Tooltip>

			<Tooltip>
				<TooltipTrigger asChild>
					<Button
						size="segment"
						type="button"
						variant="ghost"
						className="border-l-0 border-r border-border"
						aria-label="Optimize the query with AI"
						disabled={!query.trim() || isExecuting}
						onClick={() =>
							askAssistant(
								`Suggest a faster, clearer version of this query. Explain the tradeoffs and return the complete query in a fenced code block.\n\n${query}`,
							)
						}
					>
						<Zap />
					</Button>
				</TooltipTrigger>
				<TooltipContent>Optimize with AI</TooltipContent>
			</Tooltip>

			{children}
		</div>

		<div className="flex items-center">
			{result && (
				<div className="flex items-center gap-1 px-2">
					<span className="text-xs text-muted-foreground">{result.duration.toFixed(2)}ms</span>
					<span className="text-xs text-muted-foreground">•</span>
					<span className="text-xs text-muted-foreground">{result.rowCount} rows</span>
				</div>
			)}

			<ToggleGroup
				type="single"
				variant="ghost"
				onValueChange={(value) => {
					// Clicking the active view sends "", which would leave neither view selected.
					const next = RESULT_VIEWS.find((view) => view === value);

					if (next) onViewChange(next);
				}}
				value={view}
				className="h-8! rounded-none! border-l! border-border!"
			>
				<Tooltip>
					<TooltipTrigger asChild>
						<ToggleGroupItem
							value="table"
							aria-label="Toggle table"
							className="rounded-none! h-8! aspect-square!"
							data-selected={view === "table"}
						>
							<Table />
						</ToggleGroupItem>
					</TooltipTrigger>
					<TooltipContent>
						<p>View as a table</p>
					</TooltipContent>
				</Tooltip>

				<Tooltip>
					<TooltipTrigger asChild>
						<ToggleGroupItem
							value="json"
							aria-label="Toggle JSON"
							className="rounded-none! h-8! aspect-square!"
							data-selected={view === "json"}
						>
							<Braces />
						</ToggleGroupItem>
					</TooltipTrigger>
					<TooltipContent>
						<p>View as a JSON</p>
					</TooltipContent>
				</Tooltip>
			</ToggleGroup>
		</div>
	</header>
);
