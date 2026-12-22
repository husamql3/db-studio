import { type EncodedRedisValueSchemaType, redisBytesText } from "@db-studio/shared/types";

export const bytesFromBase64Url = (base64: string): Uint8Array<ArrayBuffer> => {
	const normalized = base64.replaceAll("-", "+").replaceAll("_", "/");
	const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");

	return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
};

const base64UrlFromBytes = (bytes: Uint8Array): string => {
	let binary = "";

	for (const byte of bytes) binary += String.fromCharCode(byte);

	return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
};

export const encodeTextValue = (value: string): EncodedRedisValueSchemaType => ({
	base64: base64UrlFromBytes(new TextEncoder().encode(value)),
	utf8: value,
});

export const encodeBytesValue = (bytes: Uint8Array): EncodedRedisValueSchemaType => ({
	base64: base64UrlFromBytes(bytes),
	utf8: redisBytesText(bytes),
});

export const hexFromBytes = (bytes: Uint8Array): string =>
	Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

/** A value as one line of text: its UTF-8, or its bytes in hex. */
export const redisValueText = (value: EncodedRedisValueSchemaType): string =>
	value.utf8 ?? `0x${hexFromBytes(bytesFromBase64Url(value.base64))}`;

/** A key's name as the browser shows it; Redis allows the empty key. */
export const redisKeyLabel = (key: EncodedRedisValueSchemaType): string =>
	redisValueText(key) || "(empty key)";

export const bytesFromHex = (hex: string): Uint8Array | null => {
	const clean = hex.replaceAll(/\s/g, "");

	if (clean.length % 2 !== 0 || !/^[\da-f]*$/i.test(clean)) return null;

	return Uint8Array.from(clean.match(/.{2}/g)?.map((pair) => Number.parseInt(pair, 16)) ?? []);
};
