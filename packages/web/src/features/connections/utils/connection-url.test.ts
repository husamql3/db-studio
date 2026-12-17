import { dbTypeFromProtocol, tlsRetry } from "@db-studio/shared/types";
import { describe, expect, it } from "vitest";
import {
	buildConnectionUrl,
	type ConnectionFields,
	EMPTY_FIELDS,
	FORM_ENGINES,
} from "./connection-url";

/*
 * Failure modes:
 * - A password with `@`, `#`, `?` or `/` ends the credentials early, so the host, path or query
 *   the server parses is wrong.
 * - The SSL/TLS switch adds nothing, or the parameter or scheme the server does not read.
 * - A file path is percent-encoded, so the server (which reads it unparsed) opens `My%20Data`.
 * - An engine's scheme is one the server does not accept.
 * - Retrying TLS loses credentials, changes the database, or weakens certificate verification.
 * - A certificate or password failure offers an unrelated retry.
 */

const engine = (scheme: string) => {
	const found = FORM_ENGINES.find((e) => e.scheme === scheme);

	if (!found) throw new Error(`The form offers no ${scheme}://`);

	return found;
};

const build = (scheme: string, fields: Partial<ConnectionFields>) =>
	buildConnectionUrl(engine(scheme), { ...EMPTY_FIELDS, ...fields });

describe("retry with SSL", () => {
	it("keeps a pasted assignment's credentials, database and unrelated options", () => {
		const retry = tlsRetry(
			'DATABASE_URL="postgresql://a:p%23ss@h/db?sslmode=disable&application_name=a%2Bb"',
			"SSL connection is required",
		);

		expect(retry?.url).toBe(
			"postgresql://a:p%23ss@h/db?sslmode=verify-full&application_name=a%2Bb",
		);
	});

	it.each([
		[
			"mysql://h/db?ssl-mode=disabled",
			"Connections using insecure transport are prohibited while --require_secure_transport=ON.",
			"mysql://h/db?sslmode=verify-full",
		],
		["redis://h:6380/2", "TLS required", "rediss://h:6380/2"],
		["mssql://h/app", "Server requires encryption", "mssql://h/app?encrypt=true"],
		["mongodb://h/app", "TLS is required", "mongodb://h/app?tls=true"],
		["clickhouse://h/db", "SSL required", "clickhouses://h/db"],
	])("enables TLS for %s", (url, reason, expected) => {
		expect(tlsRetry(url, reason)?.url).toBe(expected);
	});

	it.each([
		["postgres://h/db?sslmode=verify-full", "SSL required"],
		["postgres://h/db?sslmode=verify-ca", "SSL required"],
		["postgres://h/db", "self-signed certificate in certificate chain"],
		["mysql://h/db", "Access denied for user"],
		["rediss://h/2", "TLS required"],
		["sqlite://shop.db", "SSL required"],
	])("does not suggest a misleading retry for %s (%s)", (url, reason) => {
		expect(tlsRetry(url, reason)).toBeUndefined();
	});
});

describe("buildConnectionUrl", () => {
	it("keeps special characters inside the credentials and database", () => {
		const url = build("postgres", {
			host: "db.example.com",
			port: "6543",
			user: "app@corp",
			password: "p@ss#w?rd/1:%",
			database: "my db",
		});

		const parsed = new URL(url);

		expect(parsed.hostname).toBe("db.example.com");
		expect(parsed.port).toBe("6543");
		expect(decodeURIComponent(parsed.username)).toBe("app@corp");
		expect(decodeURIComponent(parsed.password)).toBe("p@ss#w?rd/1:%");
		expect(decodeURIComponent(parsed.pathname.slice(1))).toBe("my db");
		expect(parsed.search).toBe("");
	});

	it.each([
		["postgres", "postgres://u@h/db?sslmode=require"],
		["mysql", "mysql://u@h/db?sslmode=require"],
		["sqlserver", "sqlserver://u@h/db?encrypt=true"],
		["mongodb", "mongodb://u@h/db?tls=true"],
		["redis", "rediss://u@h/db"],
		["clickhouse", "clickhouses://u@h/db"],
	] as const)("turns on %s TLS as the server reads it", (id, expected) => {
		expect(build(id, { host: "h", user: "u", database: "db", tls: true })).toBe(expected);
	});

	it("ignores the TLS flag for an engine without a switch (Oracle)", () => {
		expect(build("oracle", { host: "h", database: "FREEPDB1", tls: true })).toBe(
			"oracle://h/FREEPDB1",
		);
	});

	it("leaves the port to the scheme's default and the host to localhost when empty", () => {
		expect(build("clickhouse", { tls: true })).toBe("clickhouses://localhost");
	});

	it("keeps a password without a username", () => {
		expect(build("redis", { password: "s#cret", database: "0" })).toBe(
			"redis://:s%23cret@localhost/0",
		);
	});

	it.each([
		["sqlite", "/Users/me/My Data/app.db", "sqlite:///Users/me/My Data/app.db"],
		["duckdb", "C:\\data\\sales.duckdb", "duckdb://C:\\data\\sales.duckdb"],
	] as const)("passes a %s file path as typed", (id, file, expected) => {
		expect(build(id, { file: ` ${file} ` })).toBe(expected);
	});

	it("encodes hosted SQLite tokens", () => {
		expect(build("libsql", { host: "db-org.turso.io", token: "a+b/c=" })).toBe(
			"libsql://db-org.turso.io?authToken=a%2Bb%2Fc%3D",
		);
		expect(build("d1", { host: "acct", database: "db-id", token: "t&k" })).toBe(
			"d1://acct/db-id?authToken=t%26k",
		);
		expect(build("d1", { host: "acct", database: "db-id" })).toBe("d1://acct/db-id");
	});

	it.each(FORM_ENGINES.map((e) => [e.scheme, e] as const))(
		"builds %s URLs and templates with schemes the server accepts",
		(_id, e) => {
			const urls = [
				e.example,
				buildConnectionUrl(e, { ...EMPTY_FIELDS, host: "h", file: "/a.db" }),
				buildConnectionUrl(e, { ...EMPTY_FIELDS, host: "h", file: "/a.db", tls: true }),
			];

			for (const url of urls) {
				expect(dbTypeFromProtocol(url.split("://")[0] ?? "")).toBeDefined();
			}
		},
	);
});
