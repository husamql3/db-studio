import { useState } from "react";
import { Button } from "../primitives/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "../primitives/dialog";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "../primitives/sheet";

export default {
	title: "UI/Overlays",
};

export const DialogState = () => {
	const [open, setOpen] = useState(false);

	return (
		<>
			<Button onClick={() => setOpen(true)}>Open dialog</Button>
			<Dialog
				open={open}
				onOpenChange={setOpen}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Drop table?</DialogTitle>
						<DialogDescription>
							This checks the compact destructive confirmation state used by schema actions.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button
							variant="outline"
							onClick={() => setOpen(false)}
						>
							Cancel
						</Button>
						<Button variant="destructive">Drop table</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	);
};

export const SheetState = () => (
	<Sheet>
		<SheetTrigger asChild>
			<Button variant="outline">Open sheet</Button>
		</SheetTrigger>
		<SheetContent>
			<SheetHeader>
				<SheetTitle>Edit record</SheetTitle>
				<SheetDescription>Inspect side panel spacing and footer actions.</SheetDescription>
			</SheetHeader>
			<div className="grid gap-2 px-4 text-xs">
				<div className="rounded-md border bg-muted/30 p-3">
					{"{ id: 42, status: 'active' }"}
				</div>
				<div className="rounded-md border bg-muted/30 p-3">
					{"{ updated_at: '2026-05-04' }"}
				</div>
			</div>
			<div className="mt-auto flex flex-col gap-2 p-4">
				<Button>Save changes</Button>
			</div>
		</SheetContent>
	</Sheet>
);
