/**
 * The table list counts every small table at once. Ways one table can spoil it:
 * - a table MySQL cannot read (its file is gone, it is crashed, the user may not SELECT from it)
 *   fails the whole list, so no table can be opened (DB-STUDIO-SERVER-1W)
 * - a failure that is not one table's, such as a lost connection, is hidden behind estimates
 */
import { expect, it } from "vitest";
import { MySqlAdapter } from "@/adapters/mysql/mysql.adapter.js";

/** A server whose `broken` table fails every count with `error`; every other table has 3 rows. */
const listTables = (error: Error) => {
	const execute = async (sql: string) => {
		if (sql.includes("information_schema"))
			return [["broken", "orders", "users"].map((tableName) => ({ tableName, estimate: 7 }))];

		if (sql.includes("`broken`")) throw error;

		return [
			[...sql.matchAll(/SELECT (?:(\d+) AS `position`, )?COUNT/g)].map(([, position]) => ({
				position,
				total: 3,
			})),
		];
	};

	const adapter = Object.assign(new MySqlAdapter(), {
		connect: <T>(_db: string, work: (conn: unknown) => Promise<T>) => work({ execute }),
	});

	return adapter.getTablesList("shop");
};

const mysqlError = (errno: number, message: string) =>
	Object.assign(new Error(message), { errno, sqlState: "HY000" });

it.each([
	mysqlError(29, "File './shop/broken.MYD' not found (OS errno 2)"),
	mysqlError(1142, "SELECT command denied to user 'app'@'%' for table 'broken'"),
	mysqlError(1194, "Table 'broken' is marked as crashed and should be repaired"),
])("keeps an unreadable table's estimate and counts the others: %s", async (error) => {
	expect(await listTables(error)).toEqual([
		{ tableName: "broken", rowCount: 7, rowCountEstimated: true },
		{ tableName: "orders", rowCount: 3 },
		{ tableName: "users", rowCount: 3 },
	]);
});

it("still fails the list when the connection is lost", async () => {
	const lost = Object.assign(new Error("Connection lost"), {
		code: "PROTOCOL_CONNECTION_LOST",
	});

	await expect(listTables(lost)).rejects.toBe(lost);
});
