import { Button } from "@db-studio/ui/button";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@db-studio/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@db-studio/ui/tooltip";
import { cn } from "@db-studio/ui/utils";
import { useRouter } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { ConnectionMenu } from "@/features/connections";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useDatabasesList } from "@/hooks/use-databases-list";
import { homePath } from "@/lib/sections";
import { type ApiError, apiErrorMessage } from "@/shared/api";
import { useDatabaseStore } from "@/stores/database.store";

declare module "@tanstack/react-router" {
	interface HistoryState {
		/** The database a switch from the sidebar footer moves to. */
		database?: string;
	}
}

/** One line: `● connection / database ⌄ ⟳`. The connection opens the switch menu. */
export function SidebarFooter() {
	const { databases, isLoadingDatabases, refetchDatabases, isRefetchingDatabases } =
		useDatabasesList();

	const { selectedDatabase, setSelectedDatabase } = useDatabaseStore();
	const engine = useDatabaseEngine();
	const router = useRouter();
	const busy = isLoadingDatabases || isRefetchingDatabases;

	// The unsaved-row guard may block the move, and a blocked navigation's promise settles only
	// when a later one commits. So the database changes only if the location that committed is
	// this switch's.
	const handleDatabaseChange = async (value: string) => {
		await router.navigate({ to: homePath(engine), search: {}, state: { database: value } });

		if (router.state.location.state.database === value) setSelectedDatabase(value);
	};

	const handleRefresh = () =>
		toast.promise(refetchDatabases({ throwOnError: true }), {
			success: "Databases refreshed",
			error: (error: ApiError) => apiErrorMessage(error, "Failed to refresh databases"),
		});

	return (
		<div className="mt-auto flex h-11 items-center gap-0.5 border-t border-sidebar-border bg-sidebar px-2 text-sidebar-foreground">
			<ConnectionMenu databasesCount={databases?.length ?? 0} />
			<span
				aria-hidden
				className="text-xs text-muted-foreground/50"
			>
				/
			</span>
			<Select
				value={selectedDatabase || ""}
				onValueChange={handleDatabaseChange}
			>
				<SelectTrigger
					variant="outline"
					aria-label="Database"
					disabled={busy}
					className="h-7 min-w-0 flex-1 border-0 px-2 font-mono shadow-none hover:bg-muted/60"
				>
					<SelectValue placeholder="Select database…" />
				</SelectTrigger>
				<SelectContent>
					{databases?.map((db) => (
						<SelectItem
							key={db.name}
							value={db.name}
							className="font-mono text-xs"
						>
							{db.name}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			<Tooltip>
				<TooltipTrigger asChild>
					<Button
						variant="ghost"
						size="icon-sm"
						aria-label="Refresh databases"
						onClick={handleRefresh}
						disabled={busy}
					>
						<RefreshCw className={cn(busy && "animate-spin")} />
					</Button>
				</TooltipTrigger>
				<TooltipContent>Refresh databases</TooltipContent>
			</Tooltip>
		</div>
	);
}
