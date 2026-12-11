import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { create } from "zustand";
import { onConnectionReset } from "@/stores/connection-reset";
import { useOverlayStore } from "@/stores/overlay.store";

type TableRef = { tableName: string; schemaName: string | undefined };

type SchemaEditState = {
	editingColumn: ColumnInfoSchemaType | null;
	editingTable: TableRef | null;
	renamingColumn: string | null;
	droppingColumn: string | null;
};

export const useSchemaEditStore = create<SchemaEditState>()(() => ({
	editingColumn: null,
	editingTable: null,
	renamingColumn: null,
	droppingColumn: null,
}));

export const openEditColumn = (column: ColumnInfoSchemaType) => {
	useSchemaEditStore.setState({ editingColumn: column });
	useOverlayStore.getState().openOverlay("schema.edit-column");
};

export const openEditTable = (table: TableRef) => {
	useSchemaEditStore.setState({ editingTable: table });
	useOverlayStore.getState().openOverlay("schema.edit-table");
};

export const openRenameColumn = (columnName: string) => {
	useSchemaEditStore.setState({ renamingColumn: columnName });
	useOverlayStore.getState().openOverlay("schema.rename-column");
};

/** Asks to drop a column of the open table, from the schema screen or the grid's header. */
export const openDropColumn = (columnName: string) => {
	useSchemaEditStore.setState({ droppingColumn: columnName });
	useOverlayStore.getState().openOverlay("schema.drop-column");
};

onConnectionReset(() =>
	useSchemaEditStore.setState(useSchemaEditStore.getInitialState(), true),
);
