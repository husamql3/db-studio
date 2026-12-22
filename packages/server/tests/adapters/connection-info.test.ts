/**
 * The connection menu shows the host and port the connection reaches. That is the address its URL
 * names: behind Docker, a proxy or a cloud load balancer, the server knows itself by another name
 * (a container id, an internal IP, the port inside the container), which the user cannot connect to.
 *
 * Each engine's pool is faked to answer as such a server does, so the test needs no database.
 */
import { afterAll, describe, expect, it } from "vitest";
import { createServer } from "@/app.js";
import {
	closeAllConnections,
	createConnection,
	registerConnection,
} from "@/open-connections.js";

// What the server says about itself when asked; none of it is the address the URL names.
const serverView = {
	version: "1.0",
	database: "appdb",
	database_name: "appdb",
	user: "app",
	host: "a1b2c3d4e5f6",
	port: 5432,
	active_connections: 1,
	max_connections: 10,
};

afterAll(closeAllConnections);

describe("GET /databases/connection", () => {
	it.each([
		["postgresql", { query: async () => ({ rows: [serverView] }) }],
		["mysql", { execute: async () => [[serverView]] }],
		[
			"mssql",
			{
				request: () => ({ input: () => {}, query: async () => ({ recordset: [serverView] }) }),
			},
		],
	])("names the address a %s URL reaches", async (scheme, pool) => {
		const url = `${scheme}://app:pw@db.example.com:6543/appdb`;
		const connection = createConnection(url);
		Object.assign(connection.connector, { pool: async () => pool });
		registerConnection(url, connection);

		const response = await createServer().app.handle(
			new Request("http://localhost/api/databases/connection"),
		);

		expect((await response.json()).data).toMatchObject({
			host: "db.example.com",
			port: 6543,
			user: "app",
			database: "appdb",
		});
	});
});
