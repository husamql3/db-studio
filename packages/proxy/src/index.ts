import { LIMIT } from "@db-studio/shared/constants";
import {
	AI_PROVIDER_OPTIONS,
	type AiModel,
	type AiProvider,
	type ApiError,
	HOSTED_AI_PROVIDER,
	proxyChatRequestSchema,
	type RateLimitResponse,
} from "@db-studio/shared/types";
import { chat, EventType, type ModelMessage, toServerSentEventsResponse } from "@tanstack/ai";
import { createAnthropicChat } from "@tanstack/ai-anthropic";
import { createGeminiChat } from "@tanstack/ai-gemini";
import { createGrokText } from "@tanstack/ai-grok";
import { createOpenaiChat } from "@tanstack/ai-openai";
import { createOpenRouterText } from "@tanstack/ai-openrouter";
import { getByokKey } from "@tanstack/ai/byok/server";
import { env } from "cloudflare:workers";
import { Hono } from "hono";
import { keyGenerator, proxyLimiter } from "./limit";
import { errorType, type ProxyEnv, requestId, writeLog } from "./log";
import { getRedisStore, RATE_LIMIT_PREFIX } from "./redis";

const app = new Hono<ProxyEnv>();

app.use("/*", requestId);

app.use("/chat", proxyLimiter);

app.post("/chat", async (c) => {
	// Declared out here so a failure log can say which provider and model it was for.
	let provider: AiProvider | undefined;
	let model: string | undefined;
	let byok = false;

	try {
		const parsed = proxyChatRequestSchema.safeParse(await c.req.json().catch(() => null));

		if (!parsed.success) {
			return c.json(
				{
					error: `Invalid request: ${parsed.error.issues[0]?.message ?? "malformed body"}`,
				} satisfies ApiError,
				400,
			);
		}

		const { systemPrompt, conversationId } = parsed.data;
		provider = parsed.data.provider;
		model = parsed.data.model;
		// SAFETY: the schema checked each message's shape and kept its other wire fields.
		const messages = parsed.data.messages as ModelMessage[];

		const providerOption = AI_PROVIDER_OPTIONS.find((option) => option.id === provider);

		if (!providerOption?.models.some((option) => option.id === model)) {
			return c.json({ error: "Unsupported AI provider or model" } satisfies ApiError, 400);
		}

		const byokKey = getByokKey(c.req.raw, provider);
		byok = Boolean(byokKey);

		const hostedKey: Record<typeof HOSTED_AI_PROVIDER, string> = {
			gemini: env.GEMINI_API_KEY,
		};

		const apiKey = byokKey ?? (provider === HOSTED_AI_PROVIDER ? hostedKey[provider] : null);

		if (!apiKey) {
			return c.json(
				{ error: `An API key is required for ${providerOption.label}` } satisfies ApiError,
				401,
			);
		}

		const adapter = (() => {
			switch (provider) {
				case "gemini":
					return createGeminiChat(model as AiModel<"gemini">, apiKey);
				case "openai":
					return createOpenaiChat(model as AiModel<"openai">, apiKey);
				case "anthropic":
					return createAnthropicChat(model as AiModel<"anthropic">, apiKey);
				case "grok":
					return createGrokText(model as AiModel<"grok">, apiKey);
				case "openrouter":
					return createOpenRouterText(model as AiModel<"openrouter">, apiKey);
			}
		})();

		const stream = chat({
			adapter,
			messages,
			conversationId,
			systemPrompts: [systemPrompt],
		});

		// A provider failure (bad key, quota, outage) surfaces while the stream is
		// read, after this handler has returned, and usually as a RUN_ERROR chunk
		// rather than a throw, so it has to be logged from inside the stream.
		const failure = { provider, model, byok: String(byok) };

		const logged = (async function* () {
			try {
				for await (const chunk of stream) {
					if (chunk.type === EventType.RUN_ERROR) {
						writeLog(c, "error", "chat_stream_failed", {
							...failure,
							error_code: chunk.code,
						});
					}

					yield chunk;
				}
			} catch (error) {
				writeLog(c, "error", "chat_stream_failed", {
					...failure,
					error_type: errorType(error),
				});
				throw error;
			}
		})();

		return toServerSentEventsResponse(logged);
	} catch (error) {
		writeLog(c, "error", "chat_request_failed", {
			provider,
			model,
			byok: String(byok),
			error_type: errorType(error),
		});

		return c.json(
			{ error: "AI request failed", requestId: c.get("requestId") } satisfies ApiError,
			500,
		);
	}
});

/** GET /chat/limit reports how many hosted-key messages the caller has left today. */
app.get("/chat/limit", async (c) => {
	try {
		const store = getRedisStore(RATE_LIMIT_PREFIX);

		if (!store) {
			return c.json({ limit: LIMIT, used: 0, remaining: LIMIT } satisfies RateLimitResponse);
		}

		const hits = await store.get(keyGenerator(c));
		// The store reads a key the limiter has not created yet as NaN hits.
		const used = hits?.totalHits || 0;

		return c.json({
			limit: LIMIT,
			used,
			remaining: Math.max(0, LIMIT - used),
		} satisfies RateLimitResponse);
	} catch (error) {
		writeLog(c, "error", "chat_limit_failed", { error_type: errorType(error) });

		return c.json(
			{ error: "Message limit unavailable", requestId: c.get("requestId") } satisfies ApiError,
			503,
		);
	}
});

app.get("/", (c) =>
	c.json({ status: "ok", service: "db-studio-proxy", endpoints: ["/chat", "/chat/limit"] }),
);

app.get("/favicon.ico", (c) => c.body(null, 204));

export default app;
