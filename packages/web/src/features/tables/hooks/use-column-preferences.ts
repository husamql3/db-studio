import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { useCallback, useMemo } from "react";
import { useActiveConnection } from "@/hooks/use-database-engine";
import { useDatabaseStore } from "@/stores/database.store";
import type { TableRef } from "@/utils/table-id";
import {
	applyColumnPrefs,
	type ColumnPrefs,
	EMPTY_COLUMN_PREFS,
	getColumnPrefs,
	makeColumnPrefKey,
	reconcileColumnPrefs,
	reorderColumns,
	sameColumnPrefs,
	useColumnPreferencesStore,
} from "../stores/column-preferences.store";

export const useColumnPreferences = ({
	tableName,
	schemaName,
	tableCols,
}: TableRef & { tableCols?: ColumnInfoSchemaType[] }) => {
	const { selectedDatabase } = useDatabaseStore();
	const dbType = useActiveConnection()?.dbType;
	const { prefsByTable, setColumnPrefs, clearColumnPrefs } = useColumnPreferencesStore();

	const schemaCols = useMemo(() => (tableCols ?? []).map((c) => c.columnName), [tableCols]);

	const key = useMemo(
		() => ({ dbType: dbType ?? "", database: selectedDatabase ?? "", schemaName, tableName }),
		[dbType, selectedDatabase, schemaName, tableName],
	);

	// Stored preferences can name dropped columns and miss new ones: every read and write
	// reconciles them with the columns the table has now.
	const prefs = prefsByTable[makeColumnPrefKey(key)] ?? EMPTY_COLUMN_PREFS;

	// An update that reconciles to the stored state leaves the store, and so its readers, alone.
	const update = useCallback(
		(next: ColumnPrefs) => {
			const reconciled = reconcileColumnPrefs(schemaCols, next);

			if (sameColumnPrefs(getColumnPrefs(key), reconciled)) return;
			setColumnPrefs(key, reconciled);
		},
		[key, schemaCols, setColumnPrefs],
	);

	const reconciledPrefs = useCallback(
		() => reconcileColumnPrefs(schemaCols, getColumnPrefs(key)),
		[key, schemaCols],
	);

	const toggleColumn = useCallback(
		(columnName: string) => {
			const reconciled = reconciledPrefs();
			const hiddenSet = new Set(reconciled.hidden);

			if (hiddenSet.has(columnName)) {
				hiddenSet.delete(columnName);
			} else {
				hiddenSet.add(columnName);
			}

			update({ ...reconciled, hidden: [...hiddenSet] });
		},
		[reconciledPrefs, update],
	);

	/** Moves `columnName` past its neighbour in `scopeCols`, the columns the menu lists. */
	const moveColumn = useCallback(
		(columnName: string, direction: -1 | 1, scopeCols: string[]) => {
			const reconciled = reconciledPrefs();
			const index = scopeCols.indexOf(columnName);
			const targetIndex = index + direction;

			if (index === -1 || targetIndex < 0 || targetIndex >= scopeCols.length) return;
			const targetCol = scopeCols[targetIndex];

			const order = reorderColumns(
				reconciled.order,
				columnName,
				targetCol,
				direction === -1 ? "before" : "after",
			);

			update({ ...reconciled, order });
		},
		[reconciledPrefs, update],
	);

	const reorderColumn = useCallback(
		(sourceCol: string, targetCol: string, position: "before" | "after") => {
			const reconciled = reconciledPrefs();
			const order = reorderColumns(reconciled.order, sourceCol, targetCol, position);
			update({ ...reconciled, order });
		},
		[reconciledPrefs, update],
	);

	const showAllColumns = useCallback(() => {
		const reconciled = reconciledPrefs();
		update({ ...reconciled, hidden: [] });
	}, [reconciledPrefs, update]);

	const resetColumns = useCallback(() => {
		clearColumnPrefs(key);
	}, [key, clearColumnPrefs]);

	// Full reconciled order (visible + hidden in place) — what the menu renders.
	const orderedColumns = useMemo(
		() => reconcileColumnPrefs(schemaCols, prefs).order,
		[schemaCols, prefs],
	);

	// Applied view: visible columns in display order — what the table renders.
	const visibleColumns = useMemo(
		() => applyColumnPrefs(schemaCols, prefs),
		[schemaCols, prefs],
	);

	return {
		orderedColumns,
		visibleColumns,
		toggleColumn,
		moveColumn,
		reorderColumn,
		showAllColumns,
		resetColumns,
	};
};
