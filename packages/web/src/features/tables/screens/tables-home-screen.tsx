import { Button } from "@db-studio/ui/button";
import { Link, Navigate } from "@tanstack/react-router";
import { Play, Plus, SquareTerminal } from "lucide-react";
import { useSchemaLockReason } from "@/features/connections";
import { useActiveConnection, useDatabaseEngine } from "@/hooks/use-database-engine";
import { useTablesList } from "@/hooks/use-tables-list";
import { tableLink } from "@/lib/sections";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { openInRunner } from "@/stores/runner-request.store";
import { tableId } from "@/utils/table-id";
import { lastTableKey, useLastTableStore } from "../stores/last-table.store";

/**
 * `/` and `/table`: opens the table last opened on this connection, else the first one with rows (by
 * the counts the sidebar shows), else the first one, or offers first steps when there is none.
 */
export const TablesHomeScreen = () => {
	const { tablesList } = useTablesList();
	const engine = useDatabaseEngine();
	const { openOverlay } = useOverlayStore();
	const schemaLock = useSchemaLockReason();
	const { selectedDatabase } = useDatabaseStore();
	const savedConnectionId = useActiveConnection()?.id;
	const { lastTables } = useLastTableStore();

	const lastId =
		savedConnectionId && selectedDatabase
			? lastTables[lastTableKey(savedConnectionId, selectedDatabase)]
			: undefined;

	// The table the user left off on, while it still exists; else the first one with rows.
	const table =
		tablesList?.find((t) => tableId(t) === lastId) ??
		tablesList?.find((t) => t.rowCount > 0) ??
		tablesList?.[0];

	if (table) {
		return (
			<Navigate
				{...tableLink(table)}
				replace
			/>
		);
	}

	// Loading or failed: the sidebar already says so.
	if (!tablesList) return <main className="flex-1" />;

	return (
		<main className="flex-1 flex flex-col items-center justify-center gap-4">
			<p className="text-sm text-muted-foreground">No tables in this database</p>
			<div className="flex flex-wrap justify-center gap-2">
				{engine && (
					<Button
						size="lg"
						onClick={() => openInRunner(engine.exampleQuery, { run: true, example: true })}
					>
						<Play />
						Run example query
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
