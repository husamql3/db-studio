import {
	CONNECTION_COLORS,
	type ConnectionColorSchemaType,
	type ConnectionSummarySchemaType,
	DATABASE_ENGINES,
} from "@db-studio/shared/types";
import { Button } from "@db-studio/ui/button";
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from "@db-studio/ui/dropdown-menu";
import { cn } from "@db-studio/ui/utils";
import { Ellipsis, Lock, Palette, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { useConnect } from "../hooks/use-connections";
import { useManageConnection } from "../hooks/use-manage-connection";
import { ConnectionColorDot } from "./connection-color-dot";
import { ResetSampleDialog } from "./reset-sample-dialog";

/** The "…" menu of a saved connection: rename, color, read-only, reset (the sample), delete. */
export const ConnectionActionsMenu = ({
	connection,
	onRename,
}: {
	connection: ConnectionSummarySchemaType;
	onRename: () => void;
}) => {
	const { setColor, setReadOnly, remove } = useManageConnection(connection);
	const colors: (ConnectionColorSchemaType | null)[] = [null, ...CONNECTION_COLORS];
	// Rename shows an auto-focused field. It mounts once the menu has closed: before that the
	// menu holds focus, and closing it would return focus to the "…" button.
	const renaming = useRef(false);
	const { resetSample } = useConnect();
	const [confirmingReset, setConfirmingReset] = useState(false);

	return (
		<>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button
						variant="ghost"
						size="icon-sm"
						aria-label={`Actions for ${connection.name}`}
						onClick={(e) => e.stopPropagation()}
						onKeyDown={(e) => e.stopPropagation()}
					>
						<Ellipsis />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent
					align="end"
					onClick={(e) => e.stopPropagation()}
					onCloseAutoFocus={(e) => {
						if (!renaming.current) return;
						renaming.current = false;
						e.preventDefault();
						onRename();
					}}
				>
					<DropdownMenuItem
						onSelect={() => {
							renaming.current = true;
						}}
					>
						<Pencil /> Rename
					</DropdownMenuItem>
					<DropdownMenuSub>
						<DropdownMenuSubTrigger>
							<Palette /> Color
						</DropdownMenuSubTrigger>
						<DropdownMenuSubContent className="flex items-center gap-1.5 p-2">
							{colors.map((color) => (
								<button
									key={color ?? "none"}
									type="button"
									aria-label={color ?? "No color"}
									aria-pressed={connection.color === color}
									onClick={() => setColor(color)}
									className={cn(
										"grid size-5 place-items-center rounded-full",
										connection.color === color &&
											"ring-2 ring-ring ring-offset-1 ring-offset-popover",
									)}
								>
									<ConnectionColorDot
										color={color}
										className="size-3.5"
									/>
								</button>
							))}
						</DropdownMenuSubContent>
					</DropdownMenuSub>
					{DATABASE_ENGINES[connection.dbType].readOnly && (
						<DropdownMenuCheckboxItem
							checked={connection.readOnly}
							onCheckedChange={setReadOnly}
							className="whitespace-nowrap"
						>
							<Lock /> Read-only
						</DropdownMenuCheckboxItem>
					)}
					{connection.isSample && (
						<DropdownMenuItem onSelect={() => setConfirmingReset(true)}>
							<RotateCcw /> Reset sample data
						</DropdownMenuItem>
					)}
					<DropdownMenuSeparator />
					<DropdownMenuItem
						variant="destructive"
						onSelect={remove}
					>
						<Trash2 /> Delete
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
			<ResetSampleDialog
				open={confirmingReset}
				onOpenChange={setConfirmingReset}
				onConfirm={() => void resetSample()}
			/>
		</>
	);
};
