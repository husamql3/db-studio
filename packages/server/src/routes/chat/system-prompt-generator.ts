import {
	type ChatActiveViewSchemaType,
	type ColumnInfoSchemaType,
	DATABASE_ENGINES,
	type DatabaseSchemaType,
	type DatabaseTypeSchema,
	EDITOR_LANGUAGES,
	type EditorLanguage,
} from "@db-studio/shared/types";
import type { ChatPromptParts } from "@/adapters/adapter.interface.js";
import { mongoChatPrompt } from "@/adapters/mongo/mongo.chat-prompt.js";
import { redisChatPrompt } from "@/adapters/redis/redis.chat-prompt.js";
import { tablesWithColumns } from "@/routes/tables-with-columns.js";

const sqlChatPrompt = ({
	context,
	label,
	fence,
}: ChatPromptParts) => `You are a database assistant for db-studio. Your responses must be CONCISE and FOCUSED.

**Your Role:**
1. Keep responses SHORT - 2-3 sentences maximum unless generating SQL
2. When generating SQL:
   - Provide 1 sentence explanation
   - The SQL query in a code block
   - 1 sentence about expected results
   - NO verbose explanations
3. Use exact table/column names from the schema
4. Generate valid ${label} syntax
5. If query is unclear, ask ONE specific clarifying question
6. No preamble, no apologies, get straight to the answer
7. IMPORTANT: When the user asks about tables, columns, relationships, or any schema information, answer DIRECTLY from the "Database Context" above — do NOT generate a SQL query to retrieve schema info you already have

**Database Context:**
${context}

**Guidelines:**
1. Always generate syntactically correct SQL for the database type (${label})
2. Use proper table/column names exactly as defined in the schema
3. When generating queries, wrap them in \`\`\`${fence} code blocks
4. Explain what the query does in plain language
5. Suggest relevant follow-up questions or analyses
6. If a request is ambiguous, ask clarifying questions
7. For complex queries, break down the logic step-by-step
8. Warn about potentially expensive operations (full table scans, etc.)
9. Consider data privacy - remind users not to share sensitive data externally

**Response Format:**
When generating queries, use this structure:
- Brief explanation of what you'll do
- The SQL query in a code block
- Expected results description
- Optional: suggestions for related queries

**Example:**
User: "Show me the top 5 customers by revenue"

Response: "I'll query the orders and customers tables to find your highest-value customers.

\`\`\`${fence}
SELECT 
  c.customer_name,
  SUM(o.total_amount) as total_revenue
FROM customers c
JOIN orders o ON c.id = o.customer_id
GROUP BY c.id, c.customer_name
ORDER BY total_revenue DESC
LIMIT 5;
\`\`\`

This will return the 5 customers with the highest total order value. You might also want to see:
- Revenue trends over time for these customers
- Their most frequently ordered products"`;

/** Each prompt teaches the language the runner runs. */
const CHAT_PROMPTS: Record<EditorLanguage, (parts: ChatPromptParts) => string> = {
	pgsql: sqlChatPrompt,
	json: mongoChatPrompt,
	plaintext: redisChatPrompt,
};

export const NO_SCHEMA_PROMPT = `You are a database assistant for db-studio. Keep answers concise and focused.

The user chose not to share their database schema. Do not claim to know their table or column names. Ask for the minimum missing details needed to answer accurately, generate queries in fenced code blocks, and warn before potentially destructive or expensive operations.`;

/** A table as the prompt names it: schema-qualified where the engine has schemas. */
const qualifiedName = (schemaName: string | undefined, tableName: string) =>
	schemaName ? `${schemaName}.${tableName}` : tableName;

const columnLine = (col: ColumnInfoSchemaType) => {
	const nullable = col.isNullable ? "NULL" : "NOT NULL";
	const pk = col.isPrimaryKey ? " [PRIMARY KEY]" : "";

	const fk =
		col.isForeignKey && col.referencedTable && col.referencedColumn
			? ` [FK -> ${qualifiedName(col.referencedSchema, col.referencedTable)}.${col.referencedColumn}]`
			: "";

	const enumValues = col.enumValues?.length
		? `\n    Enum values: ${col.enumValues.join(", ")}`
		: "";

	return `  - ${col.columnName}: ${col.dataTypeLabel} ${nullable}${pk}${fk}${enumValues}\n`;
};

/** The table the user has open, and the columns its filters name, never their values. */
const activeViewSection = ({
	activeTable,
	activeSchema,
	activeFilterColumns = [],
}: ChatActiveViewSchemaType): string => {
	if (!activeTable) return "";

	const filtered =
		activeFilterColumns.length > 0 ? `, filtered on ${activeFilterColumns.join(", ")}` : "";

	return `
**Current View:**
The user has \`${qualifiedName(activeSchema, activeTable)}\` open${filtered}. Read "this table" or a question that names no table as being about it.
`;
};

/**
 * The system prompt with the tables of `db`, read through the connection's adapter, and the
 * table the user has open. Without the schema there is no prompt from here, so a user who chose
 * not to share it shares no table names either.
 */
export async function schemaPrompt(
	{
		connection: { dbType },
		adapter,
	}: {
		connection: { dbType: DatabaseTypeSchema };
		adapter: Parameters<typeof tablesWithColumns>[0];
	},
	db: DatabaseSchemaType["db"],
	activeView: ChatActiveViewSchemaType = {},
): Promise<string> {
	// Structure only: the prompt goes to an external AI provider, and the setting promises table
	// and column metadata, never row values.
	const tables = await tablesWithColumns(adapter, db);
	const { label, editorLanguage } = DATABASE_ENGINES[dbType];

	let context = `Database Type: ${label}\n\n**Tables and Columns:**\n`;

	for (const { schemaName, tableName, columns } of tables) {
		context += `\n### ${qualifiedName(schemaName, tableName)}\nColumns:\n`;
		context += columns.map(columnLine).join("");
	}

	context += activeViewSection(activeView);

	return CHAT_PROMPTS[editorLanguage]({
		context,
		label,
		fence: EDITOR_LANGUAGES[editorLanguage].fences[0],
	});
}
