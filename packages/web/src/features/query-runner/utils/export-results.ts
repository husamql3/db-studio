import type { ExecuteQueryResult } from "@db-studio/shared/types";
import { formatCellValue } from "@/utils/format-cell-value";

/** One RFC 4180 field: quoted, with quotes doubled, when it holds a comma, quote or line break. */
const csvField = (text: string) =>
	/[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;

/** The result as RFC 4180 CSV: a header row, then one row per result row in column order. */
export const resultsToCsv = ({
	columns,
	rows,
}: Pick<ExecuteQueryResult, "columns" | "rows">) =>
	[columns, ...rows.map((row) => columns.map((column) => formatCellValue(row[column])))]
		.map((line) => line.map(csvField).join(","))
		.join("\r\n");
