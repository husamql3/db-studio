import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer } from "@/app.js";
import { resolveConfig } from "@/config.js";
import { openSqliteApp } from "../sqlite-app.js";

/** The app as the CLI builds it from these environment variables. */
const appWith = (env: Record<string, string>) => createServer(resolveConfig({}, env, {})).app;

describe("createServer", () => {
	let server: Awaited<ReturnType<typeof openSqliteApp>>;

	beforeAll(async () => {
		server = await openSqliteApp();
	});

	afterAll(() => server.close());

	describe("Database type validation middleware", () => {
		it("should reject an unsupported database type with a 400 error payload", async () => {
			const res = await server.app.handle(
				new Request(new URL("/api/invalid/tables?db=x", "http://localhost")),
			);

			const json = await res.json();

			expect(res.status).toBe(400);
			expect(json).toHaveProperty("error");
		});

		it("should not treat SPA client routes as a database type (db-studio#214)", async () => {
			// A browser refresh on a client route like /table/:name must NOT be
			// interpreted as a /:dbType API request. Pre-fix this returned 400
			// "Invalid database type: table"; now it falls through to the SPA.
			const res = await server.app.handle(
				new Request(new URL("/table/users", "http://localhost"), {
					headers: { Accept: "text/html" },
				}),
			);

			// Under test the web build is not mounted, so a path outside every API route is a 404,
			// where one taken for a database type would answer 400.
			expect(res.status).toBe(404);
			expect(await res.json()).toMatchObject({ error: "Not found" });
		});
	});

	describe("CORS middleware", () => {
		it("should NOT emit a wildcard Access-Control-Allow-Origin for a same-origin/no-origin request", async () => {
			const res = await server.app.handle(
				new Request(new URL("/api/databases", "http://localhost")),
			);

			// Same-origin default: no allowlist configured means no allow-origin
			// header is reflected. A cross-origin caller therefore gets no CORS
			// grant (prevents drive-by-localhost).
			expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
		});

		it("should NOT emit an Access-Control-Allow-Origin for a disallowed cross-origin request", async () => {
			const res = await server.app.handle(
				new Request(new URL("/api/databases", "http://localhost"), {
					headers: { Origin: "https://evil.example" },
				}),
			);

			expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
		});

		it("should advertise allowed methods on a CORS preflight", async () => {
			const res = await server.app.handle(
				new Request(new URL("/api/databases", "http://localhost"), {
					method: "OPTIONS",
					headers: {
						Origin: "https://web.db-studio.localhost",
						"Access-Control-Request-Method": "PUT",
					},
				}),
			);

			const methods = res.headers.get("Access-Control-Allow-Methods");
			expect(methods).toContain("GET");
			expect(methods).toContain("POST");
			expect(methods).toContain("PUT");
			expect(methods).toContain("PATCH");
			expect(methods).toContain("DELETE");
			expect(methods).toContain("OPTIONS");
		});

		it("should advertise allowed headers on a CORS preflight", async () => {
			const res = await server.app.handle(
				new Request(new URL("/api/chat", "http://localhost"), {
					method: "OPTIONS",
					headers: {
						Origin: "https://web.db-studio.localhost",
						"Access-Control-Request-Method": "POST",
						"Access-Control-Request-Headers": "content-type,x-byok-anthropic",
					},
				}),
			);

			const headers = res.headers.get("Access-Control-Allow-Headers");
			expect(headers).toContain("Content-Type");
			expect(headers?.toLowerCase()).toContain("x-byok-anthropic");
		});

		it("should allow localhost and *.localhost origins with ALLOW_LOOPBACK_ORIGINS=1", async () => {
			const app = appWith({ ALLOW_LOOPBACK_ORIGINS: "1" });

			const allowedOrigin = async (origin: string) =>
				(
					await app.handle(
						new Request(new URL("/api/databases", "http://localhost"), {
							headers: { Origin: origin },
						}),
					)
				).headers.get("Access-Control-Allow-Origin");

			expect(await allowedOrigin("https://web.db-studio.localhost")).toBe(
				"https://web.db-studio.localhost",
			);
			expect(await allowedOrigin("http://localhost:3000")).toBe("http://localhost:3000");
			expect(await allowedOrigin("http://127.0.0.1:5173")).toBe("http://127.0.0.1:5173");
			// The IPv6 loopback was refused, so a dev web app opened at [::1] could not reach the API.
			expect(await allowedOrigin("http://[::1]:5173")).toBe("http://[::1]:5173");
			expect(await allowedOrigin("https://evil.example")).toBeNull();
		});

		it("should allow origins configured in ALLOWED_ORIGINS", async () => {
			const res = await appWith({
				ALLOWED_ORIGINS: "https://custom.dbstudio.sh, https://admin.dbstudio.sh",
			}).handle(
				new Request(new URL("/api/databases", "http://localhost"), {
					headers: { Origin: "https://admin.dbstudio.sh" },
				}),
			);

			expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://admin.dbstudio.sh");
		});

		// The web app names a table export's download from it.
		it("should let an allowed origin read Content-Disposition", async () => {
			const res = await appWith({ ALLOWED_ORIGINS: "https://custom.dbstudio.sh" }).handle(
				new Request(new URL("/api/databases", "http://localhost"), {
					headers: { Origin: "https://custom.dbstudio.sh" },
				}),
			);

			expect(res.headers.get("Access-Control-Expose-Headers")?.toLowerCase()).toContain(
				"content-disposition",
			);
		});
	});
	describe("Host check middleware", () => {
		const statusFor = async (host: string, env: Record<string, string> = {}) => {
			const res = await appWith(env).handle(
				new Request(new URL("/api/databases", `http://${host}`)),
			);

			return res.status;
		};

		it.each([
			"localhost",
			"localhost:3333",
			"127.0.0.1:3333",
			"[::1]:3333",
			"web.db-studio.localhost",
		])("should allow %s", async (host) => {
			expect(await statusFor(host)).not.toBe(403);
		});

		it.each(["evil.example", "localhost.evil.example", "127.0.0.1.evil.example"])(
			"should reject %s with a 403",
			async (host) => {
				expect(await statusFor(host)).toBe(403);
			},
		);

		it("should allow only the hosts listed in ALLOWED_HOSTS", async () => {
			const env = { ALLOWED_HOSTS: "a.lan, 10.0.0.5 ,[fd00::1]" };
			expect(await statusFor("a.lan:3333", env)).not.toBe(403);
			expect(await statusFor("10.0.0.5", env)).not.toBe(403);
			expect(await statusFor("[fd00::1]:3333", env)).not.toBe(403);
			expect(await statusFor("b.lan", env)).toBe(403);
		});

		it("should not treat * in ALLOWED_HOSTS as a wildcard", async () => {
			expect(await statusFor("evil.example", { ALLOWED_HOSTS: "*" })).toBe(403);
		});
	});

	describe("Basic auth (GHSA-q37f-25p8-xvjj)", () => {
		const statusWith = async (
			authorization?: string,
			env: Record<string, string> = { DB_STUDIO_PASSWORD: "s3cret:pass" },
		) => {
			const res = await appWith(env).handle(
				new Request(new URL("/api/databases", "http://localhost"), {
					headers: authorization ? { authorization } : {},
				}),
			);

			return res;
		};

		const basic = (user: string, password: string) =>
			`Basic ${Buffer.from(`${user}:${password}`).toString("base64")}`;

		it("should ask for credentials when a password is set, even with Host: localhost", async () => {
			const res = await statusWith();
			expect(res.status).toBe(401);
			expect(res.headers.get("www-authenticate")).toMatch(/^Basic /);
		});

		it.each([
			["a wrong password", basic("admin", "wrong")],
			["the password as the username", basic("s3cret:pass", "")],
			["a non-Basic scheme", "Bearer s3cret:pass"],
			["no colon", `Basic ${Buffer.from("s3cret:pass".replace(":", "")).toString("base64")}`],
		])("should refuse %s", async (_, authorization) => {
			expect((await statusWith(authorization)).status).toBe(401);
		});

		it("should accept the password with any username, including one containing no colon", async () => {
			expect((await statusWith(basic("anyone", "s3cret:pass"))).status).not.toBe(401);
			expect((await statusWith(basic("", "s3cret:pass"))).status).not.toBe(401);
		});

		it("should not ask for credentials without a password", async () => {
			expect((await statusWith(undefined, {})).status).not.toBe(401);
		});
	});

	describe("Cross-site request guard (GHSA-vw88-9x6f-fcp5)", () => {
		const statusFor = async (path: string, headers: Record<string, string>) =>
			(await server.app.handle(new Request(new URL(path, "http://localhost"), { headers })))
				.status;

		it.each(["cross-site", "same-site"])(
			"should refuse an API GET a page on another site sends (%s)",
			async (site) => {
				expect(
					await statusFor("/api/sqlite/tables/users/data?db=main", {
						"sec-fetch-site": site,
						origin: "https://evil.example",
					}),
				).toBe(403);
				expect(await statusFor("/api/databases", { "sec-fetch-site": site })).toBe(403);
			},
		);

		it.each(["same-origin", "none"])("should allow %s API requests", async (site) => {
			expect(await statusFor("/api/databases", { "sec-fetch-site": site })).not.toBe(403);
		});
	});
});
