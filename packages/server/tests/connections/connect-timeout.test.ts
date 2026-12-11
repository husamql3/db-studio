/**
 * A connect that cannot reach its host fails with the driver's own reason, within the connect
 * timeout, before the startup check gives up with its generic "timed out". Ways it went wrong:
 * - the MongoDB client ignored the connect timeout and waited out its 30 s server selection, so
 *   the user waited that long and saw "Database startup check timed out".
 *
 * The limits are scaled down so the test runs in well under a second; nothing listens on port 1.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/connectors/limits.js", async (actual) => ({
	...(await actual<typeof import("@/connectors/limits.js")>()),
	CONNECT_TIMEOUT_MS: 200,
	STARTUP_TIMEOUT_MS: 1_500,
}));

import { connect } from "@/connection.js";
import { closeAllConnections } from "@/open-connections.js";

let dir: string;

beforeAll(async () => {
	dir = await mkdtemp(join(tmpdir(), "dbstudio-connect-timeout-"));
	process.env.DB_STUDIO_CONFIG_DIR = join(dir, ".dbstudio");
});

afterAll(async () => {
	await closeAllConnections();
	await rm(dir, { recursive: true, force: true });
});

describe("connect timeout", () => {
	it("gives the MongoDB driver's reason for an unreachable host", async () => {
		const started = Date.now();
		const error = await connect("mongodb://127.0.0.1:1/shop").catch((e) => e);

		expect(error.status).toBe(400);
		expect(error.message).toMatch(/^Could not connect: .*ECONNREFUSED 127\.0\.0\.1:1/);
		expect(Date.now() - started).toBeLessThan(1_500);
	});
});
