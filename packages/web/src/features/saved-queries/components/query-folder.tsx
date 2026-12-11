import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@db-studio/ui/alert-dialog";
import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuTrigger,
} from "@db-studio/ui/context-menu";
import { Dialog, DialogContent } from "@db-studio/ui/dialog";
import { Kbd } from "@db-studio/ui/kbd";
import { cn } from "@db-studio/ui/utils";
import { useNavigate } from "@tanstack/react-router";
import { ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { useQueriesStore } from "../stores/queries.store";
import { NameForm } from "./name-form";

/** A collapsible group's header: Favorites, Queries, or a folder. */
export const QueryGroupHeader = ({
	name,
	count,
	isExpanded,
	...props
}: ComponentProps<"button"> & { name: string; count: number; isExpanded: boolean }) => (
	<button
		type="button"
		className="w-full flex gap-2 px-4 py-2 text-sm transition-colors text-left text-sidebar-foreground/70 items-center hover:bg-sidebar-accent/50 hover:text-sidebar-foreground focus:outline-none focus:bg-sidebar-accent focus:text-sidebar-accent-foreground"
		{...props}
	>
		<ChevronRight
			className={cn("size-4 transition-transform duration-200", isExpanded && "rotate-90")}
		/>
		<span className="flex-1">{name}</span>
		<Kbd>{count}</Kbd>
	</button>
);

/** A folder's header, with a context menu to add a query to it, rename it or delete it. */
export const QueryFolder = ({
	folderId,
	name,
	count,
	isExpanded,
}: {
	folderId: string;
	name: string;
	count: number;
	isExpanded: boolean;
}) => {
	const navigate = useNavigate();

	const { deleteFolder, getQueriesByFolder, addQuery, updateFolder, toggleFolder } =
		useQueriesStore();

	const [dialog, setDialog] = useState<"rename" | "delete" | null>(null);

	const handleDelete = () => {
		if (getQueriesByFolder(folderId).length > 0) setDialog("delete");
		else deleteFolder(folderId);
	};

	const handleAddQuery = () => {
		const queryId = addQuery("", { folderId });
		navigate({ to: "/runner/$queryId", params: { queryId } });
	};

	return (
		<>
			<ContextMenu>
				<ContextMenuTrigger asChild>
					<QueryGroupHeader
						name={name}
						count={count}
						isExpanded={isExpanded}
						onClick={() => toggleFolder(folderId)}
					/>
				</ContextMenuTrigger>
				<ContextMenuContent>
					<ContextMenuItem onClick={handleAddQuery}>
						<Plus className="size-4" />
						Add a new query
					</ContextMenuItem>
					<ContextMenuItem onClick={() => setDialog("rename")}>
						<Pencil className="size-4" />
						Rename folder
					</ContextMenuItem>
					<ContextMenuItem onClick={handleDelete}>
						<Trash2 className="size-4" />
						Delete folder
					</ContextMenuItem>
				</ContextMenuContent>
			</ContextMenu>

			<Dialog
				open={dialog === "rename"}
				onOpenChange={(open) => setDialog(open ? "rename" : null)}
			>
				<DialogContent>
					<NameForm
						title="Rename Folder"
						description="Enter a new name for this folder."
						placeholder="Folder name"
						initialName={name}
						onSubmit={(newName) => {
							updateFolder(folderId, { name: newName });
							setDialog(null);
						}}
						onCancel={() => setDialog(null)}
					/>
				</DialogContent>
			</Dialog>

			<AlertDialog
				open={dialog === "delete"}
				onOpenChange={(open) => setDialog(open ? "delete" : null)}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Delete Folder</AlertDialogTitle>
						<AlertDialogDescription>
							This folder contains {count} {count === 1 ? "query" : "queries"}. Deleting this
							folder will also delete all queries inside it. This action cannot be undone.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							onClick={() => deleteFolder(folderId)}
							className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
						>
							Delete Folder
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	);
};
