/**
 * Force delete on MySQL, through the API. Ways it went wrong:
 * - a key value bound as sent instead of the way the column takes it: the grid's "true" for a
 *   TINYINT(1) key compared as the number 0, so the force delete failed or removed the other row
 * - a DATETIME or VARBINARY value read from a parent row bound as JSON text, so its children
 *   were not found and the parent's delete failed on them
 *
 * It runs against the MySQL at MYSQL_TEST_URL, on tables of its own that it drops afterwards.
 * Without MYSQL_TEST_URL it is skipped.
 */
import { randomUUID } from "node:crypto";
import mysql from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer } from "@/app.js";
import { loadDriver } from "@/drivers.js";
import {
	closeAllConnections,
	createConnection,
	registerConnection,
} from "@/open-connections.js";

const ADMIN_URL = process.env.MYSQL_TEST_URL;
const suffix = randomUUID().slice(0, 8);
const FLAGS = `dbstudio_test_flags_${suffix}`;
const PARENT = `dbstudio_test_parent_${suffix}`;
const CHILD = `dbstudio_test_child_${suffix}`;

describe.skipIf(!ADMIN_URL)("MySQL force delete", () => {
	const db = new URL(ADMIN_URL ?? "mysql://localhost/mysql").pathname.slice(1);
	let admin: mysql.Connection;

	beforeAll(async () => {
		admin = await mysql.createConnection({ uri: ADMIN_URL, multipleStatements: true });

		await admin.query(`
			CREATE TABLE ${FLAGS} (id TINYINT(1) PRIMARY KEY, label VARCHAR(10));
			INSERT INTO ${FLAGS} VALUES (0, 'off'), (1, 'on');

			CREATE TABLE ${PARENT} (
				id INT PRIMARY KEY,
				at DATETIME NOT NULL UNIQUE,
				tag VARBINARY(4) NOT NULL UNIQUE
			);
			CREATE TABLE ${CHILD} (
				id INT PRIMARY KEY,
				at DATETIME,
				tag VARBINARY(4),
				FOREIGN KEY (at) REFERENCES ${PARENT} (at),
				FOREIGN KEY (tag) REFERENCES ${PARENT} (tag)
			);
			INSERT INTO ${PARENT} VALUES
				(1, '2024-01-02 03:04:05', 0x0102),
				(2, '2024-02-02 03:04:05', 0x0304);
			INSERT INTO ${CHILD} VALUES
				(10, '2024-01-02 03:04:05', NULL),
				(11, NULL, 0x0102),
				(12, '2024-02-02 03:04:05', 0x0304);
		`);

		await loadDriver("mysql");
		registerConnection("mysql-force-delete", createConnection(ADMIN_URL ?? ""));
	});

	afterAll(async () => {
		await closeAllConnections();
		await admin.query(`DROP TABLE IF EXISTS ${FLAGS}, ${CHILD}, ${PARENT}`);
		await admin.end();
	});

	const forceDelete = (tableName: string, value: unknown) =>
		createServer().app.handle(
			new Request(new URL(`/api/mysql/records/force?db=${db}`, "http://localhost"), {
				method: "DELETE",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ tableName, primaryKeys: [{ columnName: "id", value }] }),
			}),
		);

	it("deletes the row a boolean key names, as a plain delete does", async () => {
		expect((await forceDelete(FLAGS, "true")).status).toBe(200);

		const [rows] = await admin.query(`SELECT label FROM ${FLAGS} ORDER BY id`);
		expect(rows).toEqual([{ label: "off" }]);
	});

	it("deletes the rows that reference a row by a DATETIME or VARBINARY column", async () => {
		expect((await forceDelete(PARENT, 1)).status).toBe(200);

		const [parents] = await admin.query(`SELECT id FROM ${PARENT} ORDER BY id`);
		const [children] = await admin.query(`SELECT id FROM ${CHILD} ORDER BY id`);
		expect({ parents, children }).toEqual({ parents: [{ id: 2 }], children: [{ id: 12 }] });
	});
});
