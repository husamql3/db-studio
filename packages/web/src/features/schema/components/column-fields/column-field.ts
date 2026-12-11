import {
	type DataModel,
	FORM_COLUMN_TYPES,
	fieldDataSchema,
	isSerialType,
	MONGO_BSON_TYPES,
} from "@db-studio/shared/types";
import { z } from "zod";

export const columnNameSchema = z.string().trim().min(1, "Column name is required");

/** The add-column body, as the column form fills it in. */
export const columnFieldSchema = fieldDataSchema.required().extend({
	columnName: columnNameSchema,
	columnType: z.string().min(1, "Column type is required"),
	defaultValue: z.string().trim(),
});

export type ColumnFieldValues = z.infer<typeof columnFieldSchema>;

export const DEFAULT_COLUMN_FIELD: ColumnFieldValues = {
	columnName: "",
	columnType: "",
	defaultValue: "",
	isPrimaryKey: false,
	isNullable: true,
	isUnique: false,
	isIdentity: false,
	isArray: false,
};

export const COLUMN_OPTIONS = [
	{
		name: "isNullable",
		label: "Is Nullable",
		description: "Specify if the column can assume a NULL value if no value is provided",
	},
	{
		name: "isUnique",
		label: "Is Unique",
		description: "Enforce if values in the column should be unique across rows",
	},
	{
		name: "isIdentity",
		label: "Is Identity",
		description: "Automatically assign a sequential unique number to the column",
	},
	{
		name: "isArray",
		label: "Define as Array",
		description: "Define your column as a variable-length multidimensional array",
	},
] as const;

export type ColumnOptionName = (typeof COLUMN_OPTIONS)[number]["name"];

const ARRAYABLE_TYPES = new Set<string>(
	Object.entries(FORM_COLUMN_TYPES).flatMap(([type, entry]) =>
		"arrayable" in entry ? [type] : [],
	),
);

/**
 * Whether `option` applies to a column like `column`. The form hides an option that does not
 * and unchecks it, so it is never sent.
 */
export const optionApplies = (
	option: ColumnOptionName,
	{ columnType, isPrimaryKey }: Pick<ColumnFieldValues, "columnType" | "isPrimaryKey">,
	dataModel: DataModel | undefined,
): boolean => {
	switch (option) {
		case "isNullable":
			return !isPrimaryKey;
		case "isUnique":
			return true;
		case "isIdentity":
			return dataModel !== "document" && !isSerialType(columnType);
		case "isArray":
			return dataModel === "document"
				? Boolean(columnType) && columnType !== "array"
				: ARRAYABLE_TYPES.has(columnType);
	}
};

const byCategory = (types: Record<string, { category: string; description: string }>) => {
	const groups = new Map<string, { value: string; description: string }[]>();

	for (const [value, { category, description }] of Object.entries(types))
		groups.set(category, [...(groups.get(category) ?? []), { value, description }]);

	return [...groups];
};

/** The picker's type groups: BSON types on document engines, the form's SQL types elsewhere. */
export const COLUMN_TYPE_GROUPS = {
	relational: byCategory(FORM_COLUMN_TYPES),
	document: byCategory(MONGO_BSON_TYPES),
};
