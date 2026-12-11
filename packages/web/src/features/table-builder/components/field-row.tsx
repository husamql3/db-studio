import { Button } from "@db-studio/ui/button";
import { cn } from "@db-studio/ui/utils";
import { LinkIcon, XIcon } from "lucide-react";
import { useFormContext, useWatch } from "react-hook-form";
import { ColumnFieldsRow } from "@/features/schema";
import type { AddTableFormData } from "@/features/table-builder/utils/create-table-form";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { openForeignKey } from "../stores/foreign-key.store";

export const FieldRow = ({
	index,
	onRemove,
	canRemove,
}: {
	index: number;
	onRemove: () => void;
	canRemove: boolean;
}) => {
	const { control } = useFormContext<AddTableFormData>();
	const hasForeignKeys = Boolean(useDatabaseEngine()?.foreignKeys);

	const referencedTable = useWatch({
		control,
		name: `fields.${index}.foreignKey.referencedTable`,
	});

	return (
		<ColumnFieldsRow
			index={index}
			nameAddon={
				hasForeignKeys && (
					<button
						aria-label="Add foreign key"
						className={cn(
							"inline-flex w-7 h-7 items-center justify-center rounded-e-md border border-input bg-background text-muted-foreground/80 text-sm outline-none transition-[color,box-shadow] hover:text-accent-foreground focus:z-10 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
							!referencedTable ? "border-dashed" : "",
						)}
						type="button"
						onClick={() => openForeignKey(index)}
					>
						<LinkIcon
							aria-hidden="true"
							className="size-3"
						/>
					</button>
				)
			}
			actions={
				<div className="flex items-end justify-center">
					<Button
						type="button"
						variant="ghost"
						className="size-9"
						onClick={onRemove}
						disabled={!canRemove}
					>
						<XIcon className="size-4" />
					</Button>
				</div>
			}
		/>
	);
};
