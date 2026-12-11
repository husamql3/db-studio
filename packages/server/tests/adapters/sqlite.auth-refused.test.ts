/**
 * A libSQL server (Turso) that refuses the authToken is unavailable to db-studio, not a fault of
 * its own, so the API answers 503. Ways this can go wrong:
 * - the refusal surfaces as a 500, which reports a server bug to Sentry
 * - the check reads only D1's refusal, so a libSQL server's HTTP 401 slips through
 */
import { createServer as createHttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer } from "@/app.js";
import {
	closeAllConnections,
	createConnection,
	registerConnection,
} from "@/open-connections.js";

// Answers every libSQL request as a server that refuses the token.
const refusing = createHttpServer((_request, response) => {
	response.writeHead(401).end("unauthorized");
});

beforeAll(async () => {
	await new Promise<void>((listening) => refusing.listen(0, "127.0.0.1", listening));
	// SAFETY: a server listening on a TCP port reports an AddressInfo.
	const { port } = refusing.address() as AddressInfo;

	registerConnection(
		"sqlite-auth-refused",
		createConnection(`libsql://127.0.0.1:${port}?tls=0&authToken=wrong`),
	);
});

afterAll(async () => {
	await closeAllConnections();
	refusing.close();
});

describe("libSQL server refusing the authToken", () => {
	it("answers 503", async () => {
		const response = await createServer().app.handle(
			new Request("http://localhost/api/sqlite/tables?db=main"),
		);

		expect(response.status).toBe(503);
	});
});
