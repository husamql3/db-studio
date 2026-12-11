import { Alert } from "@db-studio/ui/alert";
import { Button } from "@db-studio/ui/button";
import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { ColumnFieldsHeader, DEFAULT_COLUMN_FIELD } from "@/features/schema";
import type { AddTableFormData } from "@/features/table-builder/utils/create-table-form";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { AddForeignKeyForm } from "./add-foreign-key/add-foreign-key-form";
import { FieldRow } from "./field-row";

export const FormContent = () => {
	const { control } = useFormContext<AddTableFormData>();
	const hasForeignKeys = Boolean(useDatabaseEngine()?.foreignKeys);

	const { fields, append, remove } = useFieldArray({ control, name: "fields" });

	const watchedFields = useWatch({ control, name: "fields" });

	const addField = () => {
		append(DEFAULT_COLUMN_FIELD);
	};

	const removeField = (index: number) => {
		if (fields.length > 1) {
			remove(index);
		}
	};

	const primaryFields = fields.reduce<{ field: (typeof fields)[number]; index: number }[]>(
		(acc, field, index) => {
			if (watchedFields?.[index]?.isPrimaryKey) acc.push({ field, index });

			return acc;
		},
		[],
	);

	const nonPrimaryFields = fields.reduce<{ field: (typeof fields)[number]; index: number }[]>(
		(acc, field, index) => {
			if (!watchedFields?.[index]?.isPrimaryKey) acc.push({ field, index });

			return acc;
		},
		[],
	);

	return (
		<div className="space-y-2">
			{primaryFields.length > 1 && (
				<Alert
					variant="info"
					title="Composite primary key selected"
					className="mb-6"
				/>
			)}

			<ColumnFieldsHeader />

			<div className="space-y-2">
				{primaryFields.length > 0 && (
					<div className="bg-primary/10 rounded-lg px-2 py-3 space-y-2">
						{primaryFields.map(({ field, index }) => (
							<FieldRow
								key={field.id}
								index={index}
								onRemove={() => removeField(index)}
								canRemove={fields.length > 1}
							/>
						))}
					</div>
				)}

				{nonPrimaryFields.length > 0 && (
					<div className="space-y-2 px-2 py-3">
						{nonPrimaryFields.map(({ field, index }) => (
							<FieldRow
								key={field.id}
								index={index}
								onRemove={() => removeField(index)}
								canRemove={fields.length > 1}
							/>
						))}
					</div>
				)}
			</div>

			<div className="border border-dashed border-input rounded-lg flex justify-center items-center p-6">
				<Button
					type="button"
					variant="secondary"
					size="sm"
					onClick={addField}
				>
					Add New Column
				</Button>
			</div>

			{hasForeignKeys && <AddForeignKeyForm />}
		</div>
	);
};
