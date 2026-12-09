/**
 * Where the app lands after connecting, against a production build and two scratch SQLite files:
 * one with tables, one without.
 *
 * Failure modes it covers:
 * - connecting to a database with tables leaves the user on a blank `/` instead of its first
 *   table's grid;
 * - `/table` without a table stays blank instead of opening the first table;
 * - a database with no tables shows a blank page instead of ways to start (create a table, open
 *   the query runner);
 * - creating a table from that page leaves the user on the blank page instead of the new table.
 *
 *   bun run --cwd packages/server prepack   # builds web and server into dist/
 *   bunx tsx packages/server/e2e/first-table.ts
 *
 * Nothing outside a temporary directory is touched. Screenshots and summary.json go to
 * e2e/artifacts/first-table/; summary.json is identical across runs.
 */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import type { Page } from "playwright-core";
import {
	ARTIFACTS_DIR,
	checks,
	type Json,
	launchBrowser,
	startCli,
	writeArtifact,
} from "./lib.js";

const dir = await mkdtemp(join(tmpdir(), "db-studio-first-table-"));

const seed = async (file: string, statements: string[]) => {
	const client = createClient({ url: `file:${join(dir, file)}` });
	await client.batch(statements, "write");
	client.close();
};

await seed("shop.sqlite", [
	"CREATE TABLE orders (id INTEGER PRIMARY KEY, total REAL)",
	"CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT)",
	"INSERT INTO customers (name) VALUES ('Ada'), ('Grace')",
	"INSERT INTO orders (total) VALUES (9.5)",
]);

// A real SQLite file with no tables left in it.
await seed("empty.sqlite", ["CREATE TABLE scratch (id INTEGER)", "DROP TABLE scratch"]);

await writeFile(join(dir, "empty.env"), "");

const { child: server, base: BASE } = await startCli({
	args: ["-e", "empty.env"],
	cwd: dir,
	env: { DATABASE_URL: undefined, DB_STUDIO_CONFIG_DIR: join(dir, "config") },
	readyPath: "/api/connections",
});

const browser = await launchBrowser();
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });

// tsx wraps named functions in `__name(...)`, which the page does not define.
await context.addInitScript("globalThis.__name = (fn) => fn;");

const page = await context.newPage();
const { report, finish } = checks();
const summary: { [key: string]: Json } = {};

const shot = (name: string) =>
	page.screenshot({ path: join(ARTIFACTS_DIR, "first-table", `${name}.png`) });

const pathname = () => decodeURIComponent(new URL(page.url()).pathname);

/** Waits up to 5s for the path to become `expected`; the check fails, the script goes on. */
const expectPath = async (name: string, expected: string) => {
	await page
		.waitForURL((url) => url.pathname === expected, { timeout: 5_000 })
		.catch(() => {});
	report(name, pathname() === expected ? undefined : `on ${pathname()}`);

	return pathname();
};

const connect = async (file: string, firstLink: string) => {
	await page.goto(`${BASE}/connect`);
	const urlField = page.getByRole("textbox", { name: "Connection URL" });
	await urlField.fill(`sqlite://${join(dir, file)}`);
	await urlField.press("Enter");
	await page.getByText(firstLink, { exact: true }).first().waitFor();
};

const visible = (locator: ReturnType<Page["getByText"]>) =>
	locator
		.first()
		.waitFor({ timeout: 5_000 })
		.then(
			() => true,
			() => false,
		);

try {
	// A database with tables opens its first table, as the sidebar lists it.
	await connect("shop.sqlite", "customers");
	const seeded = await expectPath("connect opens the first table", "/table/customers");

	const gridShowsRows = await visible(
		page.locator("tbody tr[data-index] td", { hasText: "Ada" }),
	);

	report("the first table's rows show", gridShowsRows ? undefined : "no Ada row");
	summary.seeded = { path: seeded, gridShowsRows };
	await shot("1-seeded");

	await page.goto(`${BASE}/table`);
	summary.tableIndex = {
		path: await expectPath("/table opens the first table", "/table/customers"),
	};

	// A database without tables offers its first steps.
	await connect("empty.sqlite", "No tables available");
	await page.waitForTimeout(500);
	const createButton = page.getByRole("button", { name: "Create table", exact: true });
	const runnerLink = page.getByRole("link", { name: "Open Query Runner" });

	const empty = {
		path: pathname(),
		createTable: await visible(createButton),
		queryRunner: await visible(runnerLink),
	};

	summary.empty = empty;
	report("empty database shows Create table", empty.createTable ? undefined : "missing");
	report("empty database shows Open Query Runner", empty.queryRunner ? undefined : "missing");
	await shot("2-empty");

	if (empty.queryRunner) {
		await runnerLink.click();
		summary.runner = {
			path: await expectPath("Open Query Runner goes to the runner", "/runner"),
		};
		await page.goto(`${BASE}/`);
	}

	if (empty.createTable) {
		await createButton.click();
		await page.getByLabel("Table Name").fill("projects");
		await page.getByPlaceholder("column_name").first().fill("id");
		await page.getByRole("combobox").first().click();
		await page.getByPlaceholder("Search type...").fill("integer");
		await page.keyboard.press("Enter");
		await page.getByRole("button", { name: "Save", exact: true }).click();
		const created = await expectPath("creating a table opens it", "/table/projects");
		await page.getByRole("link", { name: "projects" }).waitFor();
		summary.created = { path: created };
		await shot("3-created");
	}
} catch (error) {
	report("script", error instanceof Error ? error.message : String(error));
	await shot("error").catch(() => {});
} finally {
	await writeArtifact("first-table/summary.json", summary);
	await browser.close();
	server.kill("SIGTERM");
	await rm(dir, { recursive: true, force: true });
}

finish(join(ARTIFACTS_DIR, "first-table", "summary.json"));
