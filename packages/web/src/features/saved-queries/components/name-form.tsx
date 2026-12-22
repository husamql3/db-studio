import { Button } from "@db-studio/ui/button";
import {
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@db-studio/ui/dialog";
import { Input } from "@db-studio/ui/input";
import { useState } from "react";

/** A dialog's body that asks for a name; mounted per opening, so it starts from `initialName`. */
export const NameForm = ({
	title,
	description,
	placeholder,
	initialName,
	onSubmit,
	onCancel,
}: {
	title: string;
	description: string;
	placeholder: string;
	initialName: string;
	onSubmit: (name: string) => void;
	onCancel: () => void;
}) => {
	const [name, setName] = useState(initialName);
	const trimmed = name.trim();

	return (
		<form
			className="grid gap-4"
			onSubmit={(e) => {
				e.preventDefault();

				if (trimmed) onSubmit(trimmed);
			}}
		>
			<DialogHeader>
				<DialogTitle>{title}</DialogTitle>
				<DialogDescription>{description}</DialogDescription>
			</DialogHeader>
			<Input
				value={name}
				onChange={(e) => setName(e.target.value)}
				placeholder={placeholder}
				aria-label={placeholder}
				autoFocus
			/>
			<DialogFooter>
				<Button
					type="button"
					variant="outline"
					onClick={onCancel}
				>
					Cancel
				</Button>
				<Button
					type="submit"
					disabled={!trimmed}
				>
					Rename
				</Button>
			</DialogFooter>
		</form>
	);
};
