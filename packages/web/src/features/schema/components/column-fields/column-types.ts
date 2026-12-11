import { FORM_COLUMN_TYPES, MONGO_BSON_TYPES } from "@db-studio/shared/types";
import type { ColumnOption } from "./column-field-values";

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

export const ARRAYABLE_TYPES = new Set<string>(
	Object.entries(FORM_COLUMN_TYPES).flatMap(([type, entry]) =>
		"arrayable" in entry ? [type] : [],
	),
);

export const COLUMN_OPTIONS: ColumnOption[] = [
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
];
