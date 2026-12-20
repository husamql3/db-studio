import { useNavigate } from "@tanstack/react-router";
import { formatDistanceToNowStrict } from "date-fns";
import { useState } from "react";
import { SidebarRow } from "@/components/sidebar-row";
import { useQueryHistoryStore } from "@/features/query-runner";
import { openInRunner } from "@/stores/runner-request.store";
import { QueryGroupHeader } from "./query-folder";

/** The runner's recent executions; clicking one loads it into the scratchpad without running it. */
export const QueryHistoryList = () => {
	const navigate = useNavigate();
	const { entries, clearHistory } = useQueryHistoryStore();
	const [isExpanded, setIsExpanded] = useState(true);

	return (
		<>
			<QueryGroupHeader
				name="History"
				isExpanded={isExpanded}
				onClick={() => setIsExpanded(!isExpanded)}
				count={entries.length}
			/>

			{isExpanded && (
				<>
					{entries.map((entry) => (
						<SidebarRow
							key={entry.query}
							className="flex-col items-start gap-0.5"
						>
							<button
								type="button"
								title={entry.query}
								// On `/runner` first, so it lands in the scratchpad, not in an open saved query.
								onClick={() =>
									void navigate({ to: "/runner" }).then(() => openInRunner(entry.query))
								}
							>
								<span className="w-full truncate">{entry.query}</span>
								<span className="text-xs text-muted-foreground">
									{entry.error ? (
										<span className="text-destructive">Error</span>
									) : (
										`${entry.rowCount ?? 0} rows · ${entry.durationMs?.toFixed(2) ?? "–"}ms`
									)}
									{` · ${
										Date.now() - entry.executedAt < 60_000
											? "just now"
											: formatDistanceToNowStrict(entry.executedAt, { addSuffix: true })
									}`}
								</span>
							</button>
						</SidebarRow>
					))}

					{entries.length > 0 && (
						<button
							type="button"
							onClick={clearHistory}
							className="w-full pl-4 pr-2 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:text-foreground focus:outline-none focus-visible:text-foreground"
						>
							Clear history
						</button>
					)}
				</>
			)}
		</>
	);
};
