import { describe, expect, it } from "vitest";
import { isGeneratedColumn } from "./row-details-utils";

describe("row-details-utils", () => {
	describe("isGeneratedColumn", () => {
		it("detects sequence defaults", () => {
			expect(isGeneratedColumn({ columnDefault: "nextval('users_id_seq'::regclass)" })).toBe(
				true,
			);
		});

		it("detects identity and auto-increment defaults", () => {
			expect(isGeneratedColumn({ columnDefault: "auto_increment" })).toBe(true);
			expect(isGeneratedColumn({ columnDefault: "AUTOINCREMENT" })).toBe(true);
			expect(isGeneratedColumn({ columnDefault: "generated always as identity" })).toBe(true);
			expect(isGeneratedColumn({ columnDefault: "IDENTITY(1,1)" })).toBe(true);
		});

		it("treats plain columns as editable", () => {
			expect(isGeneratedColumn({ columnDefault: null })).toBe(false);
			expect(isGeneratedColumn({ columnDefault: "now()" })).toBe(false);
			expect(isGeneratedColumn({ columnDefault: "'active'" })).toBe(false);
		});
	});
});
