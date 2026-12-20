import { dbTypeFromProtocol } from "@db-studio/shared/types";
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
 */

const engine = (scheme: string) => {
	const found = FORM_ENGINES.find((e) => e.scheme === scheme);

	if (!found) throw new Error(`The form offers no ${scheme}://`);

	return found;
};

const build = (scheme: string, fields: Partial<ConnectionFields>) =>
	buildConnectionUrl(engine(scheme), { ...EMPTY_FIELDS, ...fields });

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
