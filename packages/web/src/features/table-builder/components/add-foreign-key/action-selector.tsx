import { DEFAULT_FOREIGN_KEY_ACTION } from "@db-studio/shared/types";
import { Label } from "@db-studio/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@db-studio/ui/select";
import { Controller, useFormContext } from "react-hook-form";
import type { AddTableFormData } from "@/features/table-builder/utils/create-table-form";
import { useDatabaseEngine } from "@/hooks/use-database-engine";

const ACTION_LABELS = {
	onUpdate: "Action if referenced row is updated",
	onDelete: "Action if referenced row is deleted",
};

export const ActionSelector = ({
	index,
	action,
}: {
	index: number;
	action: keyof typeof ACTION_LABELS;
}) => {
	const { control } = useFormContext<AddTableFormData>();
	const foreignKeys = useDatabaseEngine()?.foreignKeys;
	const actions = foreignKeys ? foreignKeys[action] : [];
	const name = `fields.${index}.foreignKey.${action}` as const;

	return (
		<Controller
			control={control}
			name={name}
			defaultValue={DEFAULT_FOREIGN_KEY_ACTION}
			render={({ field }) => (
				<div className="flex flex-col gap-2">
					<Label htmlFor={name}>{ACTION_LABELS[action]}</Label>
					<Select
						value={field.value}
						onValueChange={field.onChange}
					>
						<SelectTrigger
							id={name}
							className="w-full flex-1"
						>
							<SelectValue placeholder="Select an action" />
						</SelectTrigger>
						<SelectContent>
							{actions.map((value) => (
								<SelectItem
									key={value}
									value={value}
								>
									{value.charAt(0) + value.slice(1).toLowerCase()}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			)}
		/>
	);
};
