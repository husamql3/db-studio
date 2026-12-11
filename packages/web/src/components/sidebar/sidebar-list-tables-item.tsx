import type { TableInfoSchemaType } from "@db-studio/shared/types";
import { Kbd } from "@db-studio/ui/kbd";
import { cn } from "@db-studio/ui/utils";
import { Link } from "@tanstack/react-router";
import { SidebarListTablesMenu } from "@/components/sidebar/sidebar-list-tables-menu";
import { SidebarRow } from "@/components/sidebar/sidebar-row";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { tableLink, tableViewOf, useOpenTable, useSection } from "@/lib/sections";

export const SidebarListTablesItem = ({
	tableName,
	rowCount,
	rowCountEstimated,
	schemaName,
	showSchemaName,
}: TableInfoSchemaType & { showSchemaName: boolean }) => {
	const view = tableViewOf(useSection());
	const openTable = useOpenTable();
	const defaultSchema = useDatabaseEngine()?.defaultSchema;

	// A link without a schema predates it and matches every same-named table.
	const isActive =
		openTable?.tableName === tableName &&
		(openTable.schemaName === undefined || openTable.schemaName === schemaName);

	const label = (
		<span className="flex-1 truncate">
			{showSchemaName && schemaName && schemaName !== defaultSchema && (
				<span className="text-muted-foreground/60">{schemaName}.</span>
			)}
			{tableName}
		</span>
	);

	return (
		<li className="group">
			<SidebarRow
				isActive={isActive}
				className="gap-0.5"
			>
				<div>
					<Link
						{...tableLink({ tableName, schemaName }, view)}
						className="flex-1 flex items-center gap-1 min-w-0 focus:outline-none"
					>
						{label}
					</Link>
					<div className="flex items-center gap-1 h-5 shrink-0">
						<div
							className={cn(
								isActive
									? "opacity-100"
									: "opacity-0 group-hover:opacity-100 focus-within:opacity-100",
							)}
						>
							<SidebarListTablesMenu
								tableName={tableName}
								schemaName={schemaName}
							/>
						</div>
						<Kbd>
							{rowCountEstimated && "~"}
							{rowCount}
						</Kbd>
					</div>
				</div>
			</SidebarRow>
		</li>
	);
};
