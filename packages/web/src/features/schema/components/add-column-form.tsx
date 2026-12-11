import { zodResolver } from "@hookform/resolvers/zod";
import { FormProvider, useForm } from "react-hook-form";
import { z } from "zod";
import { SheetSidebar } from "@/components/sheet-sidebar";
import { useTableSchemaName } from "@/hooks/use-table-schema-name";
import { useOverlayStore } from "@/stores/overlay.store";
import { useAddColumn } from "../hooks/use-add-column";
import { columnFieldSchema, DEFAULT_COLUMN_FIELD } from "./column-fields/column-field";
import { ColumnFieldsHeader, ColumnFieldsRow } from "./column-fields/column-fields-row";
import { FormActions } from "./column-fields/form-actions";

const addColumnFormSchema = z.object({ fields: z.tuple([columnFieldSchema]) });

type AddColumnFormValues = z.infer<typeof addColumnFormSchema>;

const defaultValues: AddColumnFormValues = { fields: [DEFAULT_COLUMN_FIELD] };

export const AddColumnForm = ({ tableName }: { tableName: string }) => {
	const { closeOverlay, isOverlayOpen } = useOverlayStore();

	const { addColumn, isAddingColumn } = useAddColumn({
		tableName,
		schemaName: useTableSchemaName(),
	});

	const methods = useForm<AddColumnFormValues>({
		mode: "onSubmit",
		defaultValues,
		resolver: zodResolver(addColumnFormSchema),
	});

	const handleCancel = () => {
		methods.reset(defaultValues);
		closeOverlay("schema.add-column");
	};

	const handleSubmit = async ({ fields: [column] }: AddColumnFormValues) => {
		try {
			await addColumn(column);
			methods.reset(defaultValues);
		} catch {
			// The mutation hook already reported the failure through toast.promise.
		}
	};

	return (
		<SheetSidebar
			title="Add column"
			description={`Add a new column to "${tableName}".`}
			open={isOverlayOpen("schema.add-column")}
			onOpenChange={(open) => {
				if (!open) {
					handleCancel();
				}
			}}
		>
			<FormProvider {...methods}>
				<form
					onSubmit={methods.handleSubmit(handleSubmit)}
					className="space-y-6"
				>
					<div className="space-y-4">
						<ColumnFieldsHeader />
						<div className="px-2 py-3">
							<ColumnFieldsRow index={0} />
						</div>
					</div>
					<FormActions
						onCancel={handleCancel}
						isLoading={isAddingColumn}
					/>
				</form>
			</FormProvider>
		</SheetSidebar>
	);
};
