import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { useEffect, useMemo, useRef } from "react";
import { useForm } from "react-hook-form";
import type { TableRecord } from "@/features/tables/table.type";
import { useRowDetailsStore } from "../stores/row-details.store";
import { toFormValues } from "../utils/row-details-utils";
import { rowKey, rowKeyColumns } from "../utils/row-identity";

/**
 * The row-details draft: the form itself, how it re-syncs against refreshed
 * rows, and the key columns a save must address. Kept apart from the sheet so
 * the synchronization rules can change without touching the rendering.
 */
export const useRowDetailsForm = ({
	tableName,
	tableCols,
	row,
	rowIndex,
}: {
	tableName: string;
	tableCols?: ColumnInfoSchemaType[];
	row: TableRecord | undefined;
	rowIndex: number | null;
}) => {
	const { setDirty } = useRowDetailsStore();

	const keyColumns = useMemo(() => rowKeyColumns(tableCols ?? []), [tableCols]);

	const columnsSignature = useMemo(
		() => JSON.stringify((tableCols ?? []).map((col) => col.columnName)),
		[tableCols],
	);

	const methods = useForm<Record<string, string>>({
		defaultValues: useMemo(() => toFormValues(row, tableCols), [row, tableCols]),
	});

	const { formState } = methods;
	const isDirty = formState.isDirty;

	// Navigation guards and Live mode both read the draft's dirty state.
	useEffect(() => {
		setDirty(isDirty);
	}, [isDirty, setDirty]);

	const pkDirty = (tableCols ?? []).some(
		(col) => col.isPrimaryKey && Boolean(formState.dirtyFields[col.columnName]),
	);

	const lastRowRef = useRef<TableRecord | undefined>(undefined);
	const lastRecordIdentityRef = useRef<string | undefined>(undefined);
	const lastRowIndexRef = useRef<number | null>(null);
	const lastTableNameRef = useRef<string | null>(null);
	const lastColsSigRef = useRef<string>(columnsSignature);

	// Synchronize form values with the active row. An untouched draft resets from
	// the refreshed row so displayed values stay consistent. Dirty edits are preserved
	// only when the refreshed row has the same stable record identity.
	useEffect(() => {
		const currentIdentity =
			row && tableCols ? rowKey(row, keyColumns) : undefined;

		const isSameSelection =
			tableName === lastTableNameRef.current &&
			rowIndex === lastRowIndexRef.current &&
			columnsSignature === lastColsSigRef.current;

		if (!isSameSelection) {
			lastTableNameRef.current = tableName;
			lastRowIndexRef.current = rowIndex;
			lastColsSigRef.current = columnsSignature;
			lastRowRef.current = row;
			lastRecordIdentityRef.current = currentIdentity;
			methods.reset(toFormValues(row, tableCols));

			return;
		}

		if (row === lastRowRef.current) {
			return;
		}

		lastRowRef.current = row;

		const freshValues = toFormValues(row, tableCols);

		if (!isDirty) {
			lastRecordIdentityRef.current = currentIdentity;
			methods.reset(freshValues);

			return;
		}

		const sameIdentity =
			currentIdentity !== undefined &&
			lastRecordIdentityRef.current !== undefined &&
			currentIdentity === lastRecordIdentityRef.current;

		if (sameIdentity) {
			methods.reset(freshValues, { keepDirtyValues: true });
		} else {
			lastRecordIdentityRef.current = currentIdentity;
			methods.reset(freshValues);
		}
	}, [
		row,
		tableCols,
		keyColumns,
		tableName,
		rowIndex,
		columnsSignature,
		methods,
		isDirty,
	]);

	return {
		methods,
		isDirty,
		pkDirty,
		keyColumns,
	};
};
