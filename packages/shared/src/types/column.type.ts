/** A type the column form offers: its picker group and one line about it. */
type ColumnTypeEntry = {
	category: string;
	description: string;
	/** Can be declared as an array of the type (the form's "Define as Array"). */
	arrayable?: true;
};

/**
 * The PostgreSQL type names the column form offers on relational engines, in picker order. Every
 * other engine's query builder maps each of them, so adding one here fails typecheck until they
 * all do.
 */
export const FORM_COLUMN_TYPES = {
	int2: { category: "numeric", description: "Signed two-byte integer", arrayable: true },
	int4: { category: "numeric", description: "Signed four-byte integer", arrayable: true },
	int8: { category: "numeric", description: "Signed eight-byte integer", arrayable: true },
	float4: {
		category: "numeric",
		description: "Single precision floating-point number (4 bytes)",
		arrayable: true,
	},
	float8: {
		category: "numeric",
		description: "Double precision floating-point number (8 bytes)",
		arrayable: true,
	},
	numeric: {
		category: "numeric",
		description: "Exact numeric of selectable precision",
		arrayable: true,
	},
	serial: { category: "numeric", description: "Auto-incrementing four-byte integer" },
	bigserial: { category: "numeric", description: "Auto-incrementing eight-byte integer" },
	text: { category: "text", description: "Variable-length character string", arrayable: true },
	varchar: {
		category: "text",
		description: "Variable-length character string",
		arrayable: true,
	},
	char: { category: "text", description: "Fixed-length character string", arrayable: true },
	uuid: { category: "text", description: "Universally unique identifier", arrayable: true },
	boolean: {
		category: "boolean",
		description: "Logical boolean (true/false)",
		arrayable: true,
	},
	date: {
		category: "datetime",
		description: "Calendar date (year, month, day)",
		arrayable: true,
	},
	time: { category: "datetime", description: "Time of day (no time zone)", arrayable: true },
	timestamp: {
		category: "datetime",
		description: "Date and time (no time zone)",
		arrayable: true,
	},
	timestamptz: {
		category: "datetime",
		description: "Date and time with time zone",
		arrayable: true,
	},
	interval: { category: "datetime", description: "Time span", arrayable: true },
	json: { category: "json", description: "Textual JSON data", arrayable: true },
	jsonb: { category: "json", description: "Binary JSON data, decomposed", arrayable: true },
	bytea: { category: "binary", description: 'Binary data ("byte array")', arrayable: true },
	inet: { category: "network", description: "IPv4 or IPv6 host address", arrayable: true },
	cidr: { category: "network", description: "IPv4 or IPv6 network address", arrayable: true },
	macaddr: {
		category: "network",
		description: "MAC (Media Access Control) address",
		arrayable: true,
	},
	macaddr8: {
		category: "network",
		description: "MAC address (EUI-64 format)",
		arrayable: true,
	},
	point: { category: "geometric", description: "Geometric point on a plane" },
	line: { category: "geometric", description: "Infinite line on a plane" },
	polygon: { category: "geometric", description: "Closed geometric path on a plane" },
	xml: { category: "other", description: "XML data" },
} as const satisfies Record<string, ColumnTypeEntry>;

export type FormColumnType = keyof typeof FORM_COLUMN_TYPES;

/**
 * The BSON types the column form offers on document engines, in picker order: every type a
 * `$jsonSchema` validator can name but its "number" alias.
 */
export const MONGO_BSON_TYPES = {
	double: { category: "numeric", description: "64-bit floating point number" },
	int: { category: "numeric", description: "32-bit signed integer" },
	long: { category: "numeric", description: "64-bit signed integer" },
	decimal: { category: "numeric", description: "128-bit decimal value" },
	string: { category: "text", description: "UTF-8 string" },
	javascript: { category: "text", description: "JavaScript code" },
	javascriptWithScope: { category: "text", description: "JavaScript code with scope" },
	symbol: { category: "text", description: "Symbol (deprecated)" },
	bool: { category: "boolean", description: "Boolean true/false" },
	date: { category: "datetime", description: "UTC datetime" },
	timestamp: { category: "datetime", description: "MongoDB timestamp" },
	object: { category: "document", description: "Embedded document" },
	array: { category: "document", description: "Array value" },
	objectId: { category: "document", description: "ObjectId value" },
	binData: { category: "binary", description: "Binary data" },
	regex: { category: "binary", description: "Regular expression" },
	undefined: { category: "legacy", description: "Undefined (deprecated)" },
	dbPointer: { category: "legacy", description: "DB pointer (deprecated)" },
	null: { category: "special", description: "Null value" },
	minKey: { category: "special", description: "Minimum BSON value" },
	maxKey: { category: "special", description: "Maximum BSON value" },
} as const satisfies Record<string, ColumnTypeEntry>;

export type MongoBsonType = keyof typeof MONGO_BSON_TYPES;

const SERIAL_TYPES = new Set([
	"serial",
	"serial4",
	"bigserial",
	"serial8",
	"smallserial",
	"serial2",
]);

/** A PostgreSQL serial type from the column form, which other engines turn into an auto id. */
export const isSerialType = (columnType: string) =>
	SERIAL_TYPES.has(columnType.toLowerCase().trim());

/** A column the database numbers itself: an identity, or one of a serial type. */
export const isAutoIncrement = (field: { columnType: string; isIdentity?: boolean }) =>
	field.isIdentity === true || isSerialType(field.columnType);
