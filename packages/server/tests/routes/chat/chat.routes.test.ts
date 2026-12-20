import { LIMIT } from "@db-studio/shared/constants";
import { AI_PROVIDER_OPTIONS } from "@db-studio/shared/types";
import { Elysia } from "elysia";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleError } from "@/middlewares/error-handler.js";
import { chatRoutes } from "@/routes/chat/chat.routes.js";

// Stands in for the request's connection: a database without tables. The prompt built from it
// is what these tests check.
vi.mock("@/adapters/adapter.registry.js", () => ({
	requestAdapter: () => ({
		connection: { dbType: "pg" },
		adapter: { getTablesList: async () => [], getTableColumns: async () => [] },
	}),
}));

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

	const getLimit = () =>
		app.handle(new Request(new URL("/api/pg/chat/limit", "http://localhost")));

	it("answers the proxy's quota in a data envelope", async () => {
		const quota = { limit: LIMIT, used: 3, remaining: LIMIT - 3 };
		vi.mocked(fetch).mockResolvedValueOnce(Response.json(quota));

		const response = await getLimit();

		// 200, not 5xx: an offline proxy is expected and must not reach Sentry as a server error.
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ data: quota });
	});

	// A failed limit check answered 200 with a made-up quota of zero messages left, so the
	// assistant reported an exhausted quota instead of an unavailable one; a body that was not a
	// quota went to the browser as is.
	it.each([
		["is unreachable", () => Promise.reject(new Error("proxy unavailable"))],
		[
			"fails",
			() =>
				Promise.resolve(
					Response.json({ error: "Message limit unavailable" }, { status: 503 }),
				),
		],
		[
			"answers something that is not a quota",
			() => Promise.resolve(Response.json({ status: "ok" })),
		],
	])("answers 503 when the proxy %s", async (_, proxy) => {
		vi.mocked(fetch).mockImplementationOnce(proxy);

		const response = await getLimit();

		expect(response.status).toBe(503);
		expect(await response.json()).toMatchObject({ error: "Message limit unavailable" });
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

	it.each([
		[true, true],
		[false, false],
	])(
		"with includeSchema %s, names the open table to the proxy: %s",
		async (includeSchema, named) => {
			await app.handle(
				new Request(new URL("/api/pg/chat", "http://localhost"), {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						...requestBody,
						data: {
							db: "example",
							includeSchema,
							activeTable: "payroll",
							activeSchema: "hr",
							activeFilterColumns: ["salary"],
						},
					}),
				}),
			);

			const { systemPrompt } = JSON.parse(String(vi.mocked(fetch).mock.calls[0]?.[1]?.body));
			expect(systemPrompt.includes("hr.payroll")).toBe(named);
			expect(systemPrompt.includes("salary")).toBe(named);
		},
	);
});
