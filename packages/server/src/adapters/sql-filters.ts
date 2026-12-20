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
	bindComparison?: (
		value: string,
		columnName: string,
		bind: (value: unknown) => string,
	) => string;
	/**
	 * How `contains` keeps LIKE's wildcards in its value literal. By default each is escaped
	 * with `!` and an `ESCAPE '!'` clause; ClickHouse has no ESCAPE clause and always escapes
	 * with a backslash, and SQL Server also reads `[` as a wildcard.
	 */
	likeEscape?: "backslash" | "brackets";
}

/** A `contains` value as a LIKE pattern that matches it anywhere, with its ESCAPE clause. */
const containsPattern = (value: string, likeEscape: FilterDialect["likeEscape"]) => {
	if (likeEscape === "backslash")
		return { pattern: `%${value.replace(/[%_\\]/g, "\\$&")}%`, escape: "" };

	// Oracle refuses `!` before anything but `%`, `_` or `!` (ORA-01424), so escape only those.
	const special = likeEscape === "brackets" ? /[%_![]/g : /[%_!]/g;

	return { pattern: `%${value.replace(special, "!$&")}%`, escape: " ESCAPE '!'" };
};

/**
 * One condition per filter. Values go through `bind`. `is null` / `is not null` take no value;
 * `contains` / `not contains` match the value anywhere in the column, ignoring case, with LIKE's
 * wildcards in it taken literally.
 */
export function buildFilterConditions(
	filters: FilterType[],
	bind: (value: unknown) => string,
	dialect: FilterDialect,
): string[] {
	const bindComparison = (value: string, columnName: string) =>
		dialect.bindComparison?.(value, columnName, bind) ?? bind(value);

	const likeSql = (
		operand: string,
		not: boolean,
		ignoreCase: boolean,
		pattern: string,
		escape = "",
	) => {
		const keyword = not ? "NOT LIKE" : "LIKE";
		const placeholder = bind(pattern);

		if (!ignoreCase || dialect.ilike === "like")
			return `${operand} ${keyword} ${placeholder}${escape}`;

		switch (dialect.ilike) {
			case "keyword":
				return `${operand} ${not ? "NOT ILIKE" : "ILIKE"} ${placeholder}${escape}`;
			case "nocase":
				return `${operand} ${keyword} ${placeholder} COLLATE NOCASE${escape}`;
			case "upper":
				return `UPPER(${operand}) ${keyword} UPPER(${placeholder})${escape}`;
		}
	};

	return filters.map(({ columnName, operator, value }) => {
		const col = dialect.quote(columnName);
		const isNull = value.toLowerCase() === "null";
		const operand = () => dialect.likeOperand?.(col, columnName) ?? col;

		switch (operator) {
			case "=":
			case "!=":
			case ">":
			case ">=":
			case "<":
			case "<=":
				return `${col} ${operator} ${bindComparison(value, columnName)}`;
			case "is null":
				return `${col} IS NULL`;
			case "is not null":
				return `${col} IS NOT NULL`;
			// `is` / `is not` with the value "null" predate `is null` / `is not null`; saved and
			// shared filters still use them.
			case "is":
				return isNull ? `${col} IS NULL` : `${col} = ${bindComparison(value, columnName)}`;
			case "is not":
				return isNull
					? `${col} IS NOT NULL`
					: `${col} != ${bindComparison(value, columnName)}`;
			case "contains":
			case "not contains": {
				const { pattern, escape } = containsPattern(value, dialect.likeEscape);

				return likeSql(operand(), operator === "not contains", true, pattern, escape);
			}

			case "like":
			case "not like":
			case "ilike":
			case "not ilike":
				return likeSql(
					operand(),
					operator.startsWith("not "),
					operator.endsWith("ilike"),
					value,
				);
		}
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
