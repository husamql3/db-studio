import { zodResolver } from "@hookform/resolvers/zod";
import { FormProvider, useForm } from "react-hook-form";
import { z } from "zod";
import { SheetSidebar } from "@/components/sheet-sidebar";
import { useOverlayStore } from "@/stores/overlay.store";
import { useAddColumn } from "../hooks/use-add-column";
import { columnFieldSchema, DEFAULT_COLUMN_FIELD } from "./column-fields/column-field";
import { ColumnFieldsHeader, ColumnFieldsRow } from "./column-fields/column-fields-row";
import { FormActions } from "./column-fields/form-actions";

const addColumnFormSchema = z.object({ fields: z.tuple([columnFieldSchema]) });

type AddColumnFormValues = z.infer<typeof addColumnFormSchema>;

type TableProps = { tableName: string; schemaName: string | undefined };

// Rendered inside the sheet, which unmounts its content on close, so every open starts
// from a blank form.
const AddColumnFormContent = (table: TableProps) => {
	const { closeOverlay } = useOverlayStore();
	const { addColumn, isAddingColumn } = useAddColumn(table);

	const methods = useForm<AddColumnFormValues>({
		mode: "onSubmit",
		defaultValues: { fields: [DEFAULT_COLUMN_FIELD] },
		resolver: zodResolver(addColumnFormSchema),
	});

	const onSubmit = async ({ fields: [column] }: AddColumnFormValues) => {
		try {
			await addColumn(column);
			closeOverlay("schema.add-column");
		} catch {
			// The mutation hook already reported the failure through toast.promise.
		}
	};

	return (
		<FormProvider {...methods}>
			<form
				onSubmit={methods.handleSubmit(onSubmit)}
				className="space-y-6"
			>
				<div className="space-y-4">
					<ColumnFieldsHeader />
					<div className="px-2 py-3">
						<ColumnFieldsRow index={0} />
					</div>
				</div>
				<FormActions
					onCancel={() => closeOverlay("schema.add-column")}
					isLoading={isAddingColumn}
				/>
			</form>
		</FormProvider>
	);
};

export const AddColumnForm = (table: TableProps) => {
	const { closeOverlay, isOverlayOpen } = useOverlayStore();

	return (
		<SheetSidebar
			title="Add column"
			description={`Add a new column to "${table.tableName}".`}
			open={isOverlayOpen("schema.add-column")}
			onOpenChange={(open) => {
				if (!open) closeOverlay("schema.add-column");
			}}
		>
			<AddColumnFormContent {...table} />
		</SheetSidebar>
	);
};
