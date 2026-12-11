import { Button } from "@db-studio/ui/button";
import { Link, Navigate } from "@tanstack/react-router";
import { Plus, SquareTerminal } from "lucide-react";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useTablesList } from "@/hooks/use-tables-list";
import { useOverlayStore } from "@/stores/overlay.store";
import { CONSTANTS } from "@/utils/constants";
import { useTableCapabilities } from "../hooks/use-table-capabilities";

/** `/` and `/table`: opens the first table, or offers first steps when there is none. */
export const TablesHomeScreen = () => {
	const { tablesList } = useTablesList();
	const engine = useDatabaseEngine();
	const { openOverlay } = useOverlayStore();
	const { schemaReason } = useTableCapabilities();
	const [first] = tablesList ?? [];

	if (first) {
		return (
			<Navigate
				to="/table/$table"
				params={{ table: first.tableName }}
				search={{ [CONSTANTS.TABLE_SCHEMA]: first.schemaName }}
				replace
			/>
		);
	}

	// Loading or failed: the sidebar already says so.
	if (!tablesList) return <main className="flex-1" />;

	return (
		<main className="flex-1 flex flex-col items-center justify-center gap-4">
			<p className="text-sm text-muted-foreground">No tables in this database</p>
			<div className="flex gap-2">
				{engine?.schemaMutation !== false && (
					<Button
						size="lg"
						onClick={() => openOverlay("table-builder.create-table")}
						disabled={Boolean(schemaReason)}
						title={schemaReason}
					>
						<Plus />
						Create table
					</Button>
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
