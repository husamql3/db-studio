import { describe, expect, it } from "vitest";
import { formatFileSize } from "@/file-size.js";

describe("formatFileSize", () => {
	it("shows a size in the largest unit it fills, up to TB", () => {
		expect(formatFileSize(512)).toBe("512 B");
		expect(formatFileSize(1536)).toBe("1.5 KB");
		expect(formatFileSize(5 * 1024 ** 3)).toBe("5.0 GB");
		expect(formatFileSize(2 * 1024 ** 4)).toBe("2.0 TB");
		expect(formatFileSize(3 * 1024 ** 5)).toBe("3072.0 TB");
	});
});
