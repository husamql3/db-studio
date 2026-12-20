/** JSON with object keys sorted, so equal values give equal text whatever their key order. */
export const stableStringify = (value: unknown): string => {
	if (value === undefined) return "undefined";

	if (value === null || typeof value !== "object") return JSON.stringify(value);

	if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;

	const record = value as Record<string, unknown>;

	return `{${Object.keys(record)
		.sort()
		.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
		.join(",")}}`;
};
