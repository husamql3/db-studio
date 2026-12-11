import { type CreateIndexSchemaType, createIndexSchema } from "@db-studio/shared/types";
import { Button } from "@db-studio/ui/button";
import { Checkbox } from "@db-studio/ui/checkbox";
import { Input } from "@db-studio/ui/input";
import { Label } from "@db-studio/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@db-studio/ui/select";
import { Spinner } from "@db-studio/ui/spinner";
import { zodResolver } from "@hookform/resolvers/zod";
import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { SheetSidebar } from "@/components/sheet-sidebar";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useTableCols } from "@/hooks/use-table-cols";
import { useOverlayStore } from "@/stores/overlay.store";
import { useCreateIndex } from "../hooks/use-create-index";

// Rendered inside the sheet, which unmounts its content on close, so every open starts
// from a blank form.
type TableProps = { tableName: string; schemaName: string | undefined };

const CreateIndexFormContent = ({ tableName, schemaName }: TableProps) => {
	const { closeOverlay } = useOverlayStore();
	const { createIndex, isCreatingIndex } = useCreateIndex({ tableName, schemaName });
	const { tableCols, isLoadingTableCols } = useTableCols({ tableName, schemaName });
	const engine = useDatabaseEngine();
	const indexes = engine?.indexes || null;
	const methods = indexes?.methods ?? [];

	const {
		control,
		register,
		handleSubmit,
		setValue,
		watch,
		formState: { errors, dirtyFields, isSubmitted },
	} = useForm<CreateIndexSchemaType>({
		mode: "onSubmit",
		defaultValues: { indexName: "", columns: [], isUnique: false, method: methods[0] },
		resolver: zodResolver(createIndexSchema),
	});

	const selectedColumns = watch("columns");
	// Document engines list only the fields found in sampled documents, so any other
	// path has to be typed in.
	const allowsFieldPaths = engine?.dataModel === "document";
	const [addedPaths, setAddedPaths] = useState<string[]>([]);
	const [fieldPath, setFieldPath] = useState("");

	const columnNames = [
		...new Set([...(tableCols?.map(({ columnName }) => columnName) ?? []), ...addedPaths]),
	];

	const toggleColumn = (columnName: string) => {
		const next = selectedColumns.includes(columnName)
			? selectedColumns.filter((column) => column !== columnName)
			: [...selectedColumns, columnName];

		setValue("columns", next, { shouldValidate: isSubmitted });

		// The suggested name follows the columns until the user types their own.
		if (!dirtyFields.indexName) {
			setValue(
				"indexName",
				next.length ? `${tableName}_${next.join("_").replaceAll(".", "_")}_idx` : "",
				{ shouldValidate: isSubmitted },
			);
		}
	};

	const onSubmit = async (data: CreateIndexSchemaType) => {
		try {
			await createIndex(data);
			closeOverlay("indexes.create-index");
		} catch {
			// The mutation hook already reported the failure through toast.promise.
		}
	};

	const addFieldPath = () => {
		const path = fieldPath.trim();

		if (!path) return;

		if (!columnNames.includes(path)) setAddedPaths([...addedPaths, path]);

		if (!selectedColumns.includes(path)) toggleColumn(path);
		setFieldPath("");
	};

	return (
		<form
			onSubmit={handleSubmit(onSubmit)}
			className="space-y-6"
		>
			<div className="space-y-2">
				<Label className="text-xs">Columns, in index order</Label>
				{isLoadingTableCols ? (
					<Spinner size="size-5" />
				) : (
					<div className="space-y-1">
						{columnNames.map((columnName) => {
							const position = selectedColumns.indexOf(columnName);
							const id = `create-index-column-${columnName}`;

							return (
								<div
									key={columnName}
									className="flex items-center gap-2"
								>
									<Checkbox
										id={id}
										checked={position !== -1}
										onCheckedChange={() => toggleColumn(columnName)}
									/>
									<Label
										htmlFor={id}
										className="font-mono font-normal cursor-pointer"
									>
										{columnName}
									</Label>
									{position !== -1 && (
										<span className="text-xs text-muted-foreground">#{position + 1}</span>
									)}
								</div>
							);
						})}
					</div>
				)}
				{allowsFieldPaths && (
					<div className="flex items-center gap-2">
						<Input
							value={fieldPath}
							onChange={(event) => setFieldPath(event.target.value)}
							onKeyDown={(event) => {
								if (event.key !== "Enter") return;
								// Enter adds the path instead of submitting the form.
								event.preventDefault();
								addFieldPath();
							}}
							placeholder="Add field path, e.g. address.city"
							aria-label="Add field path"
							className="font-mono"
						/>
						<Button
							type="button"
							variant="outline"
							onClick={addFieldPath}
							disabled={!fieldPath.trim()}
						>
							Add
						</Button>
					</div>
				)}
				{errors.columns && (
					<p className="text-xs text-destructive">Select at least one column.</p>
				)}
			</div>

			<div className="space-y-2">
				<Label
					htmlFor="create-index-name"
					className="text-xs"
				>
					Name
				</Label>
				<Input
					id="create-index-name"
					{...register("indexName")}
					placeholder={`${tableName}_column_idx`}
					aria-invalid={Boolean(errors.indexName) || undefined}
					className="font-mono"
				/>
				{errors.indexName && <p className="text-xs text-destructive">Enter an index name.</p>}
			</div>

			<div className="flex items-center gap-6">
				<Controller
					control={control}
					name="isUnique"
					render={({ field }) => (
						<div className="flex items-center gap-2">
							<Checkbox
								id="create-index-unique"
								checked={field.value}
								onCheckedChange={(checked) => field.onChange(checked === true)}
							/>
							<Label
								htmlFor="create-index-unique"
								className="cursor-pointer"
							>
								Unique
							</Label>
						</div>
					)}
				/>

				{methods.length > 0 && (
					<Controller
						control={control}
						name="method"
						render={({ field }) => (
							<div className="flex items-center gap-2">
								<Label htmlFor="create-index-method">Method</Label>
								<Select
									value={field.value}
									onValueChange={field.onChange}
								>
									<SelectTrigger
										id="create-index-method"
										className="font-mono"
									>
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										{methods.map((method) => (
											<SelectItem
												key={method}
												value={method}
												className="font-mono"
											>
												{method}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
						)}
					/>
				)}
			</div>

			{indexes?.createNote && (
				<p className="flex items-center gap-2 text-xs text-muted-foreground">
					<TriangleAlert className="size-3.5 shrink-0" />
					{indexes.createNote}
				</p>
			)}

			<div className="flex justify-end gap-2">
				<Button
					type="button"
					variant="outline"
					size="lg"
					onClick={() => closeOverlay("indexes.create-index")}
					disabled={isCreatingIndex}
				>
					Cancel
				</Button>
				<Button
					type="submit"
					variant="default"
					size="lg"
					disabled={isCreatingIndex}
				>
					{isCreatingIndex ? "Creating..." : "Create index"}
				</Button>
			</div>
		</form>
	);
};

export const CreateIndexForm = (table: TableProps) => {
	const { closeOverlay, isOverlayOpen } = useOverlayStore();

	return (
		<SheetSidebar
			title="Create index"
			description={`Create an index on "${table.tableName}".`}
			open={isOverlayOpen("indexes.create-index")}
			onOpenChange={(open) => {
				if (!open) closeOverlay("indexes.create-index");
			}}
		>
			<CreateIndexFormContent {...table} />
		</SheetSidebar>
	);
};
