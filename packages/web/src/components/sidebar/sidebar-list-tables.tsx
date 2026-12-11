import { Button } from "@db-studio/ui/button";
import { Spinner } from "@db-studio/ui/spinner";
import { useQueryState } from "nuqs";
import { useEffect, useMemo } from "react";
import { SidebarListTablesItem } from "@/components/sidebar/sidebar-list-tables-item";
import { EditTableSheet } from "@/features/schema";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useTablesList } from "@/hooks/use-tables-list";
import { type ApiError, apiErrorMessage } from "@/shared/api";
import { CONSTANTS } from "@/utils/constants";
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

export const SidebarListTables = () => {
	const [searchTerm] = useQueryState(CONSTANTS.SIDEBAR_SEARCH, {
		defaultValue: "",
	});

	const [selectedSchema, setSelectedSchema] = useQueryState(CONSTANTS.ACTIVE_SCHEMA, {
		defaultValue: CONSTANTS.ALL_SCHEMAS,
	});

	const engine = useDatabaseEngine();

	const {
		tablesList = [],
		isLoadingTablesList,
		errorTablesList,
		isFetchingTablesList,
		refetchTablesList,
	} = useTablesList();

	const schemas = useMemo(
		() =>
			Array.from(
				new Set(
					tablesList.reduce<string[]>((acc, table) => {
						if (table.schemaName) acc.push(table.schemaName);

						return acc;
					}, []),
				),
			).sort(),
		[tablesList],
	);

	const showSchemaDropdown = (engine?.schemaSelector ?? false) && schemas.length > 1;

	// One schema in view: the dropdown already names it, so the prefix only widens rows.
	const showSchemaName = selectedSchema === CONSTANTS.ALL_SCHEMAS && schemas.length > 1;

	const filteredTables = tablesList?.filter((table) => {
		const matchesSchema =
			selectedSchema === CONSTANTS.ALL_SCHEMAS || table.schemaName === selectedSchema;

		const matchesSearch = table.tableName.toLowerCase().includes(searchTerm.toLowerCase());

		return matchesSchema && matchesSearch;
	});

	useEffect(() => {
		if (
			!showSchemaDropdown ||
			selectedSchema === CONSTANTS.ALL_SCHEMAS ||
			schemas.includes(selectedSchema)
		) {
			return;
		}

		void setSelectedSchema(CONSTANTS.ALL_SCHEMAS);
	}, [schemas, selectedSchema, setSelectedSchema, showSchemaDropdown]);

	if (isLoadingTablesList) {
		return (
			<div className="flex-1 h-full overflow-y-auto pb-3 flex items-center justify-center">
				<Spinner size="size-6" />
			</div>
		);
	}

	if (errorTablesList) {
		// SAFETY: the error comes from an API request, and every failed request rejects with ApiError.
		const { status } = errorTablesList as ApiError;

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
		<>
			<div className="flex-1 overflow-y-auto pb-3">
				{filteredTables && filteredTables.length > 0 ? (
					<ul
						id={SIDEBAR_TABLES_LIST_ID}
						onKeyDown={handleListKeyDown}
					>
						{filteredTables?.map((table) => (
							<SidebarListTablesItem
								key={tableId(table)}
								schemaName={table.schemaName}
								showSchemaName={showSchemaName}
								tableName={table.tableName}
								rowCount={table.rowCount}
								rowCountEstimated={table.rowCountEstimated}
							/>
						))}
					</ul>
				) : searchTerm ? (
					<div className="flex-1 overflow-y-auto pb-3 h-full flex items-center justify-center">
						No tables match “{searchTerm}”
					</div>
				) : (
					<div className="flex-1 overflow-y-auto pb-3 h-full flex items-center justify-center">
						No tables available
					</div>
				)}
			</div>
			<EditTableSheet />
		</>
	);
};
