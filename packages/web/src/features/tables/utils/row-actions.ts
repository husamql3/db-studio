import type { ColumnInfoSchemaType, SqlInsertDialect } from "@db-studio/shared/types";
import { toFormValues } from "@/features/records";
import type { TableRecord } from "@/features/tables/table.types";
import { cellText } from "@/utils/cell-codec";
import type { TableRef } from "@/utils/table-id";

const quoteIdentifier = (name: string, { quote }: SqlInsertDialect) => {
	const close = quote === "[" ? "]" : quote;

	return `${quote}${name.replaceAll(close, close + close)}${close}`;
};

// shortcut: arrays are written as JSON text, which PostgreSQL array columns reject; format
// them per engine if users copy array rows.
const toSqlLiteral = (value: unknown, dialect: SqlInsertDialect) => {
	if (value === null || value === undefined) return "NULL";

	if (typeof value === "boolean") {
		if (dialect.booleanKeywords) return value ? "TRUE" : "FALSE";

		return value ? "1" : "0";
	}

	if (typeof value === "number") return String(value);
	let text = cellText(value);

	if (dialect.backslashEscapes) text = text.replaceAll("\\", "\\\\");

	return `${dialect.unicodePrefix ? "N" : ""}'${text.replaceAll("'", "''")}'`;
};

export const toInsertStatement = ({
	tableName,
	schemaName,
	row,
	dialect,
}: TableRef & { row: TableRecord; dialect: SqlInsertDialect }) => {
	const table = `${schemaName ? `${quoteIdentifier(schemaName, dialect)}.` : ""}${quoteIdentifier(tableName, dialect)}`;
	const columns = Object.keys(row);
	const names = columns.map((name) => quoteIdentifier(name, dialect)).join(", ");
	const values = columns.map((name) => toSqlLiteral(row[name], dialect)).join(", ");

	return `INSERT INTO ${table} (${names}) VALUES (${values});`;
};

// Column defaults that mean the database fills the value itself
// (serial sequences, identities, auto-increment, generated UUIDs).
const GENERATED_DEFAULT_PATTERNS = [
	"nextval(",
	"next_value",
	"auto_increment",
	"autoincrement",
	"identity",
	"uuid_generate",
	"gen_random_uuid",
	"newid(",
	"newsequentialid(",
];

const isGeneratedColumn = ({ columnDefault }: ColumnInfoSchemaType) =>
	GENERATED_DEFAULT_PATTERNS.some((pattern) => columnDefault?.toLowerCase().includes(pattern));

/**
 * Add-record form values for a copy of the row. Leaves out what the database generates, a
 * lone primary key (a copy can never reuse it), and NULLs, so those columns take their default.
 */
export const toDuplicateValues = (row: TableRecord, tableCols: ColumnInfoSchemaType[]) => {
	const isLonePrimaryKey = tableCols.filter((col) => col.isPrimaryKey).length === 1;

	const omitted = new Set(
		tableCols.flatMap((col) =>
			isGeneratedColumn(col) || (col.isPrimaryKey && isLonePrimaryKey) ? [col.columnName] : [],
		),
	);

	return Object.fromEntries(
		Object.entries(toFormValues(row, tableCols)).filter(
			([name]) => !omitted.has(name) && row[name] !== null && row[name] !== undefined,
		),
	);
};
