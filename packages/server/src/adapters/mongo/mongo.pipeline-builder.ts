import type { FilterType } from "@db-studio/shared/types";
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

			case "is null":
				andConditions.push({ [field]: null });
				break;
			case "is not null":
				andConditions.push({ [field]: { $ne: null } });
				break;
			// The raw text, not its readings: "007" stays a string and "true" no boolean.
			case "contains":
				andConditions.push({ [field]: { $regex: pattern, $options: "i" } });
				break;
			case "not contains":
				andConditions.push({ [field]: { $not: { $regex: pattern, $options: "i" } } });
				break;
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
