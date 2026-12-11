import type { TableRecord } from "@/features/tables/table.type";
import { stableStringify } from "@/utils/stable-stringify";
import { rowKey } from "./row-identity";

const isValueEqual = (a: unknown, b: unknown): boolean => {
	if (a === b) return true;

	if (typeof a === "object" && typeof b === "object" && a !== null && b !== null) {
		return stableStringify(a) === stableStringify(b);
	}

	return false;
};

interface TableDiffResult {
	hasVisibleChanges: boolean;
	insertedRowIds: string[];
	changedCellKeys: string[];
}

export const diffTableRows = (
	prevRows: TableRecord[] | null | undefined,
	nextRows: TableRecord[] | null | undefined,
	keyColumns: string[],
): TableDiffResult => {
	if (!prevRows || !nextRows) {
		return {
			hasVisibleChanges: false,
			insertedRowIds: [],
			changedCellKeys: [],
		};
	}

	const prevKeys = prevRows.map((r) => rowKey(r, keyColumns));
	const nextKeys = nextRows.map((r) => rowKey(r, keyColumns));

	let hasVisibleChanges = false;

	if (prevRows.length !== nextRows.length) {
		hasVisibleChanges = true;
	} else if (prevKeys.some((k, i) => k !== nextKeys[i])) {
		hasVisibleChanges = true;
	}

	const prevMap = new Map<string, TableRecord>();

	for (let i = 0; i < prevRows.length; i++) {
		prevMap.set(prevKeys[i], prevRows[i]);
	}

	const nextKeySet = new Set(nextKeys);
	const insertedRowIds: string[] = [];
	const changedCellKeys: string[] = [];

	for (let i = 0; i < nextRows.length; i++) {
		const key = nextKeys[i];
		const nextRow = nextRows[i];
		const prevRow = prevMap.get(key);

		if (!prevRow) {
			insertedRowIds.push(key);
			hasVisibleChanges = true;
		} else {
			const allCols = new Set([...Object.keys(prevRow), ...Object.keys(nextRow)]);

			for (const col of allCols) {
				if (!isValueEqual(prevRow[col], nextRow[col])) {
					changedCellKeys.push(`${key}:${col}`);
					hasVisibleChanges = true;
				}
			}
		}
	}

	for (const prevKey of prevKeys) {
		if (!nextKeySet.has(prevKey)) {
			hasVisibleChanges = true;
			break;
		}
	}

	return {
		hasVisibleChanges,
		insertedRowIds,
		changedCellKeys,
	};
};
