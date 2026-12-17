import { Button } from "@db-studio/ui/button";
import { Link, Navigate } from "@tanstack/react-router";
import { Play, Plus, RotateCw, SquareTerminal } from "lucide-react";
import { useSchemaLockReason } from "@/features/connections";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useTablesList } from "@/hooks/use-tables-list";
import { tableLink } from "@/lib/sections";
import { useOverlayStore } from "@/stores/overlay.store";
import { openInRunner } from "@/stores/runner-request.store";

/** Prefer a table with rows using only the counts already in the sidebar. */
export const TablesHomeScreen = () => {
	const { tablesList, errorTablesList, refetchTablesList } = useTablesList();
	const engine = useDatabaseEngine();
	const { openOverlay } = useOverlayStore();
	const schemaLock = useSchemaLockReason();
	const first = tablesList?.find((table) => table.rowCount > 0) ?? tablesList?.[0];

	if (first) {
		return (
			<Navigate
				{...tableLink(first)}
				replace
			/>
		);
	}

	if (!tablesList && !errorTablesList) {
		return (
			<main className="flex-1 grid place-items-center text-sm text-muted-foreground">
				<p role="status">Loading tables…</p>
			</main>
		);
	}

	return (
		<main className="flex-1 flex flex-col items-center justify-center gap-4">
			{errorTablesList ? (
				<div
					role="alert"
					className="max-w-md text-center text-sm"
				>
					<p className="font-medium">Connected, but couldn't load tables</p>
					<p className="mt-1 text-muted-foreground wrap-anywhere">{errorTablesList.message}</p>
				</div>
			) : (
				<p className="text-sm text-muted-foreground">No tables in this database</p>
			)}
			<div className="flex flex-wrap justify-center gap-2">
				{errorTablesList ? (
					<Button
						size="lg"
						onClick={() => void refetchTablesList()}
					>
						<RotateCw /> Retry
					</Button>
				) : (
					<>
						{engine && (
							<Button
								size="lg"
								onClick={() => openInRunner(engine.exampleQuery, { run: true, example: true })}
							>
								<Play /> Run example query
							</Button>
						)}
						<Button
							size="lg"
							variant="outline"
							onClick={() => openOverlay("table-builder.create-table")}
							disabled={Boolean(schemaLock)}
							title={schemaLock}
						>
							<Plus />
							Create table
						</Button>
					</>
				)}
				<Button
					asChild
					size="lg"
					variant="outline"
				>
					<Link to="/runner">
						<SquareTerminal />
						Open Query Runner
					</Link>
				</Button>
			</div>
		</main>
	);
};
