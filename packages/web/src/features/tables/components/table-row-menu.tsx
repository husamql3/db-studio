import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuSeparator,
	ContextMenuTrigger,
} from "@db-studio/ui/context-menu";
import { Braces, CopyPlus, FileCode, Filter } from "lucide-react";
import type { ReactNode } from "react";
import { openAddRecord } from "@/features/records";
import type { TableRecord } from "@/features/tables/table.types";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useTableCols } from "@/hooks/use-table-cols";
import { cellText } from "@/utils/cell-codec";
import { copyText } from "@/utils/copy-text";
import { toDateValue } from "@/utils/date-values";
import type { TableRef } from "@/utils/table-id";
import { useGridUrl } from "../hooks/use-grid-url";
import { useTableCapabilities } from "../hooks/use-table-capabilities";
import { toDuplicateValues, toInsertStatement } from "../utils/row-actions";

/** How JSON writes a JS Date, which is how drivers that parse dates (pg) hand them over. */
const DATE_JSON = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/**
 * Right-click actions for the row under the pointer; `row` is undefined until one is chosen.
 * `columnId` is the data column under the pointer, if any.
 */
export const TableRowMenu = ({
	tableName,
	schemaName,
	row,
	columnId,
	onOpenChange,
	children,
}: TableRef & {
	row: TableRecord | undefined;
	columnId?: string;
	onOpenChange: (open: boolean) => void;
	children: ReactNode;
}) => {
	const { tableCols } = useTableCols({ tableName, schemaName });
	const engine = useDatabaseEngine();
	const dialect = engine?.sqlInsert;
	const { insertReason } = useTableCapabilities();
	const { filters, applyFilters } = useGridUrl();

	const cellValue = row && columnId ? row[columnId] : undefined;
	const column = tableCols?.find((col) => col.columnName === columnId);

	// A DATE arrives as the UTC instant of local midnight, the previous day east of UTC, and a
	// timestamp as its wall-clock time shifted to UTC: filter on the value the column holds.
	const filterValue =
		column?.dataType === "date" && typeof cellValue === "string" && DATE_JSON.test(cellValue)
			? toDateValue(new Date(cellValue), column.dataTypeLabel)
			: cellText(cellValue);

	// "=" matches a scalar exactly; NULL and JSON values need other operators.
	const canFilterByValue =
		cellValue !== null && cellValue !== undefined && typeof cellValue !== "object";

	return (
		<ContextMenu onOpenChange={onOpenChange}>
			<ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
			{row ? (
				<ContextMenuContent>
					<ContextMenuItem
						onClick={() => copyText(JSON.stringify(row, null, 2), "Row copied as JSON")}
					>
						<Braces className="size-4" />
						Copy row as JSON
					</ContextMenuItem>
					{dialect ? (
						<ContextMenuItem
							onClick={() =>
								copyText(
									toInsertStatement({ tableName, schemaName, row, dialect }),
									"Row copied as SQL INSERT",
								)
							}
						>
							<FileCode className="size-4" />
							Copy as SQL INSERT
						</ContextMenuItem>
					) : null}
					<ContextMenuItem
						disabled={Boolean(insertReason) || !tableCols}
						onClick={() => {
							if (!tableCols) return;
							openAddRecord(toDuplicateValues(row, tableCols));
						}}
					>
						<CopyPlus className="size-4" />
						Duplicate row
					</ContextMenuItem>
					{columnId && engine?.filterSort !== false ? (
						<>
							<ContextMenuSeparator />
							<ContextMenuItem
								disabled={!canFilterByValue}
								onClick={() =>
									applyFilters([
										...filters.filter((filter) => filter.columnName !== columnId),
										{ columnName: columnId, operator: "=", value: filterValue },
									])
								}
							>
								<Filter className="size-4" />
								Filter by this value
							</ContextMenuItem>
						</>
					) : null}
				</ContextMenuContent>
			) : null}
		</ContextMenu>
	);
};
