import {
	DATABASE_ENGINES,
	type DatabaseEngine,
	type DatabaseTypeSchema,
	type TableInfoSchemaType,
} from "@db-studio/shared/types";
import { quoteIdentifier } from "@/utils/quote-identifier";

const mongoFind = (collection: string) => `{
  "collection": ${JSON.stringify(collection)},
  "operation": "find",
  "filter": {},
  "sort": { "_id": 1 },
  "limit": 50
}`;

export const PLACEHOLDER_QUERIES: Record<DatabaseEngine["editorLanguage"], string> = {
	pgsql: `-- Your query here...
`,
	json: mongoFind("your_collection"),
	plaintext: "PING",
};

/** A query that runs as is: the first rows of `table`, or the placeholder without one. */
export const starterQuery = (
	dbType: DatabaseTypeSchema,
	table: TableInfoSchemaType | undefined,
): string => {
	const { editorLanguage, sqlInsert, rowLimit } = DATABASE_ENGINES[dbType];

	if (!table) return PLACEHOLDER_QUERIES[editorLanguage];

	if (editorLanguage === "json") return mongoFind(table.tableName);

	if (!sqlInsert || !rowLimit) return PLACEHOLDER_QUERIES[editorLanguage];

	const tableName = quoteIdentifier(table.tableName, sqlInsert);

	const name = table.schemaName
		? `${quoteIdentifier(table.schemaName, sqlInsert)}.${tableName}`
		: tableName;

	if (rowLimit === "top") return `SELECT TOP 50 * FROM ${name};\n`;

	if (rowLimit === "fetch-first") return `SELECT * FROM ${name} FETCH FIRST 50 ROWS ONLY;\n`;

	return `SELECT * FROM ${name} LIMIT 50;\n`;
};
