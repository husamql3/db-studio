import type { FilterType, SortType } from "@db-studio/shared/types";
import type { ObjectId } from "mongodb";
import { z } from "zod";
import { decodeCursor, encodeCursor } from "@/adapters/cursor.js";
import { coerceObjectId } from "./object-id.js";

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parseFilterValue = (raw: string): string | number | boolean | ObjectId | null => {
	const trimmed = raw.trim();

	if (trimmed === "null") return null;

	if (trimmed === "true") return true;

	if (trimmed === "false") return false;
	const asNumber = Number(trimmed);

	if (!Number.isNaN(asNumber) && trimmed !== "") return asNumber;

	return coerceObjectId(trimmed);
};

export function buildMatchStage(filters: FilterType[]): Record<string, unknown> {
	if (!filters || filters.length === 0) return {};
	const andConditions: Record<string, unknown>[] = [];

	for (const filter of filters) {
		const field = filter.columnName;
		const value = parseFilterValue(filter.value);
		const op = filter.operator.toLowerCase();

		if (!field) continue;

		switch (op) {
			case "=":
				andConditions.push({ [field]: value });
				break;
			case "!=":
				andConditions.push({ [field]: { $ne: value } });
				break;
			case ">":
				andConditions.push({ [field]: { $gt: value } });
				break;
			case ">=":
				andConditions.push({ [field]: { $gte: value } });
				break;
			case "<":
				andConditions.push({ [field]: { $lt: value } });
				break;
			case "<=":
				andConditions.push({ [field]: { $lte: value } });
				break;
			case "is":
				andConditions.push({ [field]: value });
				break;
			case "is not":
				andConditions.push({ [field]: { $ne: value } });
				break;
			case "is null":
				andConditions.push({ [field]: null });
				break;
			case "is not null":
				andConditions.push({ [field]: { $ne: null } });
				break;
			// The raw text, not `value`: "007" stays a string and "true" no boolean.
			case "contains":
				andConditions.push({ [field]: { $regex: escapeRegex(filter.value), $options: "i" } });
				break;
			case "not contains":
				andConditions.push({
					[field]: { $not: { $regex: escapeRegex(filter.value), $options: "i" } },
				});
				break;
			case "like":
				andConditions.push({ [field]: { $regex: escapeRegex(String(value)), $options: "" } });
				break;
			case "not like":
				andConditions.push({
					[field]: { $not: { $regex: escapeRegex(String(value)), $options: "" } },
				});
				break;
			case "ilike":
				andConditions.push({ [field]: { $regex: escapeRegex(String(value)), $options: "i" } });
				break;
			case "not ilike":
				andConditions.push({
					[field]: { $not: { $regex: escapeRegex(String(value)), $options: "i" } },
				});
				break;
			default:
				andConditions.push({ [field]: value });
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
