import { z } from "zod";
import { tableQuerySchema } from "./database.types.js";

export const FORMAT_TYPES = ["csv", "xlsx", "json"] as const;

export type FormatType = (typeof FORMAT_TYPES)[number];

export const exportTableSchema = tableQuerySchema.extend({
	format: z.enum(FORMAT_TYPES, {
		message: `Invalid format. Supported formats: ${FORMAT_TYPES.join(", ")}`,
	}),
});

export type CellValue = string | number | boolean | Date | null | undefined;
