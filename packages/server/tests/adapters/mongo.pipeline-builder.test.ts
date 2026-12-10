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
});
