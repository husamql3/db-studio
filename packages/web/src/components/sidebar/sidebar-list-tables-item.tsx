import { Kbd } from "@db-studio/ui/kbd";
import { cn } from "@db-studio/ui/utils";
import { Link } from "@tanstack/react-router";
import { SidebarRow } from "@/components/sidebar-row";
import { SidebarListTablesMenu } from "@/components/sidebar/sidebar-list-tables-menu";
import { tableLink, tableViewOf, useIsOpenTable, useSection } from "@/lib/sections";
import type { ListedTable } from "@/shared/api";

export const SidebarListTablesItem = ({
	tableName,
	rowCount,
	rowCountEstimated,
	schemaName,
	schemaPrefix,
}: ListedTable & { schemaPrefix: string | undefined }) => {
	const view = tableViewOf(useSection());
	const isActive = useIsOpenTable({ tableName, schemaName });

	const label = (
		<span className="flex-1 truncate">
			{schemaPrefix && <span className="text-muted-foreground/60">{schemaPrefix}</span>}
			{tableName}
		</span>
	);

	return (
		<li className="group">
			<SidebarRow
				isActive={isActive}
				// The row is a div, so it shows keyboard focus on its link.
				className="gap-0.5 has-[a:focus-visible]:bg-sidebar-accent has-[a:focus-visible]:text-sidebar-accent-foreground"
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
