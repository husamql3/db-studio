/**
 * `POST /api/connections/sample` opens a seeded SQLite shop database in one click.
 * Failure modes:
 * - the file lands outside `DB_STUDIO_CONFIG_DIR` (a test or e2e run writes into ~/.dbstudio)
 * - the tables have no foreign keys, so the Visualizer and reference pickers show nothing
 * - a seeded row points at a missing parent
 * - a second click reseeds, wiping the user's edits, or saves a second entry
 * - a second click renames the entry the user renamed
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createServer } from "@/app.js";
import { closeAllConnections } from "@/open-connections.js";

let dir: string;
let file: string;

beforeEach(async () => {
	dir = await mkdtemp(join(tmpdir(), "db-studio-sample-"));
	process.env.DB_STUDIO_CONFIG_DIR = join(dir, "config");
	file = join(dir, "config", "sample.sqlite");
});

afterEach(async () => {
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
