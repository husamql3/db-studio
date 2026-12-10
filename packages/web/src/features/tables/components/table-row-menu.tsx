import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuSeparator,
	ContextMenuTrigger,
} from "@db-studio/ui/context-menu";
import { Braces, CopyPlus, FileCode, Filter } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { useIsReadOnlyConnection } from "@/features/connections";
import { openAddRecord } from "@/features/records";
import type { TableRecord } from "@/features/tables/table.type";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useTableCols } from "@/hooks/use-table-cols";
import { useTableSchemaName } from "@/hooks/use-table-schema-name";
import { toDateValue } from "@/utils/date-values";
import { formatCellValue } from "@/utils/format-cell-value";
import { useTableFilters } from "../hooks/use-grid-page";
import { toDuplicateValues, toInsertStatement } from "../utils/row-actions";
import { copyTextToClipboard } from "../utils/row-details-utils";

/** How JSON writes a JS Date, which is how drivers that parse dates (pg) hand them over. */
const DATE_JSON = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

const copy = (text: string, success: string) =>
	toast.promise(copyTextToClipboard(text), {
		success,
		error: "Could not write to the clipboard",
	});

/**
 * Right-click actions for the row under the pointer; `row` is undefined until one is chosen.
 * `columnId` is the data column under the pointer, if any.
 */
export const TableRowMenu = ({
	tableName,
	row,
	columnId,
	onOpenChange,
	children,
}: {
	tableName: string;
	row: TableRecord | undefined;
	columnId?: string;
	onOpenChange: (open: boolean) => void;
	children: ReactNode;
}) => {
	const schemaName = useTableSchemaName();
	const { tableCols } = useTableCols({ tableName, schemaName });
	const engine = useDatabaseEngine();
	const dialect = engine?.sqlInsert;
	const readOnly = useIsReadOnlyConnection();
	const { filters, applyFilters } = useTableFilters();

	const cellValue = row && columnId ? row[columnId] : undefined;
	const column = tableCols?.find((col) => col.columnName === columnId);

	// A DATE arrives as the UTC instant of local midnight, the previous day east of UTC, and a
	// timestamp as its wall-clock time shifted to UTC: filter on the value the column holds.
	const filterValue =
		column?.dataType === "date" && typeof cellValue === "string" && DATE_JSON.test(cellValue)
			? toDateValue(new Date(cellValue), column.dataTypeLabel)
			: formatCellValue(cellValue);

	// "=" matches a scalar exactly; NULL and JSON values need other operators.
	const canFilterByValue =
		cellValue !== null && cellValue !== undefined && typeof cellValue !== "object";

	return (
		<ContextMenu onOpenChange={onOpenChange}>
			<ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
			{row ? (
				<ContextMenuContent>
					<ContextMenuItem
						onClick={() => copy(JSON.stringify(row, null, 2), "Row copied as JSON")}
					>
						<Braces className="size-4" />
						Copy row as JSON
					</ContextMenuItem>
					{dialect ? (
						<ContextMenuItem
							onClick={() =>
								copy(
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
						disabled={readOnly || !tableCols}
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
