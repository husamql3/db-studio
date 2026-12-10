import { LIMIT } from "@db-studio/shared/constants";
import { AI_PROVIDER_OPTIONS } from "@db-studio/shared/types";
import { Elysia } from "elysia";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleError } from "@/middlewares/error-handler.js";
import { chatRoutes } from "@/routes/chat/chat.routes.js";

// includeSchema stays false: these tests cover what reaches the proxy, not the database.
const requestBody = {
	provider: "gemini",
	model: "gemini-3-flash-preview",
	messages: [{ id: "message-1", role: "user", content: "Hello" }],
	data: { db: "example", includeSchema: false },
};

describe("Chat routes", () => {
	const app = new Elysia({ prefix: "/api/pg" })
		.onError(({ error, request }) => handleError(error, request))
		.use(chatRoutes("https://proxy.test"));

	beforeEach(() => {
		vi.stubGlobal(
			"fetch",
			vi.fn(() =>
				Promise.resolve(
					new Response("data: done\n\n", {
						status: 200,
						headers: { "Content-Type": "text/event-stream" },
					}),
				),
			),
		);
	});

	it("forwards a Gemini BYOK header without putting the key in the body", async () => {
		const response = await app.handle(
			new Request(new URL("/api/pg/chat", "http://localhost"), {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"x-byok-gemini": "personal-secret",
				},
				body: JSON.stringify(requestBody),
			}),
		);

		expect(response.status).toBe(200);
		const [url, init] = vi.mocked(fetch).mock.calls[0];
		expect(String(url)).toBe("https://proxy.test/chat");
		expect(new Headers(init?.headers).get("x-byok-gemini")).toBe("personal-secret");
		expect(String(init?.body)).not.toContain("personal-secret");
	});

	it("defaults the model to the selected provider's first model", async () => {
		const response = await app.handle(
			new Request(new URL("/api/pg/chat", "http://localhost"), {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					provider: "openai",
					messages: [{ id: "message-1", role: "user", content: "Hello" }],
					data: { db: "example", includeSchema: false },
				}),
			}),
		);

		expect(response.status).toBe(200);
		const [, init] = vi.mocked(fetch).mock.calls[0];
		// A fixed Gemini default here would be rejected by the proxy with a 400.
		const openai = AI_PROVIDER_OPTIONS.find((option) => option.id === "openai");
		expect(JSON.parse(String(init?.body)).model).toBe(openai?.models[0].id);
	});

	it("reports hosted quota as unavailable when the proxy limit check fails", async () => {
		vi.mocked(fetch).mockRejectedValueOnce(new Error("proxy unavailable"));

		const response = await app.handle(
			new Request(new URL("/api/pg/chat/limit", "http://localhost")),
		);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ limit: LIMIT, used: LIMIT, remaining: 0 });
	});

	// The proxy's rate limiter answered 429 in plain text, and reading it as JSON turned the
	// exhausted quota into a 500.
	it.each([
		["plain text", "Too many requests"],
		["JSON", JSON.stringify({ error: "Too many requests" })],
	])("answers 429 when the proxy refuses with a %s quota error", async (_, proxyBody) => {
		vi.mocked(fetch).mockResolvedValueOnce(new Response(proxyBody, { status: 429 }));

		const response = await app.handle(
			new Request(new URL("/api/pg/chat", "http://localhost"), {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(requestBody),
			}),
		);

		expect(response.status).toBe(429);
		expect(await response.json()).toMatchObject({ error: expect.any(String) });
	});
});
