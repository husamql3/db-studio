import sql from "mssql";
import { DatabaseError } from "pg";
import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { z } from "zod";
import { createServer } from "@/app.js";
import { loadDriver } from "@/drivers.js";
import { HTTPException } from "@/http-exception.js";

// The real app, so errors reach the handler inside the request context it reads.
const createApp = () => createServer().app;

describe("Error Handler Middleware", () => {
	let app: ReturnType<typeof createApp>;

	// A PostgreSQL error only exists once a connection has loaded pg.
	beforeAll(() => loadDriver("pg"));

	beforeEach(() => {
		app = createApp();
	});

	describe("ZodError handling", () => {
		it("should surface the first issue message with a 400", async () => {
			const schema = z.object({ name: z.string().min(1, "Name is required") });

			app.get("/test", () => {
				schema.parse({ name: "" });
			});

			const res = await app.handle(new Request(new URL("/test", "http://localhost")));

			expect(res.status).toBe(400);
			const json = await res.json();
			expect(json.error).toBe("Validation error");
			expect(json.details).toBe("Name is required");
		});
	});

	describe("Database errors under /:dbType are classified by that engine's adapter", () => {
		it.each([
			[new sql.ConnectionError("Failed to connect to db:1433 in 15000ms", "ETIMEOUT"), 503],
			[
				new sql.RequestError("Timeout: Request failed to complete in 15000ms", "ETIMEOUT"),
				500,
			],
		])("returns the correct status for an unwrapped MSSQL %s", async (error, status) => {
			app.get("/api/mssql/test", () => {
				throw error;
			});

			const res = await app.handle(new Request("http://localhost/api/mssql/test"));

			expect(res.status).toBe(status);
		});

		it("should return 503 for ECONNREFUSED error", async () => {
			app.get("/api/pg/test", () => {
				throw new Error("connect ECONNREFUSED 127.0.0.1:5432");
			});

			const res = await app.handle(new Request(new URL("/api/pg/test", "http://localhost")));

			expect(res.status).toBe(503);
			const json = await res.json();
			expect(json.error).toContain("ECONNREFUSED");
		});

		it("should return 503 for DatabaseError with connection exception code", async () => {
			app.get("/api/pg/test", () => {
				const dbError = new DatabaseError("Connection error", 0, "error");
				dbError.code = "08000"; // Connection exception class
				throw dbError;
			});

			const res = await app.handle(new Request(new URL("/api/pg/test", "http://localhost")));

			expect(res.status).toBe(503);
			const json = await res.json();
			expect(json.error).toBe("Connection error");
		});

		it("should return 500, not 503, for a non-connection DatabaseError", async () => {
			app.get("/api/pg/test", () => {
				const dbError = new DatabaseError("syntax error at or near", 0, "error");
				dbError.code = "42601";
				throw dbError;
			});

			const res = await app.handle(new Request(new URL("/api/pg/test", "http://localhost")));

			expect(res.status).toBe(500);
			const json = await res.json();
			expect(json.error).toContain("syntax error");
		});
	});

	// A driver message can carry the connection's credentials (the libSQL client's https URL with
	// its authToken). With a connection open, the engine's classifier answered it unredacted.
	describe("Credentials in error messages", () => {
		const TOKEN_MESSAGE =
			"SERVER_ERROR: https://my-db-org.turso.io/v2/pipeline?authToken=eyJhbGci.secret failed";

		it.each([
			["a driver error the engine classifies", new Error(TOKEN_MESSAGE)],
			[
				"an HTTPException built from a driver error",
				new HTTPException(503, { message: TOKEN_MESSAGE }),
			],
		])("redacts them from %s", async (_, error) => {
			app.get("/api/sqlite/test", () => {
				throw error;
			});

			const res = await app.handle(new Request("http://localhost/api/sqlite/test"));
			const { error: message } = await res.json();

			expect(message).not.toContain("eyJhbGci.secret");
			expect(message).toContain("authToken=[redacted]");
		});
	});

	describe("Error logging", () => {
		/** Errors are logged as one structured JSON line on stderr, not via console.error. */
		const captureStderr = () => {
			const lines: string[] = [];

			const spy = vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
				lines.push(String(chunk));

				return true;
			});

			return { lines, restore: () => spy.mockRestore() };
		};

		const findLog = (lines: string[], event: string) =>
			lines
				.map((line) => {
					try {
						return JSON.parse(line) as Record<string, unknown>;
					} catch {
						return undefined;
					}
				})
				.find((entry) => entry?.event === event);

		it("should log errors as structured stderr output", async () => {
			const stderr = captureStderr();

			app.get("/test", () => {
				throw new Error("Test error for logging");
			});

			await app.handle(new Request(new URL("/test", "http://localhost")));
			stderr.restore();

			const entry = findLog(stderr.lines, "request_failed");
			expect(entry).toBeDefined();
			expect(entry).toMatchObject({
				level: "error",
				operation: "get_other",
				error_type: "Error",
			});
			expect(typeof entry?.timestamp).toBe("string");
		});

		it("should log HTTPException with its error type", async () => {
			const stderr = captureStderr();

			app.get("/test", () => {
				throw new HTTPException(404, { message: "Not found" });
			});

			await app.handle(new Request(new URL("/test", "http://localhost")));
			stderr.restore();

			expect(findLog(stderr.lines, "request_failed")).toMatchObject({
				level: "warn",
				status: 404,
				error_type: "HTTPException",
			});
		});

		it("should not leak the error message into the log line", async () => {
			const stderr = captureStderr();

			app.get("/test", () => {
				throw new Error("connection to user@secret-host failed");
			});

			await app.handle(new Request(new URL("/test", "http://localhost")));
			stderr.restore();

			expect(stderr.lines.join("")).not.toContain("secret-host");
		});
	});
});
