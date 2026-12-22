import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { parseCellText } from "@/utils/cell-codec";
import { parseTsv } from "@/utils/tsv";

/**
 * Records from CSV (comma or semicolon separated), tab-separated spreadsheet text, or JSON.
 * JSON values are kept as written; other text is read as the value its column in `tableCols`
 * takes.
 */
export const parseBulkData = (
	input: string,
	tableCols: ColumnInfoSchemaType[],
): Record<string, unknown>[] => {
	const trimmedInput = input.trim();

	if (trimmedInput.startsWith("[") || trimmedInput.startsWith("{")) {
		try {
			const parsed = JSON.parse(trimmedInput);

			if (Array.isArray(parsed)) {
				return parsed;
			}

			if (typeof parsed === "object" && parsed !== null) {
				return [parsed];
			}

			throw new Error("Invalid JSON format");
		} catch (error) {
			if (error instanceof SyntaxError) {
				throw new Error(`Invalid JSON format: ${error.message.replace("JSON.", "")}`);
			}

			throw error;
		}
	}

	// Only line breaks: the last row's trailing tab or comma is its empty last field.
	return parseCSV(input.replace(/^[\r\n]+|[\r\n]+$/g, ""), tableCols);
};

const parseCSV = (
	input: string,
	tableCols: ColumnInfoSchemaType[],
): Record<string, unknown>[] => {
	const delimiter = detectDelimiter(input.split("\n", 1)[0]);

	const [headerRow, ...rows] =
		delimiter === "\t" ? parseTsv(input) : parseCSVRows(input, delimiter);

	if (!headerRow) {
		throw new Error("No data to parse");
	}

	const headers = headerRow.map((h) => h.trim());
	const byName = new Map(tableCols.map((col) => [col.columnName, col]));

	// A short or long row means a stray delimiter or quote; guessing which column moved
	// would insert values under the wrong names.
	const records = rows.map((values, i) => {
		if (values.length !== headers.length) {
			throw new Error(
				`Row ${i + 2} has ${values.length} ${values.length === 1 ? "value" : "values"} but ${headers.length} columns are expected`,
			);
		}

		return Object.fromEntries(
			headers.map((header, index) => {
				const text = values[index].trim();
				const col = byName.get(header);

				// CSV has no NULL: an exported NULL is an empty field. A NOT NULL column is the
				// database's to refuse, or to fill (MySQL's AUTO_INCREMENT).
				if (text === "" || text === "null") return [header, null];

				if (!col) return [header, unlistedValue(text)];
				const result = parseCellText(text, col);

				if ("error" in result) {
					throw new Error(`Row ${i + 2}, column "${header}": ${result.error}`);
				}

				return [header, result.value];
			}),
		);
	});

	if (records.length === 0) {
		throw new Error("No records found in CSV");
	}

	return records;
};

const DELIMITER_REGEXES: Record<string, RegExp> = {
	",": /,/g,
	"\t": /\t/g,
	";": /;/g,
};

const detectDelimiter = (headerLine: string): string => {
	const delimiters = [",", "\t", ";"];
	let maxCount = 0;
	let detectedDelimiter = ",";

	for (const delimiter of delimiters) {
		const count = (headerLine.match(DELIMITER_REGEXES[delimiter]) || []).length;

		if (count > maxCount) {
			maxCount = count;
			detectedDelimiter = delimiter;
		}
	}

	return detectedDelimiter;
};

/**
 * Split CSV into rows of fields. A quoted field may hold the delimiter and newlines;
 * blank lines are skipped.
 */
const parseCSVRows = (input: string, delimiter: string): string[][] => {
	const rows: string[][] = [];
	let row: string[] = [];
	let field = "";
	let insideQuotes = false;
	// A line with a quote is a record even when its only field is empty.
	let rowQuoted = false;

	const endRow = () => {
		row.push(field);

		if (rowQuoted || row.length > 1 || row[0].trim() !== "") {
			rows.push(row);
		}

		row = [];
		field = "";
		rowQuoted = false;
	};

	for (let i = 0; i < input.length; i++) {
		const char = input[i];

		if (char === '"') {
			if (insideQuotes && input[i + 1] === '"') {
				field += '"';
				i++;
			} else {
				insideQuotes = !insideQuotes;
				rowQuoted = true;
			}
		} else if (insideQuotes) {
			field += char;
		} else if (char === delimiter) {
			row.push(field);
			field = "";
		} else if (char === "\n") {
			endRow();
		} else if (char !== "\r") {
			field += char;
		}
	}

	if (insideQuotes) {
		throw new Error("CSV has a quoted field without a closing quote");
	}

	endRow();

	return rows;
};

const UNLISTED_JSON = {
	dataType: "json",
	dataTypeLabel: "json",
	enumValues: null,
	isNullable: true,
} as const;

const UNLISTED_NUMBER = {
	...UNLISTED_JSON,
	dataType: "number",
	dataTypeLabel: "double",
} as const;

/**
 * A field the table does not list yet (a new MongoDB field) holds the JSON its text spells,
 * else the text: `02134` stays text, and a number that would lose digits stays text too.
 */
const unlistedValue = (text: string) => {
	const json = parseCellText(text, UNLISTED_JSON);

	if (!("value" in json)) return text;

	if (typeof json.value !== "number") return json.value;

	const number = parseCellText(text, UNLISTED_NUMBER);

	return "value" in number ? number.value : text;
};
