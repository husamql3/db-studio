/**
 * Against the bundled app and an isolated sample database:
 * - A malformed URL or a slow server leaves no way forward.
 * - An empty first table strands a user on a blank grid although others have rows.
 * - Save misses the active edit, or silently submits part of an invalid change.
 * - The example for an empty database replaces the user's draft.
 *
 *   bunx tsx e2e/first-result.ts
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import type { Locator } from "playwright-core";
import { ARTIFACTS_DIR, checks, launchBrowser, startCli, writeArtifact } from "./lib.js";

const dir = await mkdtemp(join(tmpdir(), "db-studio-first-result-"));

const { child, base } = await startCli({
	args: ["--no-database-url"],
	env: { DB_STUDIO_CONFIG_DIR: dir },
});

const browser = await launchBrowser();
const page = await browser.newPage();

page.setDefaultTimeout(5000);

const { report, finish } = checks();
const summary: Record<string, string | boolean> = {};
const queries: string[] = [];
let saves = 0;

page.on("request", (request) => {
	if (request.method() === "PATCH") saves++;

	if (request.method() === "POST" && new URL(request.url()).pathname.endsWith("/query")) {
		queries.push(request.postDataJSON().query);
	}
});

const check = (name: string, ok: boolean) => {
	summary[name] = report(name, ok ? undefined : "unexpected result");
};

const visible = (locator: Locator) =>
	locator.waitFor().then(
		() => true,
		() => false,
	);

const button = (name: string) => page.getByRole("button", { name, exact: true });
const cell = (value: string) => page.locator("tbody td").getByText(value, { exact: true });
const editor = page.locator(".monaco-editor .view-lines");
const results = page.getByRole("region", { name: "Query results" });

const saveFrom = async (input: Locator) => {
	await Promise.all([
		page.waitForResponse((r) => r.request().method() === "PATCH" && r.ok()),
		input.press("ControlOrMeta+s"),
	]);
	await input.waitFor({ state: "hidden" });
};

let sample: ReturnType<typeof createClient> | undefined;

try {
	await page.goto(base);
	const url = page.getByLabel("Connection URL");
	const failure = page.locator("#connect-url-hint[role=alert]");

	await url.waitFor();
	await url.fill("localhost:5432/shop");
	await url.press("Enter");
	summary.invalidUrl = await failure.innerText();
	check("missing protocol guidance", summary.invalidUrl.includes("Fields"));

	// Hold only the first request until the elapsed time appears.
	await page.route(
		"**/api/connections",
		async (route) => {
			check("slow connection guidance", await visible(page.getByText(/\(\d+s\).*wake up/)));
			await route.fulfill({ status: 400, json: { error: "Connection refused" } });
		},
		{ times: 1 },
	);
	await url.fill("postgres://127.0.0.1:1/shop");
	await url.press("Enter");
	await failure.waitFor({ timeout: 8000 });
	await button("Try sample database").click();
	await cell("Amara Okafor").waitFor();
	sample = createClient({ url: `file:${join(dir, "sample.sqlite")}` });

	await cell("Amara Okafor").dblclick();
	const input = page.locator("[data-grid-cell-editor] textarea");

	await input.fill("New customer");
	await saveFrom(input);
	summary.savedName = String(
		(await sample.execute("SELECT name FROM customers WHERE id = 1")).rows[0].name,
	);
	check("save from active editor", summary.savedName === "New customer");

	await page.goto(base + "/table/products");
	await cell("Mechanical Keyboard").dblclick();
	await input.fill("Updated keyboard");
	await input.press("Enter");
	await cell("42").dblclick();
	const stock = page.locator("tbody input[type=number]");

	await stock.fill("");
	await stock.press("ControlOrMeta+s");
	check("invalid cell stays open", (await stock.getAttribute("aria-invalid")) === "true");
	await stock.fill("43");
	await saveFrom(stock);

	const product = (await sample.execute("SELECT name, stock FROM products WHERE id = 1"))
		.rows[0];

	check(
		"one save for staged and corrected edits",
		saves === 2 && product.name === "Updated keyboard" && product.stock === 43,
	);

	await sample.execute("CREATE TABLE audit_log (id INTEGER PRIMARY KEY)");
	await page.goto(base);
	await page.waitForURL("**/table/*");
	check("reopen the last table", new URL(page.url()).pathname === "/table/products");

	// A first visit: no table was opened yet.
	await page.evaluate(() => localStorage.removeItem("dbstudio-last-table"));
	await page.goto(base);
	await page.waitForURL("**/table/*");
	summary.landing = new URL(page.url()).pathname;
	check("skip empty table", summary.landing === "/table/customers");

	await page.goto(base + "/runner");
	await editor.click();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.insertText("SELECT 29 AS my_draft;");

	for (const table of ["order_items", "orders", "products", "customers"]) {
		await sample.execute("DROP TABLE " + table);
	}

	await page.goto(base + "/table");
	await page.waitForURL("**/table/*");
	check(
		"fallback when all tables are empty",
		new URL(page.url()).pathname === "/table/audit_log",
	);
	await sample.execute("DROP TABLE audit_log");
	await page.goto(base);
	await page.getByText("No tables in this database").waitFor();
	await button("Run example query").click();
	check("example returned rows", await visible(results.locator("tbody tr").first()));
	await button("Back to draft").click();
	check("example preserved draft", await visible(editor.getByText(/my_draft/)));
	check("example result cleared", !(await results.isVisible()) && queries.length === 1);
} catch (error) {
	report("first result", String(error));
} finally {
	await writeArtifact("first-result.json", { ...summary, queries });
	sample?.close();
	await browser.close();
	child.kill("SIGTERM");
	await rm(dir, { recursive: true, force: true });
}

finish(join(ARTIFACTS_DIR, "first-result.json"));
