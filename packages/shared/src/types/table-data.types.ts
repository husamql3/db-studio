import { z } from "zod";
import { tableQuerySchema } from "./database.types.js";

export const FILTER_OPERATORS = [
	"=",
	"!=",
	">",
	">=",
	"<",
	"<=",
	"is",
	"is not",
	"is null",
	"is not null",
	"contains",
	"not contains",
	"like",
	"not like",
	"ilike",
	"not ilike",
] as const;

export type FilterOperator = (typeof FILTER_OPERATORS)[number];

export const filterSchema = z.object({
	columnName: z.string().min(1),
	operator: z.enum(FILTER_OPERATORS),
	value: z.string(),
});

export type FilterType = z.infer<typeof filterSchema>;

export const sortDirections = ["asc", "desc"] as const;

export type SortDirection = (typeof sortDirections)[number];

export const sortSchema = z.object({
	columnName: z.string().min(1),
	direction: z.enum(sortDirections),
});

export type SortType = z.infer<typeof sortSchema>;

const tableDataMetaSchema = z.object({
	limit: z.number(),
	total: z.number(),
	/** True when total is the database's statistics estimate instead of an exact count. */
	totalEstimated: z.boolean().optional(),
	hasNextPage: z.boolean(),
	hasPreviousPage: z.boolean(),
	nextCursor: z.string().nullable(),
	prevCursor: z.string().nullable(),
});

export const tableDataResultSchema = z.object({
	data: z.array(z.record(z.string(), z.unknown())),
	meta: tableDataMetaSchema,
});

export type TableDataResultSchemaType = z.infer<typeof tableDataResultSchema>;

export const tableDataQuerySchema = tableQuerySchema
	.extend({
		cursor: z.string().optional(),
		limit: z.coerce.number().int().min(1).default(50),
		direction: z.enum(sortDirections).optional().default(sortDirections[0]),
		/** A JSON array of sorts, or one column name sorted in `order`. */
		sort: z
			.string()
			.optional()
			.transform((val) => {
				if (!val) return "";

				try {
					const parsed = JSON.parse(val);

					return Array.isArray(parsed) ? parsed : val;
				} catch {
					return val;
				}
			})
			// Re-validate the parsed JSON: its fields reach SQL as identifiers and keywords.
			.pipe(z.union([z.string(), z.array(sortSchema)])),
		order: z.enum(sortDirections).optional().default(sortDirections[0]),
		filters: z
			.string()
			.optional()
			.transform((val, ctx) => {
				if (!val) return [];

				try {
					return JSON.parse(val);
				} catch {
					ctx.addIssue({ code: "custom", message: "filters must be a JSON array" });

					return z.NEVER;
				}
			})
			.pipe(z.array(filterSchema)),
	})
	// Adapters see the sort as a list; `order` stays the key's direction when nothing is sorted.
	.transform(({ sort, ...query }) => ({
		...query,
		sort:
			typeof sort === "string"
				? sort
					? [{ columnName: sort, direction: query.order }]
					: []
				: sort,
	}));

export type TableDataQuerySchemaType = z.infer<typeof tableDataQuerySchema>;
