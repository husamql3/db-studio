import type { ColumnInfoSchemaType, StandardizedDataType } from "@db-studio/shared/types";
import { stableStringify } from "./stable-stringify";

/**
 * What reads and writes a column's values: its kind (`dataType`, which also picks the grid
 * editor and the record form input), the type behind it, its labels and whether it takes NULL.
 */
type CellColumn = Pick<
	ColumnInfoSchemaType,
	"dataType" | "dataTypeLabel" | "enumValues" | "isNullable"
>;

/** A pending value meaning "set this cell to its column default"; compared by identity. */
export const CELL_DEFAULT = Object.freeze({ default: true });

/** The label NULL, a pending DEFAULT and empty text show as; no real value can mimic one. */
export const cellMarker = (value: unknown) => {
	if (value === null || value === undefined) return "NULL";

	if (value === CELL_DEFAULT) return "DEFAULT";

	return value === "" ? "EMPTY" : null;
};

/** A value as the text a cell shows, copies and starts editing from; NULL and DEFAULT have none. */
export const cellText = (value: unknown): string => {
	if (value === null || value === undefined || value === CELL_DEFAULT) return "";

	if (typeof value !== "object") return String(value);

	try {
		return JSON.stringify(value);
	} catch {
		return String(value);
	}
};

/** Values are the same when they hold the same data, whatever their key order; DEFAULT is only itself. */
export const sameCellValue = (a: unknown, b: unknown) =>
	a === b ||
	(a !== CELL_DEFAULT &&
		b !== CELL_DEFAULT &&
		typeof a === "object" &&
		typeof b === "object" &&
		a !== null &&
		b !== null &&
		stableStringify(a) === stableStringify(b));

/**
 * A stored value as the grid edits it: a JSON column can arrive as its text, and a boolean as 0/1
 * (MySQL tinyint(1), SQLite).
 */
export const readCellValue = (value: unknown, column: CellColumn) => {
	if (column.dataType === "boolean" && typeof value === "number") return value !== 0;

	if (column.dataType !== "json" || typeof value !== "string") return value;

	try {
		return JSON.parse(value);
	} catch {
		return value;
	}
};

const INTEGER_LABELS = new Set<StandardizedDataType>([
	"int",
	"bigint",
	"smallint",
	"tinyint",
	"mediumint",
]);

const BOOLEAN_WORDS = new Map([
	["true", true],
	["t", true],
	["yes", true],
	["1", true],
	["false", false],
	["f", false],
	["no", false],
	["0", false],
]);

// Up to 15 significant digits survive a double, so the value stays a number (MongoDB keeps the
// field numeric); a longer one, a bigint or numeric past 2^53, stays text so it is not rounded.
const exactNumber = (text: string, value: number) => {
	const digits = text.replace(/^[-+]|e.*$|\./gi, "").replace(/^0+|0+$/g, "");

	// Outside the normal double range (1e-400 → 0, subnormals) digits are lost, so keep the text.
	const exact = value === 0 ? digits === "" : Math.abs(value) >= 2.2250738585072014e-308;

	return digits.length <= 15 && exact ? value : text;
};

const parseJson = (text: string): { value: unknown } | { error: string } => {
	try {
		return { value: JSON.parse(text) };
	} catch {
		return { error: "Invalid JSON" };
	}
};

/**
 * The value typed, pasted or imported text stands for in a column, or why it stands for none.
 * Text is kept as it is; other kinds ignore surrounding spaces. Empty text is NULL where the
 * column takes it, else the empty string in a text column; the grid's EMPTY action sets the
 * empty string anywhere.
 */
export const parseCellText = (
	text: string,
	column: CellColumn,
): { value: unknown } | { error: string } => {
	const trimmed = column.dataType === "text" ? text : text.trim();

	if (trimmed === "") {
		if (column.isNullable) return { value: null };

		return column.dataType === "text" ? { value: "" } : { error: "Required" };
	}

	switch (column.dataType) {
		case "text":
			return { value: text };
		case "number": {
			const value = Number(trimmed);

			if (!Number.isFinite(value)) return { error: "Not a number" };

			if (INTEGER_LABELS.has(column.dataTypeLabel) && !Number.isInteger(value)) {
				return { error: "Not a whole number" };
			}

			return { value: exactNumber(trimmed, value) };
		}

		case "boolean": {
			const value = BOOLEAN_WORDS.get(trimmed.toLowerCase());

			return value === undefined ? { error: "Not true or false" } : { value };
		}

		case "enum":
			return column.enumValues?.includes(text)
				? { value: text }
				: { error: `Not one of ${column.enumValues?.join(", ")}` };
		case "json":
			return parseJson(trimmed);
		case "array": {
			const parsed = parseJson(trimmed);

			return "value" in parsed && !Array.isArray(parsed.value)
				? { error: "Not a JSON array" }
				: parsed;
		}

		case "date":
			return Number.isNaN(Date.parse(trimmed)) ? { error: "Not a date" } : { value: trimmed };
	}
};
