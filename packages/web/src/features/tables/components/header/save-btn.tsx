import { Button } from "@db-studio/ui/button";
import { Kbd } from "@db-studio/ui/kbd";
import type { OnChangeFn, RowSelectionState } from "@tanstack/react-table";
import { useCallback } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { isMac } from "@/lib/platform";
import { useUpdateRecords } from "../../hooks/use-update-records";
import { useUpdateCellStore } from "../../stores/update-cell.store";

export const SaveBtn = ({
	tableName,
	setRowSelection,
	disabledReason,
}: {
	tableName: string;
	setRowSelection: OnChangeFn<RowSelectionState>;
	disabledReason?: string;
}) => {
	const { getUpdates, getUpdateCount, removeUpdates } = useUpdateCellStore();
	const { saveRecords, isSaving, editScope } = useUpdateRecords(tableName);

	const handleSave = useCallback(async () => {
		if (disabledReason) return;
		const updates = getUpdates(editScope.id);

		if (updates.length === 0) return;

		try {
			await saveRecords(updates);
			removeUpdates(updates);
			setRowSelection({});
		} catch {
			// The mutation hook already reported the failure through toast.promise.
		}
	}, [disabledReason, getUpdates, editScope.id, saveRecords, removeUpdates, setRowSelection]);

	const updateCount = getUpdateCount(editScope.id);

	// Cmd/Ctrl+S saves the staged edits instead of opening the browser's Save Page dialog.
	useHotkeys(
		"mod+s",
		() => void handleSave(),
		{
			enabled: updateCount > 0 && !isSaving && !disabledReason,
			preventDefault: true,
			enableOnFormTags: true,
		},
		[handleSave],
	);

	if (updateCount === 0) {
		return null;
	}

	return (
		<Button
			size="segment"
			type="button"
			variant="default"
			className="border-l-0 border-r border-border bg-green-700 text-white hover:bg-green-800"
			onClick={handleSave}
			aria-label="Save changes to the table"
			disabled={isSaving || Boolean(disabledReason)}
			title={disabledReason}
		>
			Save Changes
			<span className="ml-1.5 px-1.5 text-[10px] bg-white/20 border border-white/20 rounded">
				{updateCount}
			</span>
			<Kbd className="ml-1.5 border-white/20 bg-white/10 text-white/80">
				{isMac ? "⌘S" : "Ctrl+S"}
			</Kbd>
		</Button>
	);
};
