import { Button } from "@db-studio/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@db-studio/ui/sheet";
import { useFormContext } from "react-hook-form";
import type { AddTableFormData } from "@/features/table-builder/utils/create-table-form";
import { useOverlayStore } from "@/stores/overlay.store";
import { useForeignKeyStore } from "../../stores/foreign-key.store";
import { ForeignKeySelectorField } from "./foreign-key-selector-field";
import { ReferencedTableField } from "./referenced-table-field";

const close = () => useOverlayStore.getState().closeOverlay("table-builder.add-foreign-key");

/** The foreign key of the column row `openForeignKey` names. */
export const AddForeignKeyForm = () => {
	const { isOverlayOpen } = useOverlayStore();
	const { index } = useForeignKeyStore();
	const { setValue } = useFormContext<AddTableFormData>();

	return (
		<Sheet
			open={isOverlayOpen("table-builder.add-foreign-key")}
			onOpenChange={(open) => {
				if (!open) close();
			}}
		>
			<SheetContent className="max-w-lg!">
				<SheetHeader>
					<SheetTitle>Add foreign key relationship</SheetTitle>
				</SheetHeader>
				{index !== null && (
					<div className="flex flex-col justify-between px-5 py-6 h-full flex-1">
						<div className="space-y-6 flex-1">
							<ReferencedTableField index={index} />
							<ForeignKeySelectorField index={index} />
						</div>

						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => {
								setValue(`fields.${index}.foreignKey`, undefined);
								close();
							}}
						>
							<span className="text-xs">Reset Foreign Key</span>
						</Button>
					</div>
				)}
			</SheetContent>
		</Sheet>
	);
};
