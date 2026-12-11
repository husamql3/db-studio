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
