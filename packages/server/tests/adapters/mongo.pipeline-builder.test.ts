import { ObjectId } from "mongodb";
import { beforeAll, describe, expect, it } from "vitest";
import {
	buildMatchStage,
	buildSortStage,
	decodeMongoCursor,
	encodeMongoCursor,
} from "@/adapters/mongo/mongo.pipeline-builder.js";
import { loadDriver } from "@/drivers.js";

describe("Mongo pipeline builder", () => {
	// ObjectId coercion uses the driver a connection loads.
	beforeAll(() => loadDriver("mongodb"));

	it("builds $match conditions for comparison, regex, null, and ObjectId values", () => {
		const result = buildMatchStage([
			{ columnName: "age", operator: ">=", value: "18" },
			{ columnName: "age", operator: "<", value: "65" },
			{ columnName: "score", operator: "<=", value: "99" },
			{ columnName: "active", operator: "!=", value: "false" },
			{ columnName: "name", operator: "ilike", value: "A.B" },
			{ columnName: "nick", operator: "like", value: "A*" },
			{ columnName: "bot", operator: "not like", value: "B+" },
			{ columnName: "hidden", operator: "not ilike", value: "C?" },
			{ columnName: "deletedAt", operator: "is", value: "null" },
			{ columnName: "archivedAt", operator: "is not", value: "null" },
			{ columnName: "_id", operator: "=", value: "507f1f77bcf86cd799439011" },
			{ columnName: "", operator: "=", value: "ignored" },
			{ columnName: "fallback", operator: "unknown", value: "true" },
		]);

		expect(result).toEqual({
			$and: [
				{ age: { $gte: 18 } },
				{ age: { $lt: 65 } },
				{ score: { $lte: 99 } },
				{ active: { $ne: false } },
				{ name: { $regex: "A\\.B", $options: "i" } },
				{ nick: { $regex: "A\\*", $options: "" } },
				{ bot: { $not: { $regex: "B\\+", $options: "" } } },
				{ hidden: { $not: { $regex: "C\\?", $options: "i" } } },
				{ deletedAt: null },
				{ archivedAt: { $ne: null } },
				{ _id: new ObjectId("507f1f77bcf86cd799439011") },
				{ fallback: true },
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

	it("builds sort stages and defaults to _id ascending", () => {
		expect(buildSortStage([])).toEqual({ _id: 1 });
		expect(buildSortStage([{ columnName: "createdAt", direction: "desc" }])).toEqual({
			createdAt: -1,
		});
		expect(
			buildSortStage([
				{ columnName: "score", direction: "desc" },
				{ columnName: "name", direction: "asc" },
			]),
		).toEqual({ score: -1, name: 1 });
	});

	it("encodes and decodes skip offsets", () => {
		const cursor = encodeMongoCursor(150);
		expect(decodeMongoCursor(cursor)).toBe(150);
		expect(decodeMongoCursor("not-json")).toBe(0);
		expect(decodeMongoCursor()).toBe(0);
	});
});
