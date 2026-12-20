/**
 * What db-studio reads from MySQL's catalog about a table. Ways it went wrong:
 * - a column in two foreign keys was listed twice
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

// Constraint names are database-wide too, so every name is this run's own.
const run = randomUUID().slice(0, 8);
const ORGS = `dbstudio_test_orgs_${run}`;
const PROJECTS = `dbstudio_test_projects_${run}`;
const TASKS = `dbstudio_test_tasks_${run}`;

describe.skipIf(!ADMIN_URL)("MySQL catalog reads", () => {
	const db = new URL(ADMIN_URL ?? "mysql://localhost/mysql").pathname.slice(1);
	let admin: mysql.Connection;

	const get = async <T>(path: string) => {
		const response = await createServer().app.handle(
			new Request(new URL(`/api/mysql${path}?db=${db}`, "http://localhost")),
		);

		expect(response.status).toBe(200);

		// SAFETY: the status is 200, and every 200 answer of the API carries its result in `data`.
		return ((await response.json()) as { data: T }).data;
	};

	beforeAll(async () => {
		admin = await mysql.createConnection({ uri: ADMIN_URL, multipleStatements: true });

		await admin.query(`
			CREATE TABLE ${ORGS} (id INT PRIMARY KEY);
			CREATE TABLE ${PROJECTS} (
				org_id INT, id INT, PRIMARY KEY (org_id, id),
				FOREIGN KEY (org_id) REFERENCES ${ORGS} (id)
			);
			CREATE TABLE ${TASKS} (
				id INT PRIMARY KEY, org_id INT, project_id INT,
				CONSTRAINT a_org_${run} FOREIGN KEY (org_id) REFERENCES ${ORGS} (id),
				CONSTRAINT b_project_${run} FOREIGN KEY (org_id, project_id) REFERENCES ${PROJECTS} (org_id, id)
			);
		`);

		await loadDriver("mysql");
		registerConnection("mysql-catalog", createConnection(ADMIN_URL ?? ""));
	});

	afterAll(async () => {
		await closeAllConnections();
		await admin.query(`DROP TABLE IF EXISTS ${TASKS}, ${PROJECTS}, ${ORGS}`);
		await admin.end();
	});

	it("lists a column in two foreign keys once, with the first key by name", async () => {
		const columns = await get<
			Array<{
				columnName: string;
				referencedTable: string | null;
				referencedColumn: string | null;
			}>
		>(`/tables/${TASKS}/columns`);

		expect(columns.map((c) => [c.columnName, c.referencedTable, c.referencedColumn])).toEqual([
			["id", null, null],
			["org_id", ORGS, "id"],
			["project_id", PROJECTS, "id"],
		]);
	});
});
