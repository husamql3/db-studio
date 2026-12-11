import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useActiveConnection } from "@/hooks/use-database-engine";
import { useTableSchemaName } from "@/hooks/use-table-schema-name";
import { useDatabaseStore } from "@/stores/database.store";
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
	tableCols,
}: {
	tableName: string;
	tableCols?: ColumnInfoSchemaType[];
}) => {
	const { selectedDatabase } = useDatabaseStore();
	const dbType = useActiveConnection()?.dbType;
	const schemaName = useTableSchemaName();
	const { prefsByTable, setColumnPrefs, clearColumnPrefs } = useColumnPreferencesStore();

	const schemaCols = useMemo(() => (tableCols ?? []).map((c) => c.columnName), [tableCols]);

	// Content-based key: callers (or mocked hooks) may hand back a new array
	// identity every render, so effect deps must never use `tableCols` directly.
	const schemaKey = useMemo(() => schemaCols.join("\n"), [schemaCols]);

	const key = useMemo(
		() => ({ dbType: dbType ?? "", database: selectedDatabase ?? "", schemaName, tableName }),
		[dbType, selectedDatabase, schemaName, tableName],
	);

	// The store keeps every table's preferences, so switching scope is just a
	// different lookup — no reload, and every consumer re-renders together.
	const prefs = prefsByTable[makeColumnPrefKey(key)] ?? EMPTY_COLUMN_PREFS;

	// Reconcile on schema change: new columns appended, removed ones pruned.
	// `schemaKey` keeps this stable across re-renders that only change array
	// identity; the no-op guard breaks any save→re-render cycle.
	const schemaColsRef = useRef(schemaCols);
	useLayoutEffect(() => {
		schemaColsRef.current = schemaCols;
	}, [schemaCols]);
	useEffect(() => {
		if (schemaKey.length === 0) return;
		const current = getColumnPrefs(key);
		const reconciled = reconcileColumnPrefs(schemaColsRef.current, current);

		if (sameColumnPrefs(current, reconciled)) return;
		setColumnPrefs(key, reconciled);
	}, [key, schemaKey, setColumnPrefs]);

	// Writes go through the same no-op guard: an update that reconciles to the
	// stored state does not touch the store and so does not re-render.
	const update = useCallback(
		(next: ColumnPrefs) => {
			const reconciled = reconcileColumnPrefs(schemaColsRef.current, next);

			if (sameColumnPrefs(getColumnPrefs(key), reconciled)) return;
			setColumnPrefs(key, reconciled);
		},
		[key, setColumnPrefs],
	);

	const reconciledPrefs = useCallback(
		() => reconcileColumnPrefs(schemaColsRef.current, getColumnPrefs(key)),
		[key],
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

	const moveColumn = useCallback(
		(columnName: string, direction: -1 | 1, scopeCols?: string[]) => {
			const reconciled = reconciledPrefs();
			const list = scopeCols ?? reconciled.order;
			const index = list.indexOf(columnName);
			const targetIndex = index + direction;

			if (index === -1 || targetIndex < 0 || targetIndex >= list.length) return;
			const targetCol = list[targetIndex];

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
		(sourceCol: string, targetCol: string, position?: "before" | "after") => {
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
