import { cn } from "@db-studio/ui/utils";
import { useNavigate } from "@tanstack/react-router";
import { formatDistanceToNowStrict } from "date-fns";
import { useState } from "react";
import { FolderToggleButton } from "@/components/sidebar/folder-toggle-button";
import { sendToRunner, useQueryHistoryStore } from "@/features/query-runner";

/** The runner's recent executions; clicking one loads it into the scratchpad without running it. */
export const SidebarListHistory = () => {
	const navigate = useNavigate();
	const { entries, clearHistory } = useQueryHistoryStore();
	const [isExpanded, setIsExpanded] = useState(true);

	return (
		<>
			<FolderToggleButton
				name="History"
				isExpanded={isExpanded}
				onToggle={() => setIsExpanded(!isExpanded)}
				count={entries.length}
			/>

			{isExpanded && (
				<>
					{entries.map((entry) => (
						<button
							key={entry.query}
							type="button"
							title={entry.query}
							// Handed over once on `/runner`, so it lands in the scratchpad, not in an open saved query.
							onClick={() =>
								void navigate({ to: "/runner" }).then(() => sendToRunner(entry.query))
							}
							className={cn(
								"w-full flex flex-col gap-0.5 pl-4 pr-2 py-1.5 text-left text-sm transition-colors focus:outline-none",
								"text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/50 focus:bg-sidebar-accent focus:text-sidebar-accent-foreground",
							)}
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
