import { Checkbox } from "@db-studio/ui/checkbox";
import { Input } from "@db-studio/ui/input";
import { Label } from "@db-studio/ui/label";
import { cn } from "@db-studio/ui/utils";
import type { ReactNode } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { AdvancedOptions } from "./advanced-options";
import { COLUMN_OPTIONS, type ColumnFieldValues, optionApplies } from "./column-field";
import { ColumnTypeField } from "./column-type-field";

/** A form of columns, each edited by a `ColumnFieldsRow`. */
export type ColumnFieldsForm = { fields: ColumnFieldValues[] };

export const ColumnFieldsHeader = () => (
	<div className="grid grid-cols-4 px-2">
		<Label className="text-xs">Column Name</Label>
		<Label className="text-xs">Column Type</Label>
		<Label className="text-xs">Default Value</Label>
		<Label className="text-xs">Primary</Label>
	</div>
);

/**
 * The column at `fields.${index}`: name, type, default, primary key and advanced options.
 * `nameAddon` follows the name input; `actions` follow the options.
 */
export const ColumnFieldsRow = ({
	index,
	nameAddon,
	actions,
}: {
	index: number;
	nameAddon?: ReactNode;
	actions?: ReactNode;
}) => {
	const {
		control,
		register,
		setValue,
		formState: { errors },
	} = useFormContext<ColumnFieldsForm>();

	const values = useWatch({ control, name: `fields.${index}` });
	const dataModel = useDatabaseEngine()?.dataModel;
	const fieldErrors = errors.fields?.[index];

	const uncheckInapplicable = (column: ColumnFieldValues) => {
		for (const { name } of COLUMN_OPTIONS)
			if (!optionApplies(name, column, dataModel)) setValue(`fields.${index}.${name}`, false);
	};

	return (
		<div className="grid grid-cols-4 gap-4">
			<div className="flex">
				<Input
					id={`fields.${index}.columnName`}
					placeholder="column_name"
					aria-invalid={Boolean(fieldErrors?.columnName) || undefined}
					className={cn(
						"flex-1",
						nameAddon && "-me-px rounded-e-none shadow-none focus-visible:z-10",
					)}
					{...register(`fields.${index}.columnName`)}
				/>
				{nameAddon}
			</div>
			<ColumnTypeField
				control={control}
				name={`fields.${index}.columnType`}
				onPick={(columnType) => uncheckInapplicable({ ...values, columnType })}
			/>
			<div>
				<Input
					id={`fields.${index}.defaultValue`}
					placeholder="NULL"
					aria-invalid={Boolean(fieldErrors?.defaultValue) || undefined}
					{...register(`fields.${index}.defaultValue`)}
				/>
			</div>
			<div className="flex gap-2">
				<div className="flex flex-1 items-center justify-start">
					<Checkbox
						id={`fields.${index}.isPrimaryKey`}
						checked={values.isPrimaryKey}
						onCheckedChange={(checked) => {
							const isPrimaryKey = checked === true;
							setValue(`fields.${index}.isPrimaryKey`, isPrimaryKey);
							uncheckInapplicable({ ...values, isPrimaryKey });
						}}
						className="size-5"
					/>
				</div>
				<AdvancedOptions
					idPrefix={String(index)}
					values={values}
					onChange={(option, checked) => setValue(`fields.${index}.${option}`, checked)}
				/>
				{actions}
			</div>
		</div>
	);
};
