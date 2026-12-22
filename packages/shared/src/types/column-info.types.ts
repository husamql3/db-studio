import { z } from "zod";

const dataTypes = ["text", "boolean", "number", "enum", "json", "date", "array"] as const;

export const dataTypesSchema = z.enum(dataTypes);

export type DataTypes = z.infer<typeof dataTypesSchema>;

export const DataTypes = dataTypesSchema.enum;

const standardizedDataTypes = [
	// PostgreSQL numeric types
	"int",
	"bigint",
	"smallint",
	"numeric",
	"float",
	"double",
	"money",
	// MySQL numeric types
	"tinyint",
	"mediumint",
	"bit",
	// Boolean
	"boolean",
	// Text types (shared)
	"text",
	"varchar",
	"char",
	// MySQL text types
	"tinytext",
	"mediumtext",
	"longtext",
	// JSON types
	"json",
	"jsonb",
	"xml",
	// UUID
	"uuid",
	// Date/Time types (shared)
	"date",
	"time",
	"timestamp",
	// PostgreSQL date/time
	"timestamptz",
	"interval",
	// MySQL date/time
	"datetime",
	"year",
	// PostgreSQL binary/network/geometric types
	"bytea",
	"inet",
	"cidr",
	"macaddr",
	"macaddr8",
	"point",
	"line",
	"polygon",
	// MySQL binary types
	"binary",
	"varbinary",
	"blob",
	"tinyblob",
	"mediumblob",
	"longblob",
	// Complex types (shared)
	"array",
	"enum",
	// MySQL set type
	"set",
	// MongoDB BSON types with no closer label
	"decimal",
	"objectId",
	"binData",
	"regex",
	"javascript",
	"symbol",
	"minKey",
	"maxKey",
] as const;

export const standardizedDataTypeSchema = z.enum(standardizedDataTypes);

export const StandardizedDataType = standardizedDataTypeSchema.enum;

export type StandardizedDataType = z.infer<typeof standardizedDataTypeSchema>;

/** The cell variant of a column with each type label. */
export const DATA_TYPE_OF_LABEL: Record<StandardizedDataType, DataTypes> = {
	int: "number",
	bigint: "number",
	smallint: "number",
	numeric: "number",
	float: "number",
	double: "number",
	money: "number",
	tinyint: "number",
	mediumint: "number",
	bit: "number",
	boolean: "boolean",
	text: "text",
	varchar: "text",
	char: "text",
	tinytext: "text",
	mediumtext: "text",
	longtext: "text",
	json: "json",
	jsonb: "json",
	xml: "text",
	uuid: "text",
	date: "date",
	time: "text",
	timestamp: "date",
	timestamptz: "date",
	interval: "text",
	datetime: "date",
	year: "text",
	bytea: "text",
	inet: "text",
	cidr: "text",
	macaddr: "text",
	macaddr8: "text",
	point: "text",
	line: "text",
	polygon: "text",
	binary: "text",
	varbinary: "text",
	blob: "text",
	tinyblob: "text",
	mediumblob: "text",
	longblob: "text",
	array: "array",
	enum: "enum",
	set: "enum",
	decimal: "text",
	objectId: "text",
	binData: "text",
	regex: "text",
	javascript: "text",
	symbol: "text",
	minKey: "text",
	maxKey: "text",
};

export const columnInfoSchema = z.object({
	columnName: z.string(),
	dataType: dataTypesSchema,
	dataTypeLabel: standardizedDataTypeSchema,
	isNullable: z.boolean(),
	columnDefault: z.string().nullable(),
	isPrimaryKey: z.boolean(),
	isForeignKey: z.boolean(),
	referencedTable: z.string().nullable(),
	/**
	 * The schema holding the referenced table, in the terms of `TableInfo.schemaName`. Absent
	 * when that table is listed without a schema.
	 */
	referencedSchema: z.string().optional(),
	referencedColumn: z.string().nullable(),
	enumValues: z.array(z.string()).nullable(),
});

export type ColumnInfoSchemaType = z.infer<typeof columnInfoSchema>;
