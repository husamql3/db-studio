/**
 * `POST /api/connections/sample` opens a seeded SQLite shop database in one click.
 * Failure modes:
 * - the file lands outside `DB_STUDIO_CONFIG_DIR` (a test or e2e run writes into ~/.dbstudio)
 * - the tables have no foreign keys, so the Visualizer and reference pickers show nothing
 * - a seeded row points at a missing parent
 * - a second click reseeds, wiping the user's edits, or saves a second entry
 * - a second click renames the entry the user renamed
 * - Reset keeps the user's edits, or serves them from the old file's WAL
 * - Reset leaves the tab on a closed connection, or the old connection keeps answering
 * - a renamed sample is no longer recognized as the sample
 * - on Windows, creating or resetting the sample answers 500 EBUSY: libSQL holds a file open after
 *   close() until it is garbage collected, and Windows refuses to rename or remove an open file
 *   (DB-STUDIO-SERVER-1S)
 * - Reset leaves the tables, views and triggers the user added
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createServer } from "@/app.js";
import { closeAllConnections } from "@/open-connections.js";

// Windows' answer for a file a handle still holds; other platforms allow both calls.
let refusesOpenFiles = false;

vi.mock("node:fs/promises", async (importOriginal) => {
	const fs = await importOriginal<typeof import("node:fs/promises")>();

	const unlessHeld =
		<A extends [unknown, ...unknown[]], R>(call: (...args: A) => Promise<R>) =>
		async (...args: A) => {
			if (refusesOpenFiles && String(args[0]).includes("sample.sqlite"))
				throw Object.assign(new Error("EBUSY: resource busy or locked"), { code: "EBUSY" });

			return call(...args);
		};

	return { ...fs, rename: unlessHeld(fs.rename), rm: unlessHeld(fs.rm) };
});

let dir: string;
let file: string;

beforeEach(async () => {
	dir = await mkdtemp(join(tmpdir(), "db-studio-sample-"));
	process.env.DB_STUDIO_CONFIG_DIR = join(dir, "config");
	file = join(dir, "config", "sample.sqlite");
});

afterEach(async () => {
	refusesOpenFiles = false;
	await closeAllConnections();
	delete process.env.DB_STUDIO_CONFIG_DIR;
	await rm(dir, { recursive: true, force: true });
});

const { app } = createServer();

const request = async (
	method: string,
	pathname: string,
	{ connectionId, body }: { connectionId?: string; body?: unknown } = {},
) => {
	const response = await app.handle(
		new Request(`http://localhost/api${pathname}`, {
			method,
			headers: {
				"Content-Type": "application/json",
				...(connectionId && { "X-Connection-Id": connectionId }),
			},
			body: body === undefined ? undefined : JSON.stringify(body),
		}),
	);

	return { status: response.status, body: await response.json() };
};

const openSample = () => request("POST", "/connections/sample");

const query = async (sql: string) => {
	const client = createClient({ url: `file:${file}` });

	try {
		return (await client.execute(sql)).rows;
	} finally {
		client.close();
	}
};

it("opens a seeded shop database saved in the config directory", async () => {
	const { status, body } = await openSample();

	expect(status).toBe(200);
	expect(body.data.active).toMatchObject({ dbType: "sqlite" });
	expect(body.data.connections).toEqual([
		expect.objectContaining({ name: "Sample Database", maskedUrl: `sqlite://${file}` }),
	]);

	const tables = await request("GET", "/sqlite/tables?db=main", {
		connectionId: body.data.active.connectionId,
	});

	expect(tables.body.data.map((t: { tableName: string }) => t.tableName).sort()).toEqual([
		"customers",
		"order_items",
		"orders",
		"products",
	]);
});

it("links the tables by foreign keys that every seeded row satisfies", async () => {
	await openSample();

	const references = await query(
		`SELECT m.name AS child, f."table" AS parent FROM sqlite_master m, pragma_foreign_key_list(m.name) f
		 WHERE m.type = 'table' ORDER BY child, parent`,
	);

	expect(references.map(({ child, parent }) => `${child} -> ${parent}`)).toEqual([
		"order_items -> orders",
		"order_items -> products",
		"orders -> customers",
	]);
	expect(await query("PRAGMA foreign_key_check")).toEqual([]);

	const [counts] = await query(
		`SELECT (SELECT count(*) FROM customers) + (SELECT count(*) FROM products)
		      + (SELECT count(*) FROM orders) + (SELECT count(*) FROM order_items) AS total`,
	);

	expect(Number(counts?.total)).toBeGreaterThanOrEqual(40);
});

it("reopens the same file and entry, keeping the user's edits and name", async () => {
	const first = await openSample();
	const [saved] = first.body.data.connections;
	await query("DELETE FROM order_items WHERE order_id = 1");
	await request("PATCH", `/connections/${saved.id}`, { body: { name: "My shop" } });

	const second = await openSample();

	expect(second.status).toBe(200);
	expect(second.body.data.connections).toEqual([
		expect.objectContaining({ id: saved.id, name: "My shop" }),
	]);
	expect(await query("SELECT id FROM order_items WHERE order_id = 1")).toEqual([]);
});

/** Writes through the server, on the connection the tab holds, as the grid would. */
const run = (connectionId: string, sql: string) =>
	request("POST", "/sqlite/query?db=main", { connectionId, body: { query: sql } });

const customerNames = async (connectionId: string) => {
	const { body } = await request("GET", "/sqlite/tables?db=main", { connectionId });
	const customers = body.data.find((t: { tableName: string }) => t.tableName === "customers");
	const names = await query("SELECT name FROM customers ORDER BY id");

	return { rowCount: customers?.rowCount, names: names.map((r) => r.name) };
};

it("resets the sample to its seeded rows and opens it on a new connection", async () => {
	const opened = await openSample();
	const before = opened.body.data.active.connectionId;
	const seeded = await customerNames(before);

	expect(seeded.names).toHaveLength(8);
	expect(await run(before, "DELETE FROM customers WHERE id IN (1, 2, 3)")).toMatchObject({
		status: 200,
	});
	expect(await run(before, "UPDATE customers SET name = 'Edited' WHERE id = 4")).toMatchObject(
		{
			status: 200,
		},
	);
	expect((await customerNames(before)).names).toHaveLength(5);

	const reset = await request("POST", "/connections/sample/reset", { connectionId: before });

	expect(reset.status).toBe(200);
	const after = reset.body.data.active.connectionId;
	expect(after).not.toBe(before);
	expect(reset.body.data.connections).toEqual([
		expect.objectContaining({ id: opened.body.data.connections[0].id, isSample: true }),
	]);
	expect(await customerNames(after)).toEqual(seeded);
	expect(await query("SELECT count(*) AS n FROM orders")).toEqual([
		expect.objectContaining({ n: 14 }),
	]);
	expect(
		(await request("GET", "/sqlite/tables?db=main", { connectionId: before })).status,
	).toBe(409);
});

it("creates and resets the sample where an open file cannot be renamed or removed", async () => {
	refusesOpenFiles = true;
	const opened = await openSample();

	expect(opened.status).toBe(200);
	const before = opened.body.data.active.connectionId;
	const seeded = await customerNames(before);
	await run(before, "DELETE FROM customers WHERE id IN (1, 2, 3)");

	const reset = await request("POST", "/connections/sample/reset", { connectionId: before });

	expect(reset.status).toBe(200);
	expect(await customerNames(reset.body.data.active.connectionId)).toEqual(seeded);
});

it("resets away the tables, views and triggers the user added", async () => {
	const opened = await openSample();
	const { connectionId } = opened.body.data.active;
	const schema = () => query("SELECT type, name FROM sqlite_master ORDER BY type, name");
	const seeded = await schema();

	for (const sql of [
		"CREATE TABLE mine (id INTEGER PRIMARY KEY, order_id INTEGER REFERENCES orders (id))",
		"INSERT INTO mine VALUES (1, 1)",
		"CREATE VIEW vips AS SELECT * FROM customers WHERE is_vip",
		"CREATE TRIGGER touch AFTER INSERT ON orders BEGIN DELETE FROM mine; END",
		"DROP TABLE order_items",
	])
		expect((await run(connectionId, sql)).status).toBe(200);

	expect((await request("POST", "/connections/sample/reset", { connectionId })).status).toBe(
		200,
	);
	expect(await schema()).toEqual(seeded);
	expect(await query("PRAGMA foreign_key_check")).toEqual([]);
});

it("still recognizes a renamed sample, and marks other connections as not the sample", async () => {
	const opened = await openSample();
	const [saved] = opened.body.data.connections;
	await request("PATCH", `/connections/${saved.id}`, { body: { name: "My shop" } });

	const other = join(dir, "other.sqlite");
	createClient({ url: `file:${other}` }).close();
	await request("POST", "/connections", { body: { url: `sqlite://${other}` } });
	const { body } = await request("GET", "/connections");

	expect(
		body.data.connections
			.map((c: { name: string; isSample: boolean }) => [c.name, c.isSample])
			.sort(),
	).toEqual([
		["My shop", true],
		["other.sqlite", false],
	]);
});
