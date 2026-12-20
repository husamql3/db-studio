/**
 * Connection URLs are pasted from `.env` files and Prisma schemas, not typed. Ways reading one
 * can fail:
 *
 * 1. A `.env` line (`DATABASE_URL="..."`, `export DATABASE_URL='...'`) keeps its prefix or
 *    quotes, so a working URL is refused as "not a valid URL".
 * 2. Quotes are stripped when they do not match, or a quote inside the password is stripped.
 * 3. A query parameter (`?sslmode=require`) is mistaken for a `NAME=` assignment.
 * 4. Prisma's `file:` URL is refused, or `file:///abs` keeps a slash and opens another path.
 * 5. `~/` resolves against the working directory, opening `./~/app.db`.
 * 6. `sqlite://` with no path resolves to the working directory and passes the file check.
 * 7. `:memory:` or an absolute path is rewritten.
 * 8. A relative SQLite or DuckDB path is kept as given, so a saved connection opens another file
 *    (or none) when the CLI starts from a different directory.
 * 9. A `#`, `?` or `/` typed in a password ends the credentials early: the URL is refused, or
 *    (`ada:12#34@db`) it opens host `ada` on port 12.
 * 10. The driver gets the URL as typed, so pg or MongoDB still cuts the password at the `#`.
 * 11. A password already percent-encoded (`p%23ss`) is encoded again and sent as `p%2523ss`.
 * 12. A password holding both `@` and `#` is cut at its own `@`, opening the wrong host.
 * 13. A password holding `:` loses what follows its first `:`.
 * 14. An `@` in the query of a URL with credentials (`application_name=me@laptop`) is taken for
 *     the end of the credentials, moving the host.
 * 15. An `@` in a SQLite or DuckDB path is taken for credentials.
 */
import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { normalizeConnectionUrl, parseConnectionUrl } from "@/connection-url.js";

const cwd = "/work/app";
const normalize = (url: string) => normalizeConnectionUrl(url, cwd);

describe("pasted .env lines", () => {
	it("drops a NAME= prefix and its double quotes", () => {
		const parsed = parseConnectionUrl(
			normalize('DATABASE_URL="postgres://ada:s3cret@db:5433/shop"'),
		);

		expect(parsed).toMatchObject({
			dbType: "pg",
			host: "db",
			port: 5433,
			user: "ada",
			password: "s3cret",
			database: "shop",
		});
	});

	it("drops `export` and single quotes, keeping the query", () => {
		expect(normalize("  export DATABASE_URL = 'postgres://db/shop?sslmode=require'  ")).toBe(
			"postgres://db/shop?sslmode=require",
		);
	});

	it("keeps a quote inside the URL and a query that looks like an assignment", () => {
		expect(normalize(`"mysql://root:it's@localhost/app"`)).toBe(
			"mysql://root:it's@localhost/app",
		);
		expect(normalize("postgres://db/shop?sslmode=require")).toBe(
			"postgres://db/shop?sslmode=require",
		);
	});

	it("leaves mismatched quotes, which are then refused", () => {
		expect(() => parseConnectionUrl(normalize(`"postgres://db/shop'`))).toThrow(
			"The connection URL is not a valid URL",
		);
	});
});

describe("Prisma file: URLs", () => {
	it.each([
		["DATABASE_URL=file:./dev.db", "/work/app/dev.db"],
		['DATABASE_URL="file:dev.db"', "/work/app/dev.db"],
		["file:../data/dev.db", "/work/data/dev.db"],
		["file:/var/db/dev.db", "/var/db/dev.db"],
		["file:///var/db/dev.db", "/var/db/dev.db"],
	])("%s opens %s", (pasted, file) => {
		const parsed = parseConnectionUrl(normalize(pasted));

		expect(parsed.dbType).toBe("sqlite");
		expect(parsed.file).toBe(file);
	});
});

describe("file engine paths", () => {
	it("expands ~/ to the home directory", () => {
		expect(parseConnectionUrl(normalize("sqlite://~/app.db")).file).toBe(
			join(homedir(), "app.db"),
		);
		expect(parseConnectionUrl(normalize("duckdb://~/data/x.duckdb")).file).toBe(
			join(homedir(), "data/x.duckdb"),
		);
	});

	it("resolves a relative path against the working directory", () => {
		expect(normalize("sqlite://./data/app.db")).toBe("sqlite:///work/app/data/app.db");
		expect(normalize("duckdb://warehouse.duckdb")).toBe("duckdb:///work/app/warehouse.duckdb");
	});

	it("keeps :memory: and absolute paths", () => {
		expect(normalize("sqlite://:memory:")).toBe("sqlite://:memory:");
		expect(normalize("duckdb:///srv/x.duckdb")).toBe("duckdb:///srv/x.duckdb");
	});

	it("refuses a URL with no file", () => {
		expect(() => parseConnectionUrl(normalize("sqlite://"))).toThrow(
			"The connection URL names no database file",
		);
		expect(() => parseConnectionUrl(normalize('DATABASE_URL="duckdb://"'))).toThrow(
			"The connection URL names no database file",
		);
	});
});

describe("passwords with URL characters", () => {
	it.each([
		["postgres://ada:p#ss@db.example.com:5433/shop", "p#ss", "p%23ss"],
		["postgres://ada:p?ss@db.example.com:5433/shop", "p?ss", "p%3Fss"],
		["postgres://ada:p/ss@db.example.com:5433/shop", "p/ss", "p%2Fss"],
		["postgres://ada:12#34@db.example.com:5433/shop", "12#34", "12%2334"],
		["postgres://ada:p@ss#1@db.example.com:5433/shop", "p@ss#1", "p%40ss%231"],
		["postgres://ada:pa:ss#1@db.example.com:5433/shop", "pa:ss#1", "pa%3Ass%231"],
	])("%s opens db.example.com with its password", (url, password, encoded) => {
		const driverUrl = `postgres://ada:${encoded}@db.example.com:5433/shop`;

		expect(parseConnectionUrl(url)).toMatchObject({
			host: "db.example.com",
			port: 5433,
			user: "ada",
			password,
			database: "shop",
			driverUrl,
		});
		expect(normalize(url)).toBe(driverUrl);
	});

	it("reads a Redis password with no user", () => {
		expect(parseConnectionUrl("redis://:p#ss@localhost:6379/2")).toMatchObject({
			host: "localhost",
			user: "",
			password: "p#ss",
			database: "2",
		});
	});

	it("leaves a password that is already percent-encoded", () => {
		const url = "postgres://ada:p%23ss@db/shop";

		expect(normalize(url)).toBe(url);
		expect(parseConnectionUrl(url)).toMatchObject({
			host: "db",
			password: "p#ss",
			driverUrl: url,
		});
	});

	it.each([
		["postgres://ada:s3cret@db/shop?application_name=me@laptop", "s3cret"],
		["postgres://db/shop?application_name=me@laptop", ""],
	])("keeps an @ in the query of %s", (url, password) => {
		const parsed = parseConnectionUrl(url);

		expect(normalize(url)).toBe(url);
		expect(parsed).toMatchObject({ host: "db", password, database: "shop" });
		expect(parsed.params.get("application_name")).toBe("me@laptop");
	});

	it("keeps an @ in a file path", () => {
		expect(normalize("sqlite:///srv/@team/app.db")).toBe("sqlite:///srv/@team/app.db");
		expect(parseConnectionUrl("sqlite:///srv/@team/app.db").file).toBe("/srv/@team/app.db");
	});
});
