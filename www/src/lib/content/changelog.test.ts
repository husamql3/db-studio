// The landing badges present changelog[0] as the released version, and the release workflow publishes
// packages/server's version with that entry as its notes. Fails when the two drift apart, so the site
// never names a version npm does not have.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { z } from "zod";
import { changelog } from "./changelog";

const serverPackage = z
	.object({ version: z.string() })
	.parse(
		JSON.parse(
			readFileSync(
				new URL("../../../../packages/server/package.json", import.meta.url),
				"utf8",
			),
		),
	);

it("starts with the version the release workflow publishes", () => {
	expect(changelog[0].version).toBe(serverPackage.version);
});
