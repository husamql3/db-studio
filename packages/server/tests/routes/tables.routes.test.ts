import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openSqliteApp } from "../sqlite-app.js";

describe("Tables Routes", () => {
	let sqlite: Awaited<ReturnType<typeof openSqliteApp>>;

	beforeAll(async () => {
		sqlite = await openSqliteApp();
	});

	afterAll(() => sqlite.close());

	const tableNames = async () => {
		const res = await sqlite.request("/sqlite/tables?db=main");

		return ((await res.json()).data as { tableName: string }[]).map((t) => t.tableName);
	};

	const names = async (query: string) => {
		const res = await sqlite.request(`/sqlite/tables/users/data?db=main&${query}`);
		expect(res.status).toBe(200);

		return ((await res.json()).data.data as { name: string }[]).map((row) => row.name);
	};

	describe("POST /:dbType/tables", () => {
		it("refuses a table without fields", async () => {
			const res = await sqlite.request("/sqlite/tables?db=main", {
				method: "POST",
				body: { tableName: "empty_fields_table", fields: [] },
			});

			expect(res.status).toBe(400);
			expect(await tableNames()).not.toContain("empty_fields_table");
		});

		it("refuses a foreign key with an invalid onDelete action", async () => {
			const res = await sqlite.request("/sqlite/tables?db=main", {
				method: "POST",
				body: {
					tableName: "bad_fk_table",
					fields: [
						{ columnName: "id", columnType: "INTEGER", isPrimaryKey: true },
						{ columnName: "ref_id", columnType: "INTEGER" },
					],
					foreignKeys: [
						{
							columnName: "ref_id",
							referencedTable: "users",
							referencedColumn: "id",
							onUpdate: "CASCADE",
							onDelete: "INVALID_ACTION",
						},
					],
				},
			});

			expect(res.status).toBe(400);
			expect(await tableNames()).not.toContain("bad_fk_table");
		});
	});

	describe("POST /:dbType/tables/:tableName/indexes", () => {
		const indexNames = async () => {
			const res = await sqlite.request("/sqlite/tables/users/indexes?db=main");

			return ((await res.json()).data as { indexName: string }[]).map((i) => i.indexName);
		};

		it("refuses an index method the engine does not offer, and creates no index", async () => {
			const res = await sqlite.request("/sqlite/tables/users/indexes?db=main", {
				method: "POST",
				body: {
					indexName: "users_name_gin",
					columns: ["name"],
					isUnique: false,
					method: "gin",
				},
			});

			expect(res.status).toBe(400);
			expect((await res.json()).error).toBe('Unsupported index method "gin"');
			expect(await indexNames()).not.toContain("users_name_gin");
		});
	});

	describe("GET /:dbType/tables/:tableName/data", () => {
		it.each([
			[
				"a sort direction carrying SQL (GHSA-vw88-9x6f-fcp5)",
				`sort=${encodeURIComponent(JSON.stringify([{ columnName: "id", direction: "ASC, (SELECT 1)" }]))}`,
			],
			[
				"a filter that is not a filter object",
				`filters=${encodeURIComponent(JSON.stringify([{ columnName: "id", operator: "=" }]))}`,
			],
			// MongoDB skipped a filter without a column and answered an unfiltered page.
			[
				"a filter without a column",
				`filters=${encodeURIComponent(JSON.stringify([{ columnName: "", operator: "=", value: "Ada" }]))}`,
			],
			[
				"a sort without a column",
				`sort=${encodeURIComponent(JSON.stringify([{ columnName: "", direction: "asc" }]))}`,
			],
			// Filters that were not JSON answered an unfiltered page, as if the filter had matched every row.
			["filters that are not JSON", "filters=invalid-json"],
			["an invalid direction", "direction=invalid"],
			["an invalid order", "order=invalid"],
			["a limit that is not a number", "limit=abc"],
			["a limit below one", "limit=0"],
		])("refuses %s", async (_, query) => {
			const res = await sqlite.request(`/sqlite/tables/users/data?db=main&${query}`);

			expect(res.status).toBe(400);
		});

		it("reads a sort that is not JSON as one column sorted ascending", async () => {
			expect(await names("sort=name")).toEqual(["Ada", "Linus"]);
		});
	});

	describe("GET /:dbType/tables/:tableName/export", () => {
		// A table name outside Latin-1 cannot go into a header as is, so the export threw.
		it('exports a table whose name is not Latin-1 or holds a "', async () => {
			const tableName = 'müşteri "vip"';

			const created = await sqlite.request("/sqlite/tables?db=main", {
				method: "POST",
				body: {
					tableName,
					fields: [{ columnName: "id", columnType: "INTEGER", isPrimaryKey: true }],
				},
			});

			expect(created.status).toBe(200);

			const added = await sqlite.request("/sqlite/records?db=main", {
				method: "POST",
				body: { tableName, data: { id: 1 } },
			});

			expect(added.status).toBe(200);

			const res = await sqlite.request(
				`/sqlite/tables/${encodeURIComponent(tableName)}/export?db=main&format=csv`,
			);

			expect(res.status).toBe(200);
			expect(res.headers.get("content-disposition")).toBe(
				`attachment; filename="m__teri _vip__export.csv"; filename*=UTF-8''m%C3%BC%C5%9Fteri%20%22vip%22_export.csv`,
			);
		});
	});
});
