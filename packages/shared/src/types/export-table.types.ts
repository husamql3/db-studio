import { z } from "zod";
import { tableQuerySchema } from "./database.types.js";

export const FORMAT_TYPES = ["csv", "xlsx", "json"] as const;

export type FormatType = (typeof FORMAT_TYPES)[number];

/** The name an exported table downloads under. */
export const exportFileName = (tableName: string, format: FormatType) =>
	`${tableName}_export.${format}`;

export const exportTableSchema = tableQuerySchema.extend({
	format: z.enum(FORMAT_TYPES, {
		message: "Invalid format. Supported formats: csv, xlsx, json",
	}),
});

export type CellValue = string | number | boolean | Date | null | undefined;
