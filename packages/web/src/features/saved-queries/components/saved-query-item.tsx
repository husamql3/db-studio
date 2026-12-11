import { Button } from "@db-studio/ui/button";
import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuSeparator,
	ContextMenuTrigger,
} from "@db-studio/ui/context-menu";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@db-studio/ui/dialog";
import { Input } from "@db-studio/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@db-studio/ui/select";
import { cn } from "@db-studio/ui/utils";
import { useNavigate, useParams } from "@tanstack/react-router";
import { Copy, Folder, FolderPlus, Pencil, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useQueriesStore } from "../stores/queries.store";
import { NameForm } from "./name-form";

const NO_FOLDER = "__none__";
const NEW_FOLDER = "__create_new__";

export const SavedQueryItem = ({
	id,
	isNested = false,
}: {
	id: string;
	isNested?: boolean;
}) => {
	const navigate = useNavigate();
	const { deleteQuery, addQuery, getQuery, toggleFavorite, updateQuery } = useQueriesStore();
	const { queryId } = useParams({ strict: false });
	const [dialog, setDialog] = useState<"rename" | "move" | null>(null);
	const query = getQuery(id);

	if (!query) return null;

	const isSelected = queryId === id;

	const handleDelete = () => {
		deleteQuery(id);

		if (isSelected) navigate({ to: "/runner" });

		toast.success("Query deleted successfully");
	};

	const handleDuplicate = () => {
		const newQueryId = addQuery(query.query, { name: `${query.name} (Copy)` });
		navigate({ to: "/runner/$queryId", params: { queryId: newQueryId } });
		toast.success("Query duplicated successfully");
	};

	const handleToggleFavorite = () => {
		toggleFavorite(id);
		toast.success("Query favorited successfully");
	};

	return (
		<li className="relative">
			<ContextMenu>
				<ContextMenuTrigger asChild>
					<button
						type="button"
						onClick={() => navigate({ to: "/runner/$queryId", params: { queryId: id } })}
						className={cn(
							"w-full flex gap-2 py-2 text-sm transition-colors text-left justify-start items-center focus:outline-none",
							isSelected
								? "text-sidebar-accent-foreground bg-sidebar-accent font-medium"
								: "text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/50 focus:bg-sidebar-accent focus:text-sidebar-accent-foreground",
							isNested ? "px-4 pl-12" : "px-4",
						)}
					>
						{isSelected && <span className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />}
						<span className="flex-1">{query.name}</span>
					</button>
				</ContextMenuTrigger>
				<ContextMenuContent>
					<ContextMenuItem onClick={() => setDialog("rename")}>
						<Pencil className="size-4" />
						Rename query
					</ContextMenuItem>
					<ContextMenuItem onClick={handleDuplicate}>
						<Copy className="size-4" />
						Duplicate query
					</ContextMenuItem>
					<ContextMenuItem onClick={handleToggleFavorite}>
						<Star className={query.isFavorite ? "size-4 fill-current" : "size-4"} />
						{query.isFavorite ? "Remove from favorites" : "Add to favorites"}
					</ContextMenuItem>
					<ContextMenuSeparator />
					<ContextMenuItem onClick={() => setDialog("move")}>
						<Folder className="size-4" />
						Move to folder
					</ContextMenuItem>
					<ContextMenuSeparator />
					<ContextMenuItem onClick={handleDelete}>
						<Trash2 className="size-4" />
						Delete query
					</ContextMenuItem>
				</ContextMenuContent>
			</ContextMenu>

			<Dialog
				open={dialog === "rename"}
				onOpenChange={(open) => setDialog(open ? "rename" : null)}
			>
				<DialogContent>
					<NameForm
						title="Rename Query"
						description="Enter a new name for this query."
						placeholder="Query name"
						initialName={query.name}
						onSubmit={(name) => {
							updateQuery(id, { name });
							setDialog(null);
							toast.success("Query renamed successfully");
						}}
						onCancel={() => setDialog(null)}
					/>
				</DialogContent>
			</Dialog>

			<Dialog
				open={dialog === "move"}
				onOpenChange={(open) => setDialog(open ? "move" : null)}
			>
				<DialogContent>
					<MoveQueryForm
						queryId={id}
						folderId={query.folderId}
						onDone={() => setDialog(null)}
					/>
				</DialogContent>
			</Dialog>
		</li>
	);
};

/** Moves a query to a folder, out of every folder, or into a new folder named here. */
const MoveQueryForm = ({
	queryId,
	folderId,
	onDone,
}: {
	queryId: string;
	folderId: string | undefined;
	onDone: () => void;
}) => {
	const { folders, addFolder, moveQuery } = useQueriesStore();
	const [target, setTarget] = useState(folderId ?? NO_FOLDER);
	const [newFolderName, setNewFolderName] = useState("");
	const isCreating = target === NEW_FOLDER;
	const canMove = !isCreating || Boolean(newFolderName.trim());

	const move = () => {
		if (isCreating) {
			moveQuery(queryId, addFolder(newFolderName.trim()));
			toast.success("Query moved to new folder successfully");
		} else {
			moveQuery(queryId, target === NO_FOLDER ? undefined : target);
			toast.success("Query moved to selected folder successfully");
		}

		onDone();
	};

	return (
		<form
			className="grid gap-4"
			onSubmit={(e) => {
				e.preventDefault();

				if (canMove) move();
			}}
		>
			<DialogHeader>
				<DialogTitle>Move to Folder</DialogTitle>
				<DialogDescription>Select a folder to move this query to.</DialogDescription>
			</DialogHeader>
			{isCreating ? (
				<Input
					value={newFolderName}
					onChange={(e) => setNewFolderName(e.target.value)}
					placeholder="Folder name"
					aria-label="Folder name"
					onKeyDown={(e) => {
						if (e.key === "Escape") {
							// Back to the folder list, not out of the dialog.
							e.preventDefault();
							setTarget(folderId ?? NO_FOLDER);
						}
					}}
					autoFocus
				/>
			) : (
				<Select
					value={target}
					onValueChange={setTarget}
				>
					<SelectTrigger className="w-full">
						<SelectValue placeholder="Select a folder" />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={NO_FOLDER}>No folder</SelectItem>
						{folders.map((folder) => (
							<SelectItem
								key={folder.id}
								value={folder.id}
							>
								{folder.name}
							</SelectItem>
						))}
						<SelectItem value={NEW_FOLDER}>
							<div className="flex items-center gap-2">
								<FolderPlus className="size-4" />
								Create a new folder
							</div>
						</SelectItem>
					</SelectContent>
				</Select>
			)}
			<DialogFooter>
				<Button
					type="button"
					variant="outline"
					onClick={onDone}
				>
					Cancel
				</Button>
				<Button
					type="submit"
					disabled={!canMove}
				>
					{isCreating ? "Create & Move" : "Move"}
				</Button>
			</DialogFooter>
		</form>
	);
};
