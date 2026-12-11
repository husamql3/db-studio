import { Button } from "@db-studio/ui/button";
import { Spinner } from "@db-studio/ui/spinner";
import { cn } from "@db-studio/ui/utils";
import { Copy } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { QueryRunner } from "@/features/query-runner";
import { useDatabaseStore } from "@/stores/database.store";
import { useRoutines } from "../hooks/use-routines";
import { type RoutineSearch, routineId, routineSearch } from "../routine-search";
import { ROUTINE_TYPES } from "../routine-types";

const ScreenMessage = ({
	className,
	children,
}: {
	className?: string;
	children: ReactNode;
}) => (
	<div
		className={cn(
			"flex flex-1 items-center justify-center text-sm text-muted-foreground",
			className,
		)}
	>
		{children}
	</div>
);

export const RoutinesScreen = ({ selected }: { selected: RoutineSearch }) => {
	const { selectedDatabase } = useDatabaseStore();
	const { routines, isLoadingRoutines, errorRoutines } = useRoutines();
	const selectedId = routineId(selected);
	const routine = routines?.find((item) => routineId(routineSearch(item)) === selectedId);

	if (isLoadingRoutines) {
		return (
			<ScreenMessage>
				<Spinner size="size-6" />
			</ScreenMessage>
		);
	}

	if (errorRoutines) {
		return (
			<ScreenMessage className="text-destructive">
				Failed to load routines: {errorRoutines.message}
			</ScreenMessage>
		);
	}

	if (!selected.routine) return <ScreenMessage>Select a routine to open it</ScreenMessage>;

	if (!routine) return <ScreenMessage>This routine no longer exists</ScreenMessage>;

	// Without source (encrypted or wrapped routines) the runner still opens, to call the routine.
	const { definition } = routine;
	const TypeIcon = ROUTINE_TYPES[routine.routineType].icon;

	return (
		<div className="flex flex-1 flex-col overflow-hidden">
			<header className="flex h-8 shrink-0 items-center border-b border-border bg-background text-sm">
				<div className="flex min-w-0 flex-1 items-center gap-2 px-3">
					<TypeIcon
						aria-hidden="true"
						className="size-3.5 shrink-0 text-muted-foreground"
					/>
					<h1 className="truncate font-medium">
						{routine.schemaName && (
							<span className="text-muted-foreground/60">{routine.schemaName}.</span>
						)}
						{routine.routineName}
					</h1>
					<span className="truncate text-xs text-muted-foreground">
						({routine.signature ?? "…"}){routine.returnType && ` → ${routine.returnType}`}
					</span>
				</div>
				{routine.language && (
					<span className="shrink-0 px-2 text-xs text-muted-foreground">
						{routine.language}
					</span>
				)}
				{definition && (
					<Button
						size="segment"
						type="button"
						variant="ghost"
						className="border-r-0 border-l border-border text-muted-foreground hover:bg-muted/60 hover:text-foreground"
						aria-label="Copy the routine definition"
						onClick={() => {
							toast.promise(navigator.clipboard.writeText(definition), {
								success: "Routine code copied",
								error: "Could not write to the clipboard",
							});
						}}
					>
						Copy definition <Copy />
					</Button>
				)}
			</header>
			<QueryRunner
				key={`${selectedDatabase}:${selectedId}`}
				initialQuery={
					definition ??
					`-- The database does not expose the source of ${routine.routineName}.\n-- Call it here.\n`
				}
			/>
		</div>
	);
};
