/**
 * Dropping a DuckDB table drops the sequences its auto-increment columns draw from. Ways this can
 * go wrong:
 * - a sequence another table still draws from blocks the drop, or is dropped from under it
 * - a sequence that cannot be dropped for any other reason is skipped silently, so the drop
 *   reports success and leaves the sequence behind
 */
import type { DuckDBConnection } from "@duckdb/node-api";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createServer } from "@/app.js";
import { connector } from "@/open-connections.js";
import { openEngine } from "../engine.js";

let duckdb: Awaited<ReturnType<typeof openEngine>>;

const request = (method: string, pathname: string, body?: string) =>
	createServer().app.handle(
		new Request(new URL(`/api/duckdb${pathname}`, "http://localhost"), {
			method,
			headers: { "Content-Type": "application/json" },
			body,
		}),
	);

const sequences = async () =>
	(await duckdb.rows("SELECT sequence_name FROM duckdb_sequences() ORDER BY 1")).map(
		(row) => row.sequence_name,
	);

beforeEach(async () => {
	await duckdb?.close();
	duckdb = await openEngine("duckdb");

	const created = await request(
		"POST",
		"/tables?db=main",
		JSON.stringify({
			tableName: "numbered",
			fields: [{ columnName: "id", columnType: "serial", isPrimaryKey: true }],
		}),
	);

	expect(created.status).toBe(200);
});

afterAll(() => duckdb.close());

describe("DELETE /duckdb/tables/:tableName", () => {
	it("keeps a sequence another table still draws from", async () => {
		await duckdb.exec("CREATE TABLE borrower (id INTEGER DEFAULT nextval('numbered_id_seq'))");

		const dropped = await request("DELETE", "/tables/numbered?db=main");

		expect(dropped.status).toBe(200);
		expect(await sequences()).toEqual(["numbered_id_seq"]);
	});

	it("reports a sequence that fails to drop for another reason", async () => {
		const conn = await connector("duckdb").withConnection(async (c) => c);
		const run = conn.run.bind(conn);

		Object.assign(conn, {
			run: (...args: Parameters<DuckDBConnection["run"]>) =>
				args[0].startsWith("DROP SEQUENCE")
					? Promise.reject(new Error("IO Error: Could not write file"))
					: run(...args),
		});

		const dropped = await request("DELETE", "/tables/numbered?db=main");

		expect(dropped.status).toBe(500);
	});
});
