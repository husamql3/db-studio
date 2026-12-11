import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { requestReporter } from "@/lib/sentry";
import { fakeServer } from "../../../tests/api";
import { api, watchRequests } from "./client";
import { getTables } from "./tables";

const sentry = { addBreadcrumb: vi.fn(), captureException: vi.fn() };

watchRequests(requestReporter(sentry));

describe("API error reporting", () => {
	beforeEach(() => vi.clearAllMocks());

	it("does not duplicate server errors in the browser project", async () => {
		api.defaults.adapter = async (config) => {
			throw new AxiosError(
				"Request failed",
				"ERR_BAD_RESPONSE",
				config as InternalAxiosRequestConfig,
				undefined,
				{
					config: config as InternalAxiosRequestConfig,
					data: { error: "Database connection failed" },
					headers: {},
					status: 503,
					statusText: "Service Unavailable",
				},
			);
		};

		await expect(api.get("/pg/tables")).rejects.toMatchObject({
			message: "Database connection failed",
			status: 503,
		});
		expect(sentry.captureException).not.toHaveBeenCalled();
	});

	it("records API breadcrumbs without database or table identifiers", async () => {
		api.defaults.adapter = async (config) => ({
			config: config as InternalAxiosRequestConfig,
			data: {},
			headers: {},
			status: 200,
			statusText: "OK",
		});

		await api.get("/pg/tables/customer_secrets?db=private_database");

		expect(sentry.addBreadcrumb).toHaveBeenCalledWith({
			category: "db_studio.http",
			data: { operation: "get_tables", method: "GET", request_id: expect.any(String) },
			level: "info",
		});
		expect(JSON.stringify(sentry.addBreadcrumb.mock.calls)).not.toContain("customer_secrets");
		expect(JSON.stringify(sentry.addBreadcrumb.mock.calls)).not.toContain("private_database");
	});

	it("reports a network failure that never reached the server", async () => {
		api.defaults.adapter = async (config) => {
			throw new AxiosError(
				"connect ECONNREFUSED private-host",
				"ERR_NETWORK",
				config as InternalAxiosRequestConfig,
			);
		};

		await expect(api.get("/pg/tables/customer_secrets?db=private_database")).rejects.toThrow();

		expect(sentry.captureException).toHaveBeenCalledOnce();
		const [error, context] = sentry.captureException.mock.calls[0];
		expect(error).toMatchObject({
			name: "AxiosError",
			message: "get_tables did not reach the server (ERR_NETWORK)",
		});
		expect(error.stack).not.toContain("private-host");
		expect(context).toEqual({
			tags: {
				source: "client",
				error_kind: "network",
				operation: "get_tables",
				error_code: "ERR_NETWORK",
				request_id: expect.any(String),
			},
			fingerprint: ["network", "get_tables", "ERR_NETWORK"],
		});
		expect(JSON.stringify(context)).not.toContain("private-host");
		expect(JSON.stringify(context)).not.toContain("customer_secrets");
	});

	it("reads the server's error from a blob response body", async () => {
		api.defaults.adapter = async (config) => {
			throw new AxiosError(
				"Request failed",
				"ERR_BAD_RESPONSE",
				config as InternalAxiosRequestConfig,
				undefined,
				{
					config: config as InternalAxiosRequestConfig,
					data: new Blob(
						[JSON.stringify({ error: "Table not found", details: 'No table "ghost"' })],
						{ type: "application/json" },
					),
					headers: {},
					status: 404,
					statusText: "Not Found",
				},
			);
		};

		await expect(
			api.get("/pg/tables/ghost/export", { responseType: "blob" }),
		).rejects.toMatchObject({
			message: "Table not found",
			details: 'No table "ghost"',
			status: 404,
		});
	});
});

describe("Engine requests", () => {
	it("name the selected database, or an empty one before any is selected", async () => {
		const sent = fakeServer({ "GET /tables": { data: { data: [] } } });

		await getTables("shop");
		await getTables(null);

		expect(sent.map((request) => request.params)).toEqual([{ db: "shop" }, { db: "" }]);
	});
});
