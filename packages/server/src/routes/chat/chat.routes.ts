import { HEADERS, LIMIT } from "@db-studio/shared/constants";
import {
	BYOK_HEADERS,
	chatSchema,
	type ProxyChatRequestSchemaType,
} from "@db-studio/shared/types";
import { Elysia } from "elysia";
import { z } from "zod";
import { requestAdapter } from "@/adapters/adapter.registry.js";
import { HTTPException } from "@/http-exception.js";
import { currentRequestId, writeOperationalLog } from "@/operational-log.js";
import { generateSystemPrompt } from "@/routes/chat/system-prompt-generator.js";
import { getDetailedSchema } from "@/routes/chat/table-details-schema.js";

/** The body is re-framed for the browser, so the upstream framing headers do not apply. */
const HOP_BY_HOP_HEADERS = new Set([
	"connection",
	"keep-alive",
	"transfer-encoding",
	"content-length",
	"content-encoding",
]);

/**
 * The request ID, and the headers of `forwarded` (the BYOK keys of a chat request) the browser
 * sent. Not the client IP headers: Cloudflare sets the address the proxy's rate limiter keys
 * on, and this server's own callers are local.
 */
const proxyHeaders = (
	headers: Record<string, string | undefined>,
	forwarded: readonly string[] = [],
): Record<string, string> => {
	const sent: Record<string, string> = {};

	for (const name of forwarded) {
		const value = headers[name];

		if (value !== undefined) sent[name] = value;
	}

	const requestId = currentRequestId();

	if (requestId) sent[HEADERS.REQUEST_ID] = requestId;

	return sent;
};

/** The proxy answers `{ error }`; anything between it and this server may answer plain text. */
const proxyErrorSchema = z.object({ error: z.string().min(1) });

const proxyErrorMessage = (body: string): string => {
	try {
		return proxyErrorSchema.parse(JSON.parse(body)).error;
	} catch {
		return "Proxy request failed";
	}
};

/** The chat routes, forwarding to the AI proxy at `proxyUrl`, an origin. */
export const chatRoutes = (proxyUrl: string) =>
	new Elysia({ prefix: "/chat" })
		.get("/limit", async ({ headers }) => {
			try {
				const proxyResponse = await fetch(`${proxyUrl}/chat/limit`, {
					headers: {
						...proxyHeaders(headers),
					},
				});

				if (!proxyResponse.ok) {
					writeOperationalLog("warn", "chat_limit_unavailable", {
						proxy_status: proxyResponse.status,
					});

					return { limit: LIMIT, used: LIMIT, remaining: 0 };
				}

				return await proxyResponse.json();
			} catch {
				// An unreachable proxy (offline, or not running in dev) is expected; not worth a log line.
				return { limit: LIMIT, used: LIMIT, remaining: 0 };
			}
		})

		/** Streams the proxy's answer; the proxy holds the hosted provider's API key. */
		.post(
			"/",
			async ({ body: { messages, data, provider, model }, headers, set }) => {
				const { db, conversationId, includeSchema } = data;

				const schema = includeSchema ? await getDetailedSchema(requestAdapter(), db) : null;
				const systemPrompt = generateSystemPrompt(schema);

				const payload: ProxyChatRequestSchemaType = {
					messages,
					conversationId,
					systemPrompt,
					provider,
					model,
				};

				const proxyResponse = await fetch(`${proxyUrl}/chat`, {
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						...proxyHeaders(headers, BYOK_HEADERS),
					},
					body: JSON.stringify(payload),
				});

				if (!proxyResponse.ok) {
					writeOperationalLog("warn", "chat_proxy_rejected", {
						proxy_status: proxyResponse.status,
						provider,
						model,
					});
					throw new HTTPException(proxyResponse.status, {
						message: proxyErrorMessage(await proxyResponse.text()),
					});
				}

				// Relay the original stream directly. A detached pipe can reject after this
				// handler returns, which makes the browser see only a generic body-read error.
				// The headers go through `set`: Elysia on Node drops the headers of a returned
				// chunked Response, which would turn the event stream into text/plain.
				for (const [key, value] of proxyResponse.headers) {
					if (!HOP_BY_HOP_HEADERS.has(key)) set.headers[key] = value;
				}

				return proxyResponse.body;
			},
			{ body: chatSchema },
		);
