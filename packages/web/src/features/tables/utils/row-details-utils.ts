import type { ColumnInfoSchemaType } from "@db-studio/shared/types";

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

export const isGeneratedColumn = (
	column: Pick<ColumnInfoSchemaType, "columnDefault">,
): boolean => {
	const columnDefault = column.columnDefault?.toLowerCase() ?? "";

	return GENERATED_DEFAULT_PATTERNS.some((pattern) => columnDefault.includes(pattern));
};

// Separate seam so tests can mock clipboard access without patching globals.
export const copyTextToClipboard = async (value: string): Promise<void> => {
	await navigator.clipboard.writeText(value);
};
