import { Button } from "@db-studio/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from "@db-studio/ui/dropdown-menu";
import { Download, EllipsisVertical } from "lucide-react";
import { type TableAction, useTableActions } from "@/features/tables";

const ActionItem = ({ action }: { action: TableAction }) => (
	<DropdownMenuItem
		variant={action.group === "delete" ? "destructive" : "default"}
		onClick={action.run}
		disabled={Boolean(action.disabledReason)}
		title={action.disabledReason}
	>
		<action.icon className="size-4" />
		{action.label}
	</DropdownMenuItem>
);

export const SidebarListTablesMenu = ({
	tableName,
	schemaName,
}: {
	tableName: string;
	schemaName?: string;
}) => {
	const actions = useTableActions({ tableName, schemaName });

	const items = (group: TableAction["group"]) =>
		actions
			.filter((action) => action.group === group)
			.map((action) => (
				<ActionItem
					key={action.id}
					action={action}
				/>
			));

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					size="icon-sm"
					aria-label={`Actions for ${tableName}`}
					onClick={(e) => {
						// The row is a link: opening the menu must not navigate.
						e.stopPropagation();
						e.preventDefault();
					}}
					onPointerDown={(e) => e.stopPropagation()}
				>
					<EllipsisVertical />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				className="w-56"
				align="start"
			>
				<DropdownMenuGroup>{items("copy")}</DropdownMenuGroup>
				<DropdownMenuSeparator />
				<DropdownMenuGroup>
					{items("change")}
					<DropdownMenuSub>
						<DropdownMenuSubTrigger>
							<Download className="size-4" />
							Export data
						</DropdownMenuSubTrigger>
						<DropdownMenuSubContent>{items("export")}</DropdownMenuSubContent>
					</DropdownMenuSub>
				</DropdownMenuGroup>
				<DropdownMenuSeparator />
				<DropdownMenuGroup>{items("delete")}</DropdownMenuGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
};
