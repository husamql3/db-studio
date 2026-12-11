import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuTrigger,
} from "@db-studio/ui/context-menu";
import { Braces, CopyPlus, FileCode } from "lucide-react";
import type { ReactNode } from "react";
import { openAddRecord } from "@/features/records";
import type { TableRecord } from "@/features/tables/table.types";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useTableCols } from "@/hooks/use-table-cols";
import { copyText } from "@/utils/copy-text";
import type { TableRef } from "@/utils/table-id";
import { useTableCapabilities } from "../hooks/use-table-capabilities";
import { toDuplicateValues, toInsertStatement } from "../utils/row-actions";

/** Right-click actions for the row under the pointer; `row` is undefined until one is chosen. */
export const TableRowMenu = ({
	tableName,
	schemaName,
	row,
	onOpenChange,
	children,
}: TableRef & {
	row: TableRecord | undefined;
	onOpenChange: (open: boolean) => void;
	children: ReactNode;
}) => {
	const { tableCols } = useTableCols({ tableName, schemaName });
	const dialect = useDatabaseEngine()?.sqlInsert;
	const { insertReason } = useTableCapabilities();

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
				</ContextMenuContent>
			) : null}
		</ContextMenu>
	);
};
