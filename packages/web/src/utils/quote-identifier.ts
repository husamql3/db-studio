import type { SqlInsertDialect } from "@db-studio/shared/types";

/** `name` as a quoted SQL identifier, with its closing quote doubled. */
export const quoteIdentifier = (name: string, { quote }: Pick<SqlInsertDialect, "quote">) => {
	const close = quote === "[" ? "]" : quote;

	return `${quote}${name.replaceAll(close, close + close)}${close}`;
};
