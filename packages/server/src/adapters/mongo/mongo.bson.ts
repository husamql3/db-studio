import type { DataTypes, MongoBsonType, StandardizedDataType } from "@db-studio/shared/types";
import type {
	Binary,
	BSONRegExp,
	BSONSymbol,
	Code,
	DBRef,
	Decimal128,
	Document,
	Double,
	Int32,
	Long,
	MaxKey,
	MinKey,
	ObjectId,
	Timestamp,
} from "mongodb";
import { loadedDriver } from "@/drivers.js";
import { HTTPException } from "@/http-exception.js";

/** A value the driver reads as one of its classes, told apart by `_bsontype`. */
type Wrapper =
	| Binary
	| BSONRegExp
	| BSONSymbol
	| Code
	| DBRef
	| Decimal128
	| Double
	| Int32
	| Long
	| MaxKey
	| MinKey
	| ObjectId
	| Timestamp;

/** A value a document field holds, as the driver writes it. */
type BsonValue =
	| string
	| number
	| boolean
	| Date
	| null
	| Wrapper
	| BsonValue[]
	| { [field: string]: BsonValue };

/** A field's value as the grid shows it. */
export type Cell = string | number | boolean | null | Cell[] | { [field: string]: Cell };

interface BsonType {
	/** The cell type and type label `getTableColumns` gives a field holding this type. */
	column?: { dataType: DataTypes; label: StandardizedDataType };
	/** The driver class a value of this type reads as. */
	wrapper?: Wrapper["_bsontype"];
	/** A value of this type written as `text`; undefined when the text is none. */
	read?: (text: string) => BsonValue | undefined;
	/** The value a new field of this type gets without a default; null when there is none. */
	zero?: () => BsonValue | undefined;
}

const NUMERIC = { dataType: "number", label: "numeric" } as const;

const labeled = (label: StandardizedDataType) => ({ dataType: "text", label }) as const;

const parsed = (text: string): BsonValue | undefined => {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
};

const finite = (text: string) => {
	const value = Number(text);

	return text.trim() !== "" && Number.isFinite(value) ? value : undefined;
};

const int32 = (text: string) => {
	const value = finite(text);

	return value !== undefined && value === (value | 0) ? value : undefined;
};

const double = (text: string) => {
	const value = finite(text);

	return value === undefined ? undefined : new (loadedDriver("mongodb").Double)(value);
};

const long = (text: string) => {
	const digits = text.trim();

	if (!/^-?\d+$/.test(digits)) return undefined;
	const value = BigInt(digits);

	return BigInt.asIntN(64, value) === value
		? loadedDriver("mongodb").Long.fromBigInt(value)
		: undefined;
};

const decimal = (text: string) => {
	try {
		return loadedDriver("mongodb").Decimal128.fromString(text.trim());
	} catch {
		return undefined;
	}
};

/**
 * Every BSON type a `$jsonSchema` validator can name: the ones the column form offers
 * (`MONGO_BSON_TYPES`) and their "number" alias. A type with no closer label is labeled with its
 * BSON type, which `toBsonType` takes back, so saving an edit form unchanged keeps the field's
 * type.
 */
const BSON_TYPE_TABLE = {
	double: { column: NUMERIC, wrapper: "Double", read: double, zero: () => double("0") },
	string: {
		column: { dataType: "text", label: "text" },
		read: (text) => text,
		zero: () => "",
	},
	// A DBRef is a document holding $ref and $id.
	object: {
		column: { dataType: "json", label: "json" },
		wrapper: "DBRef",
		read: (text) => {
			const value = parsed(text);

			return value && typeof value === "object" && !Array.isArray(value) ? value : undefined;
		},
		zero: () => ({}),
	},
	array: {
		column: { dataType: "array", label: "array" },
		read: (text) => {
			const value = parsed(text);

			return Array.isArray(value) ? value : undefined;
		},
		zero: () => [],
	},
	binData: { column: labeled("binData"), wrapper: "Binary" },
	undefined: {},
	objectId: {
		column: labeled("objectId"),
		wrapper: "ObjectId",
		read: (text) => {
			const { ObjectId } = loadedDriver("mongodb");

			return ObjectId.isValid(text.trim()) ? new ObjectId(text.trim()) : undefined;
		},
	},
	bool: {
		column: { dataType: "boolean", label: "boolean" },
		read: (text) =>
			text.trim() === "true" ? true : text.trim() === "false" ? false : undefined,
		zero: () => false,
	},
	// A BSON Date is a UTC instant, labeled like PostgreSQL's timestamptz.
	date: {
		column: { dataType: "date", label: "timestamptz" },
		read: (text) => {
			const value = new Date(text);

			return Number.isNaN(value.getTime()) ? undefined : value;
		},
		zero: () => new Date(),
	},
	null: { read: (text) => (text.trim() === "null" ? null : undefined) },
	regex: { column: labeled("regex"), wrapper: "BSONRegExp" },
	dbPointer: {},
	javascript: { column: labeled("javascript"), wrapper: "Code" },
	symbol: { column: labeled("symbol"), wrapper: "BSONSymbol" },
	javascriptWithScope: {},
	int: { column: NUMERIC, wrapper: "Int32", read: int32, zero: () => 0 },
	timestamp: { column: labeled("timestamp"), wrapper: "Timestamp" },
	long: { column: NUMERIC, wrapper: "Long", read: long, zero: () => long("0") },
	decimal: {
		column: labeled("decimal"),
		wrapper: "Decimal128",
		read: decimal,
		zero: () => decimal("0"),
	},
	minKey: { column: labeled("minKey"), wrapper: "MinKey" },
	maxKey: { column: labeled("maxKey"), wrapper: "MaxKey" },
	// $jsonSchema's alias for int, long, double and decimal.
	number: { read: finite, zero: () => 0 },
} satisfies Record<MongoBsonType | "number", BsonType>;

export type BsonTypeName = keyof typeof BSON_TYPE_TABLE;

const BSON_TYPES: Record<BsonTypeName, BsonType> = BSON_TYPE_TABLE;

const isBsonType = (name: string): name is BsonTypeName => Object.hasOwn(BSON_TYPES, name);

/** The BSON type each label stands for; "numeric" is $jsonSchema's "number", any number type. */
const LABEL_TYPES = new Map<string, string>(
	Object.entries(BSON_TYPES).flatMap(([name, { column }]) =>
		column ? [[column.label, column.label === "numeric" ? "number" : name]] : [],
	),
);

/** The BSON type a column type names, as a BSON type or a `getTableColumns` label; 400 otherwise. */
export const toBsonType = (columnType: string, columnName: string): BsonTypeName => {
	const name = LABEL_TYPES.get(columnType) ?? columnType;

	if (!isBsonType(name)) {
		throw new HTTPException(400, {
			message: `Unsupported MongoDB BSON type "${columnType}" for field "${columnName}"`,
		});
	}

	return name;
};

const WRAPPER_TYPES = new Map<string, BsonTypeName>(
	Object.entries(BSON_TYPES).flatMap(([name, { wrapper }]) =>
		wrapper && isBsonType(name) ? [[wrapper, name]] : [],
	),
);

/** The BSON type of a value the driver read; null for null and a missing value. */
export const bsonTypeOf = (value: unknown): BsonTypeName => {
	if (value === null || value === undefined) return "null";

	if (value instanceof Date) return "date";

	if (value instanceof RegExp) return "regex";

	if (typeof value === "boolean") return "bool";

	if (typeof value === "number") return Number.isInteger(value) ? "int" : "double";

	if (typeof value === "bigint") return "long";

	if (Array.isArray(value)) return "array";

	if (typeof value === "object")
		return ("_bsontype" in value && WRAPPER_TYPES.get(String(value._bsontype))) || "object";

	return "string";
};

/** The cell type and label of a field: its first sampled type but null; text when only null was seen. */
export const columnOf = (types: Iterable<BsonTypeName>) => {
	const type = [...types].find((sampled) => sampled !== "null") ?? "string";

	return BSON_TYPES[type].column ?? BSON_TYPE_TABLE.string.column;
};

/** The value a new field of `type` gets from its default text; 400 when the text is no such value. */
export const fieldDefault = (
	type: BsonTypeName,
	text: string | null | undefined,
): BsonValue => {
	const { read, zero } = BSON_TYPES[type];

	if (!text?.trim()) return zero?.() ?? null;
	const value = read?.(text);

	if (value === undefined)
		throw new HTTPException(400, { message: `"${text}" is no default for a ${type} field` });

	return value;
};

/** A filter's text, then each value of another type it reads as; a filter matches any of them. */
export const readings = (text: string): BsonValue[] => [
	text,
	...(["null", "bool", "number", "objectId"] as const).flatMap((type) => {
		const value = BSON_TYPES[type].read?.(text);

		return value === undefined ? [] : [value];
	}),
];

const wrapperText = (value: Wrapper): Cell => {
	switch (value._bsontype) {
		case "ObjectId":
			return value.toHexString();
		case "Binary":
			return value.sub_type === loadedDriver("mongodb").Binary.SUBTYPE_UUID
				? value.toUUID().toHexString()
				: value.toString("base64");
		case "BSONRegExp":
			return `/${value.pattern}/${value.options}`;
		case "Timestamp":
			return `Timestamp({ t: ${value.t}, i: ${value.i} })`;
		case "Code":
			return value.code;
		case "BSONSymbol":
			return value.value;
		case "DBRef":
			return toCell(value.toJSON());
		case "Int32":
		case "Double":
			return value.value;
		case "Decimal128":
		case "Long":
			return value.toString();
		case "MinKey":
		case "MaxKey":
			return value._bsontype;
	}
};

/** A value the driver read, as JSON shows it: every wrapper as its text, a Date as ISO 8601. */
export const toCell = (value: unknown): Cell => {
	if (value === null || value === undefined) return null;

	if (typeof value === "string" || typeof value === "number" || typeof value === "boolean")
		return value;

	if (value instanceof Date) return value.toISOString();

	if (value instanceof RegExp) return String(value);

	if (Array.isArray(value)) return value.map(toCell);

	// A bigint, which the driver reads only when asked to.
	if (typeof value !== "object") return String(value);

	// SAFETY: the driver gives `_bsontype` only to its own classes, the members of Wrapper.
	if ("_bsontype" in value) return wrapperText(value as Wrapper);

	return Object.fromEntries(Object.entries(value).map(([key, field]) => [key, toCell(field)]));
};

/** A document as the grid shows it. */
export const toRow = (doc: Document): Record<string, Cell> =>
	Object.fromEntries(Object.entries(doc).map(([field, value]) => [field, toCell(value)]));
