import { connectUrlSchema, updateConnectionSchema } from "@db-studio/shared/types";
import { Elysia } from "elysia";
import {
	connect,
	connectSaved,
	forgetStartupFailure,
	getConnectionsState,
	retryStartupConnection,
	updateConnection,
} from "@/connection.js";
import { deleteSavedConnection } from "@/connections-store.js";
import { discoverConnections, discoveredUrl } from "@/discover.js";
import { HTTPException } from "@/http-exception.js";
import { isLoopbackHostname } from "@/loopback.js";
import {
	resetSampleDatabase,
	SAMPLE_DATABASE_NAME,
	sampleDatabaseUrl,
} from "@/sample-database.js";

/**
 * Discovery answers a browser on the server's machine only: one that reaches it through a LAN name
 * or a proxy (a server listening off loopback) gets nothing, since the server's `.env` files and
 * local ports are not that user's to look through.
 */
const fromThisMachine = (request: Request) => {
	const host = request.headers.get("host") ?? new URL(request.url).host;

	return isLoopbackHostname(host.replace(/:\d+$/, "").toLowerCase());
};

// Every change answers with the requesting tab's connections state, so the browser never rebuilds it.
export const connectionsRoutes = new Elysia({ prefix: "/connections" })
	.get("/", async () => ({ data: await getConnectionsState() }))

	.post(
		"/",
		async ({ body }) => {
			const id = await connect(body.url, {
				requireExistingFile: true,
				readOnly: body.readOnly,
			});

			return { data: await getConnectionsState(id) };
		},
		{ body: connectUrlSchema },
	)

	// Seeds a small shop database on first use, then opens and saves it like a pasted URL.
	.post("/sample", async () => {
		const id = await connect(await sampleDatabaseUrl(), { name: SAMPLE_DATABASE_NAME });

		return { data: await getConnectionsState(id) };
	})

	// Seeds the sample again over the user's edits and opens it in a new connection.
	.post("/sample/reset", async () => ({
		data: await getConnectionsState(await resetSampleDatabase()),
	}))

	.get("/discover", async ({ request }) => ({
		data: fromThisMachine(request) ? await discoverConnections() : [],
	}))

	.post("/discover/:id/connect", async ({ params, request }) => {
		if (!fromThisMachine(request)) throw new HTTPException(404, { message: "Not found" });
		const id = await connect(await discoveredUrl(params.id), { requireExistingFile: true });

		return { data: await getConnectionsState(id) };
	})

	// The database URL from .env or the shell that did not open at startup: try it again, or drop it.
	.post("/startup/retry", async () => ({
		data: await getConnectionsState(await retryStartupConnection()),
	}))

	.delete("/startup", async () => {
		forgetStartupFailure();

		return { data: await getConnectionsState() };
	})

	.post("/:id/connect", async ({ params }) => ({
		data: await getConnectionsState(await connectSaved(params.id)),
	}))

	.patch(
		"/:id",
		async ({ params, body }) => {
			await updateConnection(params.id, body);

			return { data: await getConnectionsState() };
		},
		{ body: updateConnectionSchema },
	)

	.delete("/:id", async ({ params }) => {
		await deleteSavedConnection(params.id);

		return { data: await getConnectionsState() };
	});
