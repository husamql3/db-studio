import { Button } from "@db-studio/ui/button";
import { Link, Navigate } from "@tanstack/react-router";
import { Plus, SquareTerminal } from "lucide-react";
import { useSchemaLockReason } from "@/features/connections";
import { useTablesList } from "@/hooks/use-tables-list";
import { tableLink } from "@/lib/sections";
import { useOverlayStore } from "@/stores/overlay.store";

/** `/` and `/table`: opens the first table, or offers first steps when there is none. */
export const TablesHomeScreen = () => {
	const { tablesList } = useTablesList();
	const { openOverlay } = useOverlayStore();
	const schemaLock = useSchemaLockReason();
	const [first] = tablesList ?? [];

	if (first) {
		return (
			<Navigate
				{...tableLink(first)}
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
				<Button
					size="lg"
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
