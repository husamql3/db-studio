import { connectUrlSchema, updateConnectionSchema } from "@db-studio/shared/types";
import { Elysia } from "elysia";
import { connect, connectSaved, getConnectionsState, updateConnection } from "@/connection.js";
import { deleteSavedConnection } from "@/connections-store.js";
import {
	resetSampleDatabase,
	SAMPLE_DATABASE_NAME,
	sampleDatabaseUrl,
} from "@/sample-database.js";

// Saved URLs never leave the server; the browser refers to them by id and sees masked URLs.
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

	.post("/:id/connect", async ({ params }) => ({
		data: await getConnectionsState(await connectSaved(params.id)),
	}))

	.patch(
		"/:id",
		async ({ params, body }) => ({ data: await updateConnection(params.id, body) }),
		{ body: updateConnectionSchema },
	)

	.delete("/:id", async ({ params }) => {
		await deleteSavedConnection(params.id);

		return { data: "Connection removed" };
	});
