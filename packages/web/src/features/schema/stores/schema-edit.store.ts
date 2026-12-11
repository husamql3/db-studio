import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { create } from "zustand";
import { onConnectionReset } from "@/stores/connection-reset";
import { useOverlayStore } from "@/stores/overlay.store";

type TableRef = { tableName: string; schemaName: string | undefined };

type SchemaEditState = {
	editingColumn: ColumnInfoSchemaType | null;
	editingTable: TableRef | null;
};

export const useSchemaEditStore = create<SchemaEditState>()(() => ({
	editingColumn: null,
	editingTable: null,
}));

export const openEditColumn = (column: ColumnInfoSchemaType) => {
	useSchemaEditStore.setState({ editingColumn: column });
	useOverlayStore.getState().openOverlay("schema.edit-column");
};

export const openEditTable = (table: TableRef) => {
	useSchemaEditStore.setState({ editingTable: table });
	useOverlayStore.getState().openOverlay("schema.edit-table");
};

onConnectionReset(() =>
	useSchemaEditStore.setState(useSchemaEditStore.getInitialState(), true),
);
