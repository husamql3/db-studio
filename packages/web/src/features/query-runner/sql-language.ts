import type { DatabaseTypeSchema } from "@db-studio/shared/types";
import * as monaco from "monaco-editor";
import type { SchemaGraphTable } from "@/shared/api";
import { schemaCompletions } from "./schema-completions";

const KEYWORDS = [
	"SELECT",
	"FROM",
	"WHERE",
	"INSERT",
	"UPDATE",
	"DELETE",
	"CREATE",
	"DROP",
	"ALTER",
	"TABLE",
	"INDEX",
	"VIEW",
	"DATABASE",
	"SCHEMA",
	"FUNCTION",
	"PROCEDURE",
	"TRIGGER",
	"AND",
	"OR",
	"NOT",
	"IN",
	"BETWEEN",
	"LIKE",
	"IS",
	"NULL",
	"JOIN",
	"LEFT",
	"RIGHT",
	"INNER",
	"OUTER",
	"CROSS",
	"ON",
	"USING",
	"GROUP",
	"BY",
	"HAVING",
	"ORDER",
	"ASC",
	"DESC",
	"LIMIT",
	"OFFSET",
	"UNION",
	"INTERSECT",
	"EXCEPT",
	"AS",
	"DISTINCT",
	"ALL",
	"EXISTS",
	"CASE",
	"WHEN",
	"THEN",
	"ELSE",
	"END",
	"WITH",
	"RECURSIVE",
	"PRIMARY",
	"KEY",
	"FOREIGN",
	"REFERENCES",
	"UNIQUE",
	"CHECK",
	"DEFAULT",
	"CASCADE",
	"RESTRICT",
	"NO",
	"ACTION",
	"SET",
	"CONSTRAINT",
	"BEGIN",
	"COMMIT",
	"ROLLBACK",
	"SAVEPOINT",
	"TRANSACTION",
	"GRANT",
	"REVOKE",
	"PRIVILEGES",
	"TO",
	"RETURNING",
];

const OPERATORS = [
	"=",
	">",
	"<",
	"!",
	"~",
	"?",
	":",
	"==",
	"<=",
	">=",
	"!=",
	"&&",
	"||",
	"++",
	"--",
	"+",
	"-",
	"*",
	"/",
	"&",
	"|",
	"^",
	"%",
	">>",
	"<<",
	"+=",
	"-=",
	"*=",
	"/=",
	"&=",
	"|=",
	"^=",
	"%=",
];

const BUILTIN_FUNCTIONS = [
	"COUNT",
	"SUM",
	"AVG",
	"MIN",
	"MAX",
	"COALESCE",
	"NULLIF",
	"CAST",
	"CONCAT",
	"SUBSTRING",
	"LOWER",
	"UPPER",
	"TRIM",
	"LENGTH",
	"NOW",
	"CURRENT_DATE",
	"CURRENT_TIME",
	"CURRENT_TIMESTAMP",
	"EXTRACT",
	"DATE_TRUNC",
	"AGE",
	"ARRAY_AGG",
	"JSON_BUILD_OBJECT",
	"JSON_AGG",
	"ROW_NUMBER",
	"RANK",
	"DENSE_RANK",
	"LAG",
	"LEAD",
	"FIRST_VALUE",
	"LAST_VALUE",
	"STRING_AGG",
	"GENERATE_SERIES",
];

const BUILTIN_TYPES = [
	"INTEGER",
	"INT",
	"SMALLINT",
	"BIGINT",
	"DECIMAL",
	"NUMERIC",
	"REAL",
	"DOUBLE",
	"PRECISION",
	"SERIAL",
	"BIGSERIAL",
	"VARCHAR",
	"CHAR",
	"TEXT",
	"BOOLEAN",
	"BOOL",
	"DATE",
	"TIME",
	"TIMESTAMP",
	"TIMESTAMPTZ",
	"INTERVAL",
	"UUID",
	"JSON",
	"JSONB",
	"ARRAY",
	"BYTEA",
	"INET",
	"CIDR",
];

const SUGGESTIONS = [
	"SELECT",
	"FROM",
	"WHERE",
	"INSERT INTO",
	"UPDATE",
	"DELETE FROM",
	"CREATE TABLE",
	"DROP TABLE",
	"ALTER TABLE",
	"JOIN",
	"LEFT JOIN",
	"RIGHT JOIN",
	"INNER JOIN",
	"GROUP BY",
	"ORDER BY",
	"HAVING",
	"LIMIT",
];

const formatSql = (text: string) =>
	text
		.replace(/\s+/g, " ")
		.replace(/\s*,\s*/g, ",\n\t")
		.replace(
			/\b(SELECT|FROM|WHERE|JOIN|LEFT JOIN|RIGHT JOIN|INNER JOIN|GROUP BY|ORDER BY|HAVING|LIMIT|OFFSET)\b/gi,
			"\n$1",
		)
		.replace(/\b(AND|OR)\b/gi, "\n\t$1")
		.trim()
		.split("\n")
		.map((line) => {
			const trimmed = line.trim();

			if (trimmed.startsWith("AND") || trimmed.startsWith("OR") || /^[^A-Z]/.test(trimmed)) {
				return `\t${trimmed}`;
			}

			return trimmed;
		})
		.join("\n");

const TOKENS: monaco.languages.IMonarchLanguage = {
	defaultToken: "",
	tokenPostfix: ".sql",
	ignoreCase: true,

	keywords: KEYWORDS,
	operators: OPERATORS,
	builtinFunctions: BUILTIN_FUNCTIONS,
	builtinTypes: BUILTIN_TYPES,

	tokenizer: {
		root: [
			{ include: "@comments" },
			{ include: "@whitespace" },
			{ include: "@numbers" },
			{ include: "@strings" },
			{ include: "@complexIdentifiers" },
			[/[;,.]/, "delimiter"],
			[/[()]/, "@brackets"],
			[
				/[\w@#$]+/,
				{
					cases: {
						"@keywords": "keyword",
						"@operators": "operator",
						"@builtinFunctions": "predefined",
						"@builtinTypes": "type",
						"@default": "identifier",
					},
				},
			],
			[/[<>=!%&+\-*/|~^]/, "operator"],
		],
		whitespace: [[/\s+/, "white"]],
		comments: [
			[/--+.*/, "comment"],
			[/\/\*/, { token: "comment.quote", next: "@comment" }],
		],
		comment: [
			[/[^*/]+/, "comment"],
			[/\*\//, { token: "comment.quote", next: "@pop" }],
			[/./, "comment"],
		],
		numbers: [
			[/0[xX][0-9a-fA-F]*/, "number"],
			[/[$][+-]*\d*(\.\d*)?/, "number"],
			[/((\d+(\.\d*)?)|(\.\d+))([eE][-+]?\d+)?/, "number"],
		],
		strings: [
			[/'/, { token: "string", next: "@string" }],
			[/"/, { token: "string.double", next: "@stringDouble" }],
		],
		string: [
			[/[^']+/, "string"],
			[/''/, "string"],
			[/'/, { token: "string", next: "@pop" }],
		],
		stringDouble: [
			[/[^"]+/, "string.double"],
			[/""/, "string.double"],
			[/"/, { token: "string.double", next: "@pop" }],
		],
		complexIdentifiers: [[/"/, { token: "identifier.quote", next: "@quotedIdentifier" }]],
		quotedIdentifier: [
			[/[^"]+/, "identifier"],
			[/""/, "identifier"],
			[/"/, { token: "identifier.quote", next: "@pop" }],
		],
	},
};

type Snippet = { label: string; insertText: string; documentation: string };

type SqlCompletions = { functions: string[]; types: string[]; snippets: Snippet[] };

const SELECT_SNIPPET: Snippet = {
	label: "select-template",
	insertText: ["SELECT ${1:columns}", "FROM ${2:table}", "WHERE ${3:condition};"].join("\n"),
	documentation: "SELECT statement template",
};

/** What most SQL engines share; an engine without an entry in SQL_COMPLETIONS gets these. */
const PORTABLE_SQL: SqlCompletions = {
	functions: [
		"COUNT(*)",
		"SUM()",
		"AVG()",
		"MIN()",
		"MAX()",
		"COALESCE()",
		"CONCAT()",
		"CURRENT_DATE",
		"CURRENT_TIMESTAMP",
	],
	types: ["INTEGER", "VARCHAR", "TEXT", "BOOLEAN", "TIMESTAMP", "DATE"],
	snippets: [
		SELECT_SNIPPET,
		{
			label: "create-table-template",
			insertText: [
				"CREATE TABLE ${1:table_name} (",
				"    ${2:id} INTEGER PRIMARY KEY,",
				"    ${3:column_name} ${4:VARCHAR(255)} ${5:NOT NULL}",
				");",
			].join("\n"),
			documentation: "CREATE TABLE template",
		},
		{
			label: "insert-template",
			insertText: ["INSERT INTO ${1:table} (${2:columns})", "VALUES (${3:values});"].join(
				"\n",
			),
			documentation: "INSERT statement template",
		},
	],
};

const SQL_COMPLETIONS: Partial<Record<DatabaseTypeSchema, SqlCompletions>> = {
	pg: {
		functions: [
			...PORTABLE_SQL.functions,
			"NOW()",
			"STRING_AGG()",
			"ARRAY_AGG()",
			"JSON_AGG()",
		],
		types: [...PORTABLE_SQL.types, "JSON", "JSONB", "UUID", "SERIAL", "BIGSERIAL"],
		snippets: [
			SELECT_SNIPPET,
			{
				label: "create-table-template",
				insertText: [
					"CREATE TABLE ${1:table_name} (",
					"    ${2:id} SERIAL PRIMARY KEY,",
					"    ${3:column_name} ${4:VARCHAR(255)} ${5:NOT NULL},",
					"    created_at TIMESTAMP DEFAULT NOW()",
					");",
				].join("\n"),
				documentation: "CREATE TABLE template",
			},
			{
				label: "insert-template",
				insertText: [
					"INSERT INTO ${1:table} (${2:columns})",
					"VALUES (${3:values})",
					"RETURNING *;",
				].join("\n"),
				documentation: "INSERT statement template",
			},
		],
	},
};

/**
 * Registers the `pgsql` editor language, which every SQL engine's runner uses: highlighting,
 * formatting, and completion of `dbType`'s SQL and of the tables and columns `schemaTables` returns
 * when asked.
 */
export const registerSqlLanguage = (
	schemaTables: () => SchemaGraphTable[],
	dbType: DatabaseTypeSchema | null,
) => {
	const { functions, types, snippets } = (dbType && SQL_COMPLETIONS[dbType]) || PORTABLE_SQL;

	monaco.languages.register({ id: "pgsql" });

	return [
		monaco.languages.setMonarchTokensProvider("pgsql", TOKENS),
		monaco.languages.registerDocumentFormattingEditProvider("pgsql", {
			provideDocumentFormattingEdits: (model) => [
				{ range: model.getFullModelRange(), text: formatSql(model.getValue()) },
			],
		}),
		monaco.languages.registerCompletionItemProvider("pgsql", {
			triggerCharacters: ["."],
			provideCompletionItems: (model, position) => {
				const word = model.getWordUntilPosition(position);

				const range = {
					startLineNumber: position.lineNumber,
					endLineNumber: position.lineNumber,
					startColumn: word.startColumn,
					endColumn: word.endColumn,
				};

				const schema = schemaCompletions(
					schemaTables(),
					model.getValueInRange({ ...range, startColumn: 1 }),
				);

				const schemaSuggestions = schema.items.map((item) => ({
					label: { label: item.label, description: item.detail },
					kind:
						item.kind === "table"
							? monaco.languages.CompletionItemKind.Class
							: monaco.languages.CompletionItemKind.Field,
					insertText: item.label,
					// Ahead of keywords that match as well.
					sortText: `${item.kind === "table" ? 0 : 1}${item.label}`,
					range,
				}));

				if (schema.afterDot) return { suggestions: schemaSuggestions };

				return {
					suggestions: [
						...schemaSuggestions,
						...SUGGESTIONS.map((kw) => ({
							label: kw,
							kind: monaco.languages.CompletionItemKind.Keyword,
							insertText: kw,
							range,
						})),
						...functions.map((fn) => ({
							label: fn,
							kind: monaco.languages.CompletionItemKind.Function,
							insertText: fn.includes("(*)") ? fn : fn.replace("()", "($0)"),
							insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
							range,
						})),
						...types.map((type) => ({
							label: type,
							kind: monaco.languages.CompletionItemKind.TypeParameter,
							insertText: type,
							range,
						})),
						...snippets.map((snippet) => ({
							...snippet,
							kind: monaco.languages.CompletionItemKind.Snippet,
							insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
							range,
						})),
					],
				};
			},
		}),
	];
};
