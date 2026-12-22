/**
 * The column form offers PostgreSQL's serial types, and the identity option, for an id the
 * database fills in. Every engine must make such a key auto-increment. Ways this can go wrong:
 * - SQLite writes `serial` or `bigserial` as the type name, so the key is no rowid alias and a
 *   row added without an id gets NULL instead of the next number
 * - an identity column stops auto-incrementing
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer } from "@/app.js";
import { openEngine } from "../engine.js";

describe.each(["sqlite", "duckdb"] as const)("%s auto-increment keys", (engine) => {
	let opened: Awaited<ReturnType<typeof openEngine>>;

	const post = (pathname: string, body: string) =>
		createServer().app.handle(
			new Request(new URL(`/api/${engine}${pathname}`, "http://localhost"), {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body,
			}),
		);

	beforeAll(async () => {
		opened = await openEngine(engine);
	});

	afterAll(() => opened.close());

	it.each([
		["serial", { columnType: "serial" }],
		["bigserial", { columnType: "bigserial" }],
		["identity", { columnType: "int4", isIdentity: true }],
	])("numbers the rows of a %s key", async (label, key) => {
		const tableName = `numbered_${label}`;

		const created = await post(
			"/tables?db=main",
			JSON.stringify({
				tableName,
				fields: [
					{ columnName: "id", isPrimaryKey: true, ...key },
					{ columnName: "name", columnType: "text" },
				],
			}),
		);

		expect(created.status).toBe(200);

		for (const name of ["Ada", "Linus"]) {
			const added = await post(
				"/records?db=main",
				JSON.stringify({ tableName, data: { name } }),
			);

			expect(added.status).toBe(200);
		}

		const ids = (await opened.rows(`SELECT id FROM ${tableName} ORDER BY name`)).map((row) =>
			Number(row.id),
		);

		expect(ids).toEqual([1, 2]);
	});
});
