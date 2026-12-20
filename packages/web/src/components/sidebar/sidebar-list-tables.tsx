import { Button } from "@db-studio/ui/button";
import { Spinner } from "@db-studio/ui/spinner";
import { SidebarListTablesItem } from "@/components/sidebar/sidebar-list-tables-item";
import type { useSchemaChoice } from "@/hooks/use-schema-choice";
import { useTablesList } from "@/hooks/use-tables-list";
import { apiErrorMessage } from "@/shared/api";
import { tableId } from "@/utils/table-id";

export const SIDEBAR_TABLES_LIST_ID = "sidebar-tables-list";

// ArrowUp/ArrowDown step through the table links; ArrowUp on the first returns to the search.
const handleListKeyDown = (event: React.KeyboardEvent<HTMLUListElement>) => {
	if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;

	const links = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>("a"));
	const index = links.findIndex((link) => link === document.activeElement);

	if (index === -1) return;

	event.preventDefault();
	const next = links[index + (event.key === "ArrowDown" ? 1 : -1)];

	if (next) {
		next.focus();
	} else if (event.key === "ArrowUp") {
		document
			.querySelector<HTMLInputElement>(`[aria-controls="${SIDEBAR_TABLES_LIST_ID}"]`)
			?.focus();
	}
};

export const SidebarListTables = ({
	search,
	schemaPrefix,
	inSchema,
}: Pick<ReturnType<typeof useSchemaChoice>, "schemaPrefix" | "inSchema"> & {
	search: string;
}) => {
	const {
		tablesList = [],
		isLoadingTablesList,
		errorTablesList,
		isFetchingTablesList,
		refetchTablesList,
	} = useTablesList();

	const filteredTables = tablesList.filter(
		(table) =>
			inSchema(table.schemaName) &&
			table.tableName.toLowerCase().includes(search.toLowerCase()),
	);

	if (isLoadingTablesList) {
		return (
			<div className="flex-1 h-full overflow-y-auto pb-3 flex items-center justify-center">
				<Spinner size="size-6" />
			</div>
		);
	}

	if (errorTablesList) {
		const { status } = errorTablesList;

		return (
			<div
				role="alert"
				className="flex-1 h-full flex flex-col items-center justify-center gap-2 px-4 pb-3 text-center text-xs"
			>
				<p className="font-medium">
					{/* The server answers 503 when the database refuses, drops or times out the connection. */}
					{status === 503 ? "Database unreachable" : "Could not load tables"}
				</p>
				<p className="text-muted-foreground break-words">
					{apiErrorMessage(errorTablesList, "Something went wrong")}
				</p>
				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={isFetchingTablesList}
					onClick={() => void refetchTablesList()}
				>
					Retry
				</Button>
			</div>
		);
	}

	return (
		<div className="flex-1 overflow-y-auto pb-3">
			{filteredTables.length > 0 ? (
				<ul
					id={SIDEBAR_TABLES_LIST_ID}
					onKeyDown={handleListKeyDown}
				>
					{filteredTables.map((table) => (
						<SidebarListTablesItem
							key={tableId(table)}
							schemaName={table.schemaName}
							schemaPrefix={schemaPrefix(table.schemaName)}
							tableName={table.tableName}
							rowCount={table.rowCount}
							rowCountEstimated={table.rowCountEstimated}
						/>
					))}
				</ul>
			) : search ? (
				<div className="flex-1 overflow-y-auto pb-3 h-full flex items-center justify-center">
					No tables match “{search}”
				</div>
			) : (
				<div className="flex-1 overflow-y-auto pb-3 h-full flex items-center justify-center">
					No tables available
				</div>
			)}
		</div>
	);
};
