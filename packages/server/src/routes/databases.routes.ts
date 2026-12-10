import { Elysia } from "elysia";
import { requestAdapter } from "@/adapters/adapter.registry.js";

export const databasesRoutes = new Elysia({ prefix: "/databases" })
	.derive(() => requestAdapter())

	.get("/", async ({ adapter, connection }) => ({
		data: { databases: await adapter.getDatabasesList(), dbType: connection.dbType },
	}))

	.get("/current", async ({ adapter, connection }) => ({
		data: { db: (await adapter.getCurrentDatabase()).db, dbType: connection.dbType },
	}))

	.get("/connection", async ({ adapter, connection: { parsed } }) => ({
		data: await adapter.getDatabaseConnectionInfo({ host: parsed.host, port: parsed.port }),
	}));
