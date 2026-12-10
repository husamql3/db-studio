import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadEnv } from "@/cmd/load-env.js";

// Failure modes:
// 1. A project with only `.env.local` (Next.js, Vite, TanStack) loads nothing, so the CLI opens
//    on the Connect page instead of the database.
// 2. With both files, `.env` wins over `.env.local`, or `.env.local` replaces `.env` wholesale
//    and drops the keys only `.env` defines.
// 3. The reported source names `.env` for a value that came from `.env.local`.
// 4. An explicit `--env` path also pulls in the auto-detected files, or a missing one is
//    silently ignored.
// 5. A `.env.local` in a parent directory overrides the nearer project's `.env`.

let root: string;

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "db-studio-load-env-"));
});

afterEach(() => {
	rmSync(root, { recursive: true, force: true });
});

describe("loadEnv", () => {
	it("loads .env.local when it is the only env file", async () => {
		writeFileSync(join(root, ".env.local"), "DATABASE_URL=sqlite:///local.db\n");

		expect(await loadEnv(undefined, root)).toEqual({
			values: { DATABASE_URL: "sqlite:///local.db" },
			sources: { DATABASE_URL: join(root, ".env.local") },
		});
	});

	it("lets .env.local override .env in the same directory and keeps the other .env keys", async () => {
		writeFileSync(join(root, ".env"), "DATABASE_URL=sqlite:///shared.db\nPORT=4000\n");
		writeFileSync(join(root, ".env.local"), "DATABASE_URL=sqlite:///local.db\n");

		expect(await loadEnv(undefined, root)).toEqual({
			values: { DATABASE_URL: "sqlite:///local.db", PORT: "4000" },
			sources: { DATABASE_URL: join(root, ".env.local"), PORT: join(root, ".env") },
		});
	});

	it("stops at the nearest directory with an env file", async () => {
		const project = join(root, "project");
		mkdirSync(project);
		writeFileSync(join(root, ".env.local"), "DATABASE_URL=sqlite:///parent.db\n");
		writeFileSync(join(project, ".env"), "DATABASE_URL=sqlite:///project.db\n");

		expect((await loadEnv(undefined, project))?.values).toEqual({
			DATABASE_URL: "sqlite:///project.db",
		});
	});

	it("loads only the explicit --env file", async () => {
		const custom = join(root, ".env.staging");
		writeFileSync(custom, "DATABASE_URL=sqlite:///staging.db\n");
		writeFileSync(join(root, ".env"), "PORT=4000\n");
		writeFileSync(join(root, ".env.local"), "DATABASE_URL=sqlite:///local.db\n");

		expect(await loadEnv(custom, root)).toEqual({
			values: { DATABASE_URL: "sqlite:///staging.db" },
			sources: { DATABASE_URL: custom },
		});
	});

	it("throws when the explicit --env file does not exist", async () => {
		writeFileSync(join(root, ".env.local"), "DATABASE_URL=sqlite:///local.db\n");
		const missing = join(root, ".env.missing");

		await expect(loadEnv(missing, root)).rejects.toThrow(`No .env file at ${missing}`);
	});
});
