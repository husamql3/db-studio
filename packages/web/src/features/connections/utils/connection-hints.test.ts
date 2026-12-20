import type { ConnectionSummarySchemaType } from "@db-studio/shared/types";
import { describe, expect, it } from "vitest";
import { duplicateNameHints } from "./connection-hints";

const saved = (id: string, name: string, maskedUrl: string): ConnectionSummarySchemaType => ({
	id,
	name,
	maskedUrl,
	color: null,
	readOnly: false,
	lastUsedAt: 1,
	dbType: maskedUrl.startsWith("sqlite") ? "sqlite" : "pg",
	isSample: false,
});

describe("duplicateNameHints", () => {
	it("tells same-named files apart by their parent folder", () => {
		const hints = duplicateNameHints([
			saved("a", "telemetry.sqlite", "sqlite:///Users/ada/app-a/telemetry.sqlite"),
			saved("b", "telemetry.sqlite", "sqlite:///Users/ada/app-b/telemetry.sqlite"),
			saved("c", "telemetry.sqlite", "sqlite:///srv/data/telemetry.sqlite"),
		]);

		expect(Object.fromEntries(hints)).toEqual({
			a: "…/app-a/telemetry.sqlite",
			b: "…/app-b/telemetry.sqlite",
			c: "…/data/telemetry.sqlite",
		});
	});

	it("goes up as many folders as it takes when parent folders match too", () => {
		const hints = duplicateNameHints([
			saved("a", "dev.sqlite", "sqlite:///home/work/shop/db/dev.sqlite"),
			saved("b", "dev.sqlite", "sqlite:///home/play/shop/db/dev.sqlite"),
		]);

		expect(hints.get("a")).toBe("…/work/shop/db/dev.sqlite");
		expect(hints.get("b")).toBe("…/play/shop/db/dev.sqlite");
	});

	it("shows the host and database of same-named servers, never the credentials", () => {
		const hints = duplicateNameHints([
			saved("a", "shop", "postgres://admin:••••@db-1.internal:5432/shop?sslmode=require"),
			saved("b", "shop", "postgres://admin:••••@db-2.internal:5432/shop"),
		]);

		expect(hints.get("a")).toBe("db-1.internal:5432/shop");
		expect(hints.get("b")).toBe("db-2.internal:5432/shop");
	});

	it("gives no hint to a connection whose name is unique", () => {
		const hints = duplicateNameHints([
			saved("a", "dev.sqlite", "sqlite:///a/dev.sqlite"),
			saved("b", "prod", "postgres://u:••••@prod:5432/app"),
		]);

		expect(hints.size).toBe(0);
	});
});
