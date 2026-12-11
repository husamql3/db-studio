import { describe, expect, it } from "vitest";
import { bytesFromBase64Url, encodeBytesValue, encodeTextValue } from "./redis-value-codec";

describe("Redis value codec", () => {
	it("round-trips arbitrary bytes through base64url", () => {
		const bytes = Uint8Array.from([0, 255, 16, 128, 65]);
		expect(bytesFromBase64Url(encodeBytesValue(bytes).base64)).toEqual(bytes);
	});

	it("keeps utf8 alongside bytes so encoding switches stay in sync", () => {
		expect(encodeBytesValue(new TextEncoder().encode("task"))).toEqual({
			base64: "dGFzaw",
			utf8: "task",
		});
		// 0xFF is not valid UTF-8: no utf8 representation.
		expect(encodeBytesValue(Uint8Array.from([255, 0]))).toEqual({ base64: "_wA" });
	});

	// The text of bytes that start with a BOM dropped it, so saving that text wrote other bytes.
	it("keeps a leading BOM in the text, so the text encodes back to the same bytes", () => {
		const bytes = encodeBytesValue(Uint8Array.from([0xef, 0xbb, 0xbf, 0x61]));

		expect(bytes.utf8).toBe("\uFEFFa");
		expect(encodeTextValue(bytes.utf8 ?? "").base64).toBe(bytes.base64);
	});
});
