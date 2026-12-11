import { Alert } from "@db-studio/ui/alert";
import { Button } from "@db-studio/ui/button";
import { SheetClose } from "@db-studio/ui/sheet";
import { Spinner } from "@db-studio/ui/spinner";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { SheetSidebar } from "@/components/sheet-sidebar";
import { useTableCols } from "@/hooks/use-table-cols";
import { useOverlayStore } from "@/stores/overlay.store";
import type { TableRef } from "@/utils/table-id";
import { useCreateRecord } from "../hooks/use-create-record";
import { useAddRecordStore } from "../stores/add-record.store";
import { type RecordFormValues, readFormValues } from "../utils/record-form";
import { AddRecordField } from "./add-record-field";
import { RecordFormProvider } from "./record-form-provider";

export const AddRecordForm = (table: TableRef) => {
	const { closeOverlay, isOverlayOpen } = useOverlayStore();
	const close = () => closeOverlay("records.add-record");

	return (
		<SheetSidebar
			title={`Add a new record to the table: ${table.tableName}`}
			open={isOverlayOpen("records.add-record")}
			onOpenChange={(open) => {
				if (!open) close();
			}}
		>
			<AddRecordFormContent
				table={table}
				onClose={close}
			/>
		</SheetSidebar>
	);
};

// Rendered inside the sheet, which unmounts its content on close, so every open starts
// from a blank form or the values it was opened with.
const AddRecordFormContent = ({
	table,
	onClose,
}: {
	table: TableRef;
	onClose: () => void;
}) => {
	const { tableCols, isLoadingTableCols } = useTableCols(table);
	const { createRecord, isCreatingRecord } = useCreateRecord(table);
	const { prefill } = useAddRecordStore();
	const methods = useForm<RecordFormValues>();

	// Prefilled values count as edits, so a duplicate can be saved as it opens.
	useEffect(() => {
		if (prefill) methods.reset(prefill, { keepDefaultValues: true });
	}, [prefill, methods]);

	const onSubmit = async (data: RecordFormValues) => {
		const read = readFormValues(data, tableCols ?? []);

		if ("errors" in read) {
			for (const [name, message] of Object.entries(read.errors)) {
				methods.setError(name, { message });
			}

			return;
		}

		if (await createRecord(read.values)) onClose();
	};

	if (isLoadingTableCols) {
		return (
			<div className="flex items-center justify-center h-full">
				<Spinner size="size-8" />
			</div>
		);
	}

	if (!tableCols || tableCols.length === 0) {
		return (
			<div className="flex flex-col h-full">
				<div className="space-y-6">
					<Alert
						variant="info"
						title="No columns found"
						message="Please add at least one column to the table before adding a record."
					/>
				</div>
			</div>
		);
	}

	return (
		<RecordFormProvider methods={methods}>
			<form
				onSubmit={methods.handleSubmit(onSubmit)}
				className="flex flex-col h-full"
			>
				<div className="space-y-6">
					{tableCols.map((col) => (
						<AddRecordField
							key={col.columnName}
							{...col}
						/>
					))}
				</div>

				<div className="flex justify-end gap-2 py-6">
					<SheetClose
						asChild
						disabled={isCreatingRecord}
					>
						<Button
							variant="outline"
							size="lg"
						>
							Close
						</Button>
					</SheetClose>

					<Button
						type="submit"
						size="lg"
						disabled={isCreatingRecord || !methods.formState.isDirty}
					>
						Save
					</Button>
				</div>
			</form>
		</RecordFormProvider>
	);
};
