import { FieldError } from "@db-studio/ui/field";
import { Input } from "@db-studio/ui/input";
import { Label } from "@db-studio/ui/label";
import { useFormContext } from "react-hook-form";
import type { AddTableFormData } from "@/features/table-builder/utils/create-table-form";

export const TableNameField = () => {
	const {
		register,
		formState: { errors },
	} = useFormContext<AddTableFormData>();

	return (
		<div className="flex gap-24 px-2">
			<Label htmlFor="tableName">Table Name</Label>
			<div className="flex-1 space-y-1">
				<Input
					id="tableName"
					{...register("tableName")}
					aria-invalid={Boolean(errors.tableName) || undefined}
				/>
				{errors.tableName && <FieldError errors={[errors.tableName]} />}
			</div>
		</div>
	);
};
