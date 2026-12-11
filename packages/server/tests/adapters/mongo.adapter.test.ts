/**
 * What MongoAdapter answers for what the server says, with the client faked. Ways it went wrong:
 * - admin, config and local are listed next to the user's databases (#277), or the connected
 *   database is hidden because it is a system one, or absent because it holds no data yet
 * - a user without the clusterMonitor role gets no connection info at all, or a network failure
 *   reading the server status is answered with made-up numbers
 * - a grid update keyed on another field than _id, or one that sets _id, reaches the driver
 */
import { afterEach, describe, expect, it } from "vitest";
import { visibleMongoDatabases } from "@/adapters/mongo/mongo-database-visibility.js";
import { MongoAdapter } from "@/adapters/mongo/mongo.adapter.js";
import {
	closeAllConnections,
	createConnection,
	registerConnection,
} from "@/open-connections.js";

describe("databases listed for a MongoDB connection", () => {
	const names = (databases: string[], connected: string) =>
		visibleMongoDatabases(
			databases.map((name) => ({ name, sizeOnDisk: 1024 })),
			connected,
		).map(({ name }) => name);

	it("hides admin, config and local next to a user database", () => {
		expect(names(["admin", "config", "myapp", "local"], "myapp")).toEqual(["myapp"]);
	});

	it("keeps the connected database when it is a system one", () => {
		expect(names(["admin", "config", "myapp", "local"], "admin")).toEqual(["admin", "myapp"]);
	});

	// MongoDB leaves a database that holds no data out of listDatabases.
	it("lists an empty connected database and still hides the system ones", () => {
		expect(names(["admin", "local"], "testdb")).toEqual(["testdb"]);
	});
});

/** Opens a MongoDB connection whose client and database answer with the fakes given. */
const connectTo = ({
	serverStatus = async () => ({}),
	updateOne = async () => ({ matchedCount: 1, modifiedCount: 1 }),
}: {
	serverStatus?: () => Promise<object>;
	updateOne?: () => Promise<object>;
}) => {
	const connection = createConnection("mongodb://127.0.0.1:1/appdb");

	Object.assign(connection.connector, {
		client: async () => ({ db: () => ({ admin: () => ({ serverStatus }) }) }),
		db: async () => ({ collection: () => ({ updateOne }) }),
	});
	registerConnection("mongo-faked", connection);
};

afterEach(closeAllConnections);

describe("MongoAdapter.getDatabaseConnectionInfo", () => {
	const server = { host: "127.0.0.1", port: 27017 };

	it("answers without the server status when the user may not read it", async () => {
		connectTo({
			serverStatus: () =>
				Promise.reject(Object.assign(new Error("not authorized on admin"), { code: 13 })),
		});

		await expect(new MongoAdapter().getDatabaseConnectionInfo(server)).resolves.toMatchObject({
			version: "unknown",
		});
	});

	it("fails when the server does not answer its status", async () => {
		connectTo({
			serverStatus: () =>
				Promise.reject(
					Object.assign(new Error("connection reset"), { name: "MongoNetworkError" }),
				),
		});

		await expect(new MongoAdapter().getDatabaseConnectionInfo(server)).rejects.toThrow(
			"connection reset",
		);
	});
});

describe("MongoAdapter.updateRecords", () => {
	let writes = 0;

	const update = (params: Parameters<MongoAdapter["updateRecords"]>[0]) => {
		writes = 0;
		connectTo({
			updateOne: async () => {
				writes++;

				return { matchedCount: 1, modifiedCount: 1 };
			},
		});

		return new MongoAdapter().updateRecords(params);
	};

	it("refuses an update keyed on a field other than _id instead of writing an arbitrary match", async () => {
		await expect(
			update({
				db: "appdb",
				tableName: "members",
				primaryKeys: ["tenant_id", "user_id"],
				updates: [
					{
						columnName: "name",
						value: "Grace",
						rowData: { tenant_id: 7, user_id: 42, name: "Ada" },
					},
				],
			}),
		).rejects.toMatchObject({ status: 400 });
		expect(writes).toBe(0);
	});

	it("rejects an attempt to update the immutable _id field", async () => {
		await expect(
			update({
				db: "appdb",
				tableName: "users",
				primaryKeys: ["_id"],
				updates: [
					{
						columnName: "_id",
						value: "other",
						rowData: { _id: "507f1f77bcf86cd799439011" },
					},
				],
			}),
		).rejects.toMatchObject({ status: 400 });
		expect(writes).toBe(0);
	});
});
