/**
 * A connect that cannot reach its host fails with the driver's own reason, within the connect
 * timeout, before the startup check gives up with its generic "timed out". Ways it went wrong:
 * - the MongoDB client ignored the connect timeout and waited out its 30 s server selection, so
 *   the user waited that long and saw "Database startup check timed out".
 *
 * Nothing listens on port 1. The driver keeps its own timers, out of reach of fake ones, so the
 * test waits the real connect timeout.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect } from "@/connection.js";
import { STARTUP_TIMEOUT_MS } from "@/connectors/limits.js";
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
	it(
		"gives the MongoDB driver's reason for an unreachable host",
		async () => {
			const started = performance.now();
			const error = await connect("mongodb://127.0.0.1:1/shop").catch((e) => e);

			expect(performance.now() - started).toBeLessThan(STARTUP_TIMEOUT_MS);
			expect(error.status).toBe(400);
			expect(error.message).toMatch(/^Could not connect: .*ECONNREFUSED 127\.0\.0\.1:1/);
		},
		STARTUP_TIMEOUT_MS + 5_000,
	);
});
