import type { FilterType, SortType } from "@db-studio/shared/types";
import { z } from "zod";
import { decodeCursor, encodeCursor } from "@/adapters/cursor.js";
import { readings } from "./mongo.bson.js";

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const COMPARISONS = { ">": "$gt", ">=": "$gte", "<": "$lt", "<=": "$lte" } as const;

export function buildMatchStage(filters: FilterType[]): Record<string, unknown> {
	if (!filters || filters.length === 0) return {};
	const andConditions: Record<string, unknown>[] = [];

	for (const filter of filters) {
		const field = filter.columnName;
		const values = readings(filter.value);
		const pattern = escapeRegex(filter.value);

		if (!field) continue;

		switch (filter.operator) {
			case "=":
			case "is":
				andConditions.push({ [field]: { $in: values } });
				break;
			case "!=":
			case "is not":
				andConditions.push({ [field]: { $nin: values } });
				break;
			case ">":
			case ">=":
			case "<":
			case "<=": {
				const comparison = COMPARISONS[filter.operator];
				andConditions.push({
					$or: values.map((value) => ({ [field]: { [comparison]: value } })),
				});
				break;
			}

			case "like":
				andConditions.push({ [field]: { $regex: pattern, $options: "" } });
				break;
			case "not like":
				andConditions.push({
					[field]: { $not: { $regex: pattern, $options: "" } },
				});
				break;
			case "ilike":
				andConditions.push({ [field]: { $regex: pattern, $options: "i" } });
				break;
			case "not ilike":
				andConditions.push({
					[field]: { $not: { $regex: pattern, $options: "i" } },
				});
				break;
		}
	}

	return andConditions.length ? { $and: andConditions } : {};
}

export function buildSortStage(sort: SortType[]): Record<string, 1 | -1> {
	if (sort.length === 0) return { _id: 1 };

	return Object.fromEntries(sort.map((s) => [s.columnName, s.direction === "desc" ? -1 : 1]));
}

const offsetCursorSchema = z.object({ offset: z.number() });

export const encodeMongoCursor = (offset: number): string => encodeCursor({ offset });

export const decodeMongoCursor = (cursor?: string): number =>
	(cursor ? decodeCursor(cursor, offsetCursorSchema)?.offset : undefined) ?? 0;
