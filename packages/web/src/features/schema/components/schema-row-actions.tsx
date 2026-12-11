import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { Button } from "@db-studio/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@db-studio/ui/dropdown-menu";
import { EllipsisVertical, Pencil, Trash2, Type } from "lucide-react";
import { useSchemaLockReason } from "@/features/connections";
import { openDropColumn, openEditColumn, openRenameColumn } from "../stores/schema-edit.store";

export const SchemaRowActions = ({ col }: { col: ColumnInfoSchemaType }) => {
	const schemaLock = useSchemaLockReason();

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					size="icon-sm"
					aria-label={`Actions for column ${col.columnName}`}
					disabled={Boolean(schemaLock)}
					title={schemaLock}
				>
					<EllipsisVertical className="size-4" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="end"
				className="w-48"
			>
				<DropdownMenuGroup>
					<DropdownMenuItem onClick={() => openEditColumn(col)}>
						<Pencil className="size-4" />
						Edit Column
					</DropdownMenuItem>
					<DropdownMenuItem onClick={() => openRenameColumn(col.columnName)}>
						<Type className="size-4" />
						Rename Column
					</DropdownMenuItem>
					<DropdownMenuSeparator />
					<DropdownMenuItem
						variant="destructive"
						onClick={() => openDropColumn(col.columnName)}
					>
						<Trash2 className="size-4" />
						Drop Column
					</DropdownMenuItem>
				</DropdownMenuGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
};
