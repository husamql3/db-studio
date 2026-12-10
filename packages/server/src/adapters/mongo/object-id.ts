import type { Document, ObjectId } from "mongodb";
import { loadedDriver } from "@/drivers.js";

/** A string that is a valid ObjectId becomes one; anything else stays as it is. */
export const coerceObjectId = <T>(value: T): T | ObjectId => {
	const { ObjectId } = loadedDriver("mongodb");

	return typeof value === "string" && ObjectId.isValid(value) ? new ObjectId(value) : value;
};

const ID_OPERATORS = ["$eq", "$ne", "$in", "$nin"];

/**
 * A filter or document whose `_id` strings that name an ObjectId are that ObjectId, also as the
 * operand of $eq, $ne, $in and $nin, so an id copied from the grid finds its document.
 */
export const withObjectIds = (filter: Document): Document => {
	const id: unknown = filter._id;

	if (typeof id === "string") return { ...filter, _id: coerceObjectId(id) };

	// Only a plain object holds operators; an array or an ObjectId is a value to match.
	if (!id || typeof id !== "object" || Object.getPrototypeOf(id) !== Object.prototype)
		return filter;

	return {
		...filter,
		_id: Object.fromEntries(
			Object.entries(id).map(([operator, operand]) => [
				operator,
				!ID_OPERATORS.includes(operator)
					? operand
					: Array.isArray(operand)
						? operand.map(coerceObjectId)
						: coerceObjectId(operand),
			]),
		),
	};
};
