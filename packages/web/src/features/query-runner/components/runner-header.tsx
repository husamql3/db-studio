import type { ExecuteQueryResult } from "@db-studio/shared/types";
import { Button } from "@db-studio/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@db-studio/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@db-studio/ui/tooltip";
import {
	AlignLeft,
	Braces,
	Command,
	CornerDownLeft,
	Heart,
	Save,
	Sparkles,
	Table,
	Zap,
} from "lucide-react";
import { useQueryState } from "nuqs";
import { askAssistant, draftQueryWithAssistant } from "@/features/ai-assistant";
import { isMac } from "@/lib/platform";
import { RUNNER_STATE_KEYS } from "../constants";

export const RunnerHeader = ({
	isExecutingQuery,
	handleButtonClick,
	handleFormatQuery,
	handleSaveQuery,
	handleFavorite,
	isFavorite,
	queryId,
	hasUnsavedChanges,
	queryResult,
	currentQuery,
	hasSelection,
	minimal = false,
}: {
	isExecutingQuery: boolean;
	handleButtonClick: () => void;
	handleFormatQuery: () => void;
	handleSaveQuery: () => void;
	handleFavorite: () => void;
	isFavorite: boolean;
	queryId: string;
	hasUnsavedChanges: boolean;
	queryResult: ExecuteQueryResult | null;
	currentQuery: string;
	/** Text is highlighted in the editor, so Run runs only that. */
	hasSelection: boolean;
	/** Hides the actions that only apply to saved runner queries (and Generate). */
	minimal?: boolean;
}) => {
	const [showAs, setShowAs] = useQueryState(RUNNER_STATE_KEYS.SHOW_AS, {
		defaultValue: "table",
	});

	return (
		<header className="max-h-8 overflow-hidden border-b border-border w-full flex items-center justify-between bg-background text-foreground sticky top-0 left-0 right-0 z-0">
			<div className="flex items-center">
				<Button
					size="segment"
					type="button"
					variant="default"
					className="border-l-0 border-r border-border bg-green-700 text-white hover:bg-green-800 disabled:opacity-50"
					onClick={handleButtonClick}
					disabled={isExecutingQuery}
					aria-label={hasSelection ? "Run selection" : "Run"}
				>
					{hasSelection ? "Run selection" : "Run"}
					{isMac ? <Command className="size-3" /> : <span className="text-xs">Ctrl</span>}
					<CornerDownLeft className="size-3" />
				</Button>

				{!minimal && (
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
				)}

				<Tooltip>
					<TooltipTrigger asChild>
						<Button
							size="segment"
							type="button"
							variant="ghost"
							className="border-l-0 border-r border-border"
							aria-label="Optimize the query with AI"
							disabled={!currentQuery.trim() || isExecutingQuery}
							onClick={() =>
								askAssistant(
									`Suggest a faster, clearer version of this query. Explain the tradeoffs and return the complete query in a fenced code block.\n\n${currentQuery}`,
								)
							}
						>
							<Zap />
						</Button>
					</TooltipTrigger>
					<TooltipContent>Optimize with AI</TooltipContent>
				</Tooltip>

				{!minimal && (
					<>
						<Button
							size="segment"
							type="button"
							variant="ghost"
							className="border-l-0 border-r border-border text-muted-foreground hover:text-foreground hover:bg-muted/60"
							aria-label="Format the query"
							onClick={handleFormatQuery}
						>
							Format <AlignLeft />
						</Button>

						<Button
							size="segment"
							type="button"
							variant="ghost"
							className="border-l-0 border-r border-border text-muted-foreground hover:text-foreground hover:bg-muted/60"
							aria-label="Save the query"
							onClick={handleSaveQuery}
						>
							Save <Save />
						</Button>

						<Button
							size="segment"
							type="button"
							variant="ghost"
							className="border-l-0 border-r border-border text-muted-foreground hover:text-foreground hover:bg-muted/60"
							aria-label="Favorite the query"
							onClick={handleFavorite}
						>
							{isFavorite ? <Heart className="fill-current" /> : <Heart />}
						</Button>
					</>
				)}

				{queryId && hasUnsavedChanges && (
					<span className="text-xs px-2 text-muted-foreground">Unsaved changes</span>
				)}
			</div>

			<div className="flex items-center">
				{queryResult && (
					<div className="flex items-center gap-1 px-2">
						<span className="text-xs text-muted-foreground">
							{queryResult.duration.toFixed(2)}ms
						</span>
						<span className="text-xs text-muted-foreground">•</span>
						<span className="text-xs text-muted-foreground">{queryResult.rowCount} rows</span>
					</div>
				)}

				<ToggleGroup
					type="single"
					variant="ghost"
					onValueChange={(value) => {
						// Clicking the active view sends "", which would leave neither view selected.
						if (value) setShowAs(value);
					}}
					value={showAs}
					className="h-8! rounded-none! border-l! border-border!"
				>
					<Tooltip>
						<TooltipTrigger asChild>
							<ToggleGroupItem
								value="table"
								aria-label="Toggle table"
								className="rounded-none! h-8! aspect-square!"
								data-selected={showAs === "table"}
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
								data-selected={showAs === "json"}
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
};
