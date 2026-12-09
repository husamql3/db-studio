/**
 * Opening a connection read-only from the Connect page, before it was ever saved.
 * Failure modes:
 * - `readOnly: true` is ignored and the session can write, so a stray edit lands in production;
 * - the connections state reports the open connection as writable, so the app offers writes;
 * - the saved entry forgets read-only, so reopening it from the saved list opens it writable;
 * - an engine without read-only sessions accepts the flag, then opens and saves a writable one.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DuckDBInstance } from "@duckdb/node-api";
import { createClient } from "@libsql/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(path.join(tmpdir(), "db-studio-connect-ro-"));

process.env.DB_STUDIO_CONFIG_DIR = path.join(dir, "config");

const { createServer } = await import("@/app.js");
const { closeAllConnections } = await import("@/open-connections.js");
const { app } = createServer();

const call = async (method: string, route: string, body?: unknown, connectionId?: string) => {
	const headers: Record<string, string> = {};

	if (body !== undefined) headers["Content-Type"] = "application/json";

	if (connectionId) headers["X-Connection-Id"] = connectionId;

	const res = await app.handle(
		new Request(new URL(`/api${route}`, "http://localhost"), {
			method,
			headers,
			body: body === undefined ? undefined : JSON.stringify(body),
		}),
	);

	return { status: res.status, json: await res.json() };
};

const duckdbFile = path.join(dir, "prod.duckdb");
const sqliteFile = path.join(dir, "shop.sqlite");

beforeAll(async () => {
	const instance = await DuckDBInstance.create(duckdbFile);
	const seed = await instance.connect();
	await seed.run("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT)");
	await seed.run("INSERT INTO users VALUES (1, 'Ada')");
	seed.closeSync();
	instance.closeSync();

	const client = createClient({ url: `file:${sqliteFile}` });
	await client.execute("CREATE TABLE users (id INTEGER PRIMARY KEY)");
	client.close();
});

afterAll(async () => {
	await closeAllConnections();
	rmSync(dir, { recursive: true, force: true });
});

describe("POST /connections with readOnly", () => {
	it("opens a session that refuses writes, reports it read-only and saves it read-only", async () => {
		const opened = await call("POST", "/connections", {
			url: `duckdb://${duckdbFile}`,
			readOnly: true,
		});

		expect(opened.status).toBe(200);
		const { active } = opened.json.data;
		expect(active.readOnly).toBe(true);

		const write = await call(
			"POST",
			"/duckdb/query?db=prod",
			{ query: "INSERT INTO users VALUES (2, 'Linus')" },
			active.connectionId,
		);

		expect(write.status).toBeGreaterThanOrEqual(400);

		const read = await call(
			"POST",
			"/duckdb/query?db=prod",
			{ query: "SELECT name FROM users ORDER BY id" },
			active.connectionId,
		);

		expect(read.status).toBe(200);
		expect(read.json.data.rows).toEqual([{ name: "Ada" }]);

		const state = await call("GET", "/connections", undefined, active.connectionId);
		expect(state.json.data.active.readOnly).toBe(true);
		expect(
			state.json.data.connections.find((c: { id: string }) => c.id === active.id)?.readOnly,
		).toBe(true);
	});

	it("refuses read-only for an engine without read-only sessions and saves nothing", async () => {
		const opened = await call("POST", "/connections", {
			url: `sqlite://${sqliteFile}`,
			readOnly: true,
		});

		expect(opened.status).toBe(400);
		expect(opened.json.details ?? opened.json.error).toMatch(/read-only/);

		const state = await call("GET", "/connections");
		expect(
			state.json.data.connections.some((c: { dbType: string }) => c.dbType === "sqlite"),
		).toBe(false);
	});

	it("reports a connection opened without the flag as writable", async () => {
		const opened = await call("POST", "/connections", { url: `sqlite://${sqliteFile}` });

		expect(opened.status).toBe(200);
		expect(opened.json.data.active.readOnly).toBe(false);
	});
});
