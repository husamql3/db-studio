import { ObjectId } from "mongodb";
import { beforeAll, describe, expect, it } from "vitest";
import { buildMatchStage } from "@/adapters/mongo/mongo.pipeline-builder.js";
import { loadDriver } from "@/drivers.js";

describe("Mongo pipeline builder", () => {
	// ObjectId coercion uses the driver a connection loads.
	beforeAll(() => loadDriver("mongodb"));

	it("maps each operator onto the filter text and every value it reads as", () => {
		const id = "507f1f77bcf86cd799439011";

		expect(
			buildMatchStage([
				{ columnName: "age", operator: ">=", value: "18" },
				{ columnName: "active", operator: "!=", value: "false" },
				{ columnName: "deletedAt", operator: "is", value: "null" },
				{ columnName: "_id", operator: "=", value: id },
				{ columnName: "name", operator: "ilike", value: "A.B" },
				{ columnName: "nick", operator: "like", value: "A*" },
				{ columnName: "bot", operator: "not like", value: "B+" },
				{ columnName: "hidden", operator: "not ilike", value: "C?" },
				{ columnName: "", operator: "=", value: "ignored" },
			]),
		).toEqual({
			$and: [
				{ $or: [{ age: { $gte: "18" } }, { age: { $gte: 18 } }] },
				{ active: { $nin: ["false", false] } },
				{ deletedAt: { $in: ["null", null] } },
				{ _id: { $in: [id, new ObjectId(id)] } },
				{ name: { $regex: "A\\.B", $options: "i" } },
				{ nick: { $regex: "A\\*", $options: "" } },
				{ bot: { $not: { $regex: "B\\+", $options: "" } } },
				{ hidden: { $not: { $regex: "C\\?", $options: "i" } } },
			],
		});
		expect(buildMatchStage([])).toEqual({});
	});

	// `is null` arrives with an empty value; `contains` must not read its value as a number,
	// boolean or ObjectId, nor its regex characters as a pattern.
	it("matches null without a value, and contains as a literal case-insensitive regex", () => {
		expect(
			buildMatchStage([
				{ columnName: "notes", operator: "is null", value: "" },
				{ columnName: "notes", operator: "is not null", value: "" },
				{ columnName: "code", operator: "contains", value: "007" },
				{ columnName: "path", operator: "not contains", value: "a.b(c)" },
			]),
		).toEqual({
			$and: [
				{ notes: null },
				{ notes: { $ne: null } },
				{ code: { $regex: "007", $options: "i" } },
				{ path: { $not: { $regex: "a\\.b\\(c\\)", $options: "i" } } },
			],
		});
	});
});
