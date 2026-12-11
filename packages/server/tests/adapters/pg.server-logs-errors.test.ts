/**
 * DB-STUDIO-SERVER-17: the Logs page answered 500 when PostgreSQL could not read its own log file
 * (XX000), and the failure reached Sentry as a db-studio bug. Ways this can go wrong:
 * - a log file PostgreSQL cannot read or find (XX000, class 58) answers 500 instead of saying the
 *   log is unavailable and why
 * - the fix swallows a failure that is not about the log file, such as a lost connection, which
 *   must still fail the request
 */
import { DatabaseError } from "pg";
import { beforeAll, expect, it, vi } from "vitest";
import { ADAPTERS } from "@/adapters/adapter.registry.js";
import { loadDriver } from "@/drivers.js";

const query = vi.hoisted(() => vi.fn());

vi.mock("@/open-connections.js", async (importOriginal) => ({
	...(await importOriginal<typeof import("@/open-connections.js")>()),
	connector: () => ({ pool: async () => ({ query }) }),
}));

const pgError = (code: string, message: string) =>
	Object.assign(new DatabaseError(message, 0, "error"), { code });

// PgAdapter checks for a PostgreSQL error, which only exists once a connection loaded pg.
beforeAll(() => loadDriver("pg"));

const readLogsFailingWith = (error: Error) => {
	query.mockReset();
	query.mockResolvedValueOnce({
		rows: [{ collector: "on", destination: "stderr", offset: "0" }],
	});
	query.mockRejectedValueOnce(error);

	return ADAPTERS.pg.getServerLogs({ db: "shop" });
};

it.each([
	["XX000", 'could not read file "log/postgresql.log": Is a directory'],
	["58P01", 'could not stat file "log/postgresql.log": No such file or directory'],
])(
	"says the log is unavailable when PostgreSQL cannot read its file (%s)",
	async (code, message) => {
		await expect(readLogsFailingWith(pgError(code, message))).resolves.toMatchObject({
			available: false,
			reason: `PostgreSQL could not read its log file: ${message}`,
		});
	},
);

it("still fails the request when the connection is lost", async () => {
	const lost = pgError("57P01", "terminating connection due to administrator command");

	await expect(readLogsFailingWith(lost)).rejects.toBe(lost);
});
