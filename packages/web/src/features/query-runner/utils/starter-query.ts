import {
	DATABASE_ENGINES,
	type DatabaseTypeSchema,
	EDITOR_LANGUAGES,
	type TableInfoSchemaType,
} from "@db-studio/shared/types";
import { quoteIdentifier } from "@/utils/quote-identifier";

/** The first rows of `table`, as a query that runs as is; the engine's placeholder without one. */
export const starterQuery = (
	dbType: DatabaseTypeSchema,
	table: TableInfoSchemaType | undefined,
): string => {
	const { editorLanguage, sqlInsert, rowLimit } = DATABASE_ENGINES[dbType];
	const { placeholder } = EDITOR_LANGUAGES[editorLanguage];

	if (!table) return placeholder;

	if (editorLanguage === "json") {
		return placeholder.replace('"your_collection"', JSON.stringify(table.tableName));
	}

	if (!sqlInsert || !rowLimit) return placeholder;

	const tableName = quoteIdentifier(table.tableName, sqlInsert);

	const name = table.schemaName
		? `${quoteIdentifier(table.schemaName, sqlInsert)}.${tableName}`
		: tableName;

	if (rowLimit === "top") return `SELECT TOP 50 * FROM ${name};\n`;

	if (rowLimit === "fetch-first") return `SELECT * FROM ${name} FETCH FIRST 50 ROWS ONLY;\n`;

	return `SELECT * FROM ${name} LIMIT 50;\n`;
};
