import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { Checkbox } from "@db-studio/ui/checkbox";
import { Input } from "@db-studio/ui/input";
import { Label } from "@db-studio/ui/label";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";
import { SheetSidebar } from "@/components/sheet-sidebar";
import { useOverlayStore } from "@/stores/overlay.store";
import { useAlterColumn } from "../hooks/use-alter-column";
import { useSchemaEditStore } from "../stores/schema-edit.store";
import { columnFieldSchema } from "./column-fields/column-field";
import { ColumnTypeField } from "./column-fields/column-type-field";
import { FormActions } from "./column-fields/form-actions";

const editColumnFormSchema = columnFieldSchema.pick({
	columnType: true,
	defaultValue: true,
	isNullable: true,
});

type EditColumnFormValues = z.infer<typeof editColumnFormSchema>;

type TableProps = { tableName: string; schemaName: string | undefined };

// Rendered inside the sheet, which unmounts its content on close, so every open starts
// from the column's current values.
const EditColumnFormContent = ({
	column,
	tableName,
	schemaName,
}: TableProps & { column: ColumnInfoSchemaType }) => {
	const { closeOverlay } = useOverlayStore();

	const { alterColumn, isAlteringColumn } = useAlterColumn({
		tableName,
		schemaName,
		columnName: column.columnName,
	});

	const { control, register, handleSubmit, formState } = useForm<EditColumnFormValues>({
		mode: "onSubmit",
		defaultValues: {
			columnType: column.dataTypeLabel,
			defaultValue: column.columnDefault ?? "",
			isNullable: column.isNullable,
		},
		resolver: zodResolver(editColumnFormSchema),
	});

	const onSubmit = async (data: EditColumnFormValues) => {
		try {
			await alterColumn(data);
			closeOverlay("schema.edit-column");
		} catch {
			// The mutation hook already reported the failure through toast.promise.
		}
	};

	return (
		<form
			onSubmit={handleSubmit(onSubmit)}
			className="space-y-6"
		>
			<div className="space-y-4">
				<div className="space-y-2">
					<Label htmlFor="edit-column-name">Column name</Label>
					<Input
						id="edit-column-name"
						value={column.columnName}
						readOnly
						disabled
					/>
				</div>

				<div className="space-y-2">
					<Label>Column type</Label>
					<ColumnTypeField
						control={control}
						name="columnType"
					/>
				</div>

				<div className="space-y-2">
					<Label>Default value</Label>
					<Input
						id="defaultValue"
						placeholder="NULL"
						aria-invalid={Boolean(formState.errors.defaultValue) || undefined}
						{...register("defaultValue")}
					/>
				</div>

				<Controller
					control={control}
					name="isNullable"
					render={({ field }) => (
						<div className="flex items-center gap-3 rounded-lg border border-border p-3">
							<Checkbox
								id="edit-column-nullable"
								checked={field.value}
								onCheckedChange={(checked) => field.onChange(checked === true)}
							/>
							<div className="space-y-1">
								<Label
									htmlFor="edit-column-nullable"
									className="cursor-pointer"
								>
									Nullable
								</Label>
								<p className="text-xs text-muted-foreground">
									Allow this column to store NULL values.
								</p>
							</div>
						</div>
					)}
				/>
			</div>

			<FormActions
				onCancel={() => closeOverlay("schema.edit-column")}
				isLoading={isAlteringColumn}
			/>
		</form>
	);
};

export const EditColumnForm = (table: TableProps) => {
	const { closeOverlay, isOverlayOpen } = useOverlayStore();
	const { editingColumn } = useSchemaEditStore();

	return (
		<SheetSidebar
			title={editingColumn ? `Edit ${editingColumn.columnName}` : "Edit column"}
			description={
				editingColumn
					? `Update the type, nullability, and default value for "${editingColumn.columnName}".`
					: "Update the selected column."
			}
			open={isOverlayOpen("schema.edit-column")}
			onOpenChange={(open) => {
				if (!open) closeOverlay("schema.edit-column");
			}}
		>
			{editingColumn && (
				<EditColumnFormContent
					column={editingColumn}
					{...table}
				/>
			)}
		</SheetSidebar>
	);
};
