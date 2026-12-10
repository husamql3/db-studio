import type { FilterType } from "@db-studio/shared/types";

/** How one engine writes the grid's filter conditions. */
export interface FilterDialect {
	quote: (name: string) => string;
	/** The column as LIKE sees it, e.g. cast to text. `column` is already quoted. */
	likeOperand?: (column: string, columnName: string) => string;
	/**
	 * How ILIKE is written: the `ILIKE` keyword, LIKE with `COLLATE NOCASE`, LIKE over
	 * `UPPER()` of both sides, or plain LIKE where the collation already ignores case.
	 */
	ilike: "keyword" | "nocase" | "upper" | "like";
	/** The placeholder for a comparison value; Oracle converts it by the column's type. */
	bindComparison?: (value: string, columnName: string) => string;
	/**
	 * How `contains` keeps LIKE's wildcards in its value literal. By default each is escaped
	 * with `!` and an `ESCAPE '!'` clause; ClickHouse has no ESCAPE clause and always escapes
	 * with a backslash, and SQL Server also reads `[` as a wildcard.
	 */
	likeEscape?: "backslash" | "brackets";
}

const COMPARISONS = new Set(["=", "!=", ">", ">=", "<", "<="]);

/** A `contains` value as a LIKE pattern that matches it anywhere, with its ESCAPE clause. */
const containsPattern = (value: string, likeEscape: FilterDialect["likeEscape"]) => {
	if (likeEscape === "backslash")
		return { pattern: `%${value.replace(/[%_\\]/g, "\\$&")}%`, escape: "" };

	// Oracle refuses `!` before anything but `%`, `_` or `!` (ORA-01424), so escape only those.
	const special = likeEscape === "brackets" ? /[%_![]/g : /[%_!]/g;

	return { pattern: `%${value.replace(special, "!$&")}%`, escape: " ESCAPE '!'" };
};

/**
 * One condition per filter; unknown operators are skipped. Values go through `bind`.
 * `is null` / `is not null` take no value; `contains` / `not contains` match the value
 * anywhere in the column, ignoring case, with LIKE's wildcards in it taken literally.
 */
export function buildFilterConditions(
	filters: FilterType[],
	bind: (value: string) => string,
	dialect: FilterDialect,
): string[] {
	const bindComparison = dialect.bindComparison ?? bind;

	const likeSql = (
		operand: string,
		not: boolean,
		ignoreCase: boolean,
		pattern: string,
		escape = "",
	) => {
		const keyword = not ? "NOT LIKE" : "LIKE";

		if (!ignoreCase || dialect.ilike === "like")
			return `${operand} ${keyword} ${bind(pattern)}${escape}`;

		switch (dialect.ilike) {
			case "keyword":
				return `${operand} ${not ? "NOT ILIKE" : "ILIKE"} ${bind(pattern)}${escape}`;
			case "nocase":
				return `${operand} ${keyword} ${bind(pattern)} COLLATE NOCASE${escape}`;
			case "upper":
				return `UPPER(${operand}) ${keyword} UPPER(${bind(pattern)})${escape}`;
		}
	};

	return filters.flatMap(({ columnName, operator, value }) => {
		const col = dialect.quote(columnName);
		const isNull = value.toLowerCase() === "null";

		if (COMPARISONS.has(operator))
			return [`${col} ${operator} ${bindComparison(value, columnName)}`];

		if (operator === "is null") return [`${col} IS NULL`];

		if (operator === "is not null") return [`${col} IS NOT NULL`];

		// `is` / `is not` with the value "null" predate `is null` / `is not null`; saved and
		// shared filters still use them.
		if (operator === "is")
			return [isNull ? `${col} IS NULL` : `${col} = ${bindComparison(value, columnName)}`];

		if (operator === "is not")
			return [
				isNull ? `${col} IS NOT NULL` : `${col} != ${bindComparison(value, columnName)}`,
			];

		const operand = dialect.likeOperand?.(col, columnName) ?? col;
		const contains = /^(not )?contains$/.exec(operator);

		if (contains) {
			const { pattern, escape } = containsPattern(value, dialect.likeEscape);

			return [likeSql(operand, Boolean(contains[1]), true, pattern, escape)];
		}

		const like = /^(not )?(i)?like$/.exec(operator);

		if (!like) return [];

		return [likeSql(operand, Boolean(like[1]), Boolean(like[2]), value)];
	});
}

export const whereSql = (conditions: string[]) =>
	conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

/** Collects bound values in order; `placeholder(n)` writes the n-th one, counting from 1. */
export const createBinds = (placeholder: (position: number) => string) => {
	const values: unknown[] = [];

	const bind = (value: unknown) => {
		values.push(value);

		return placeholder(values.length);
	};

	return { values, bind };
};
