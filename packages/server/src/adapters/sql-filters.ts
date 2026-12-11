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
}

/** One condition per filter. Values go through `bind`. */
export function buildFilterConditions(
	filters: FilterType[],
	bind: (value: unknown) => string,
	dialect: FilterDialect,
): string[] {
	const bindComparison = (value: string, columnName: string) =>
		dialect.bindComparison?.(value, columnName, bind) ?? bind(value);

	return filters.map(({ columnName, operator, value }) => {
		const col = dialect.quote(columnName);
		const isNull = value.toLowerCase() === "null";

		switch (operator) {
			case "=":
			case "!=":
			case ">":
			case ">=":
			case "<":
			case "<=":
				return `${col} ${operator} ${bindComparison(value, columnName)}`;
			case "is":
				return isNull ? `${col} IS NULL` : `${col} = ${bindComparison(value, columnName)}`;
			case "is not":
				return isNull
					? `${col} IS NOT NULL`
					: `${col} != ${bindComparison(value, columnName)}`;
			case "like":
			case "not like":
			case "ilike":
			case "not ilike": {
				const operand = dialect.likeOperand?.(col, columnName) ?? col;
				const not = operator.startsWith("not ") ? "NOT " : "";
				const placeholder = bind(value);

				if (!operator.endsWith("ilike") || dialect.ilike === "like")
					return `${operand} ${not}LIKE ${placeholder}`;

				switch (dialect.ilike) {
					case "keyword":
						return `${operand} ${not}ILIKE ${placeholder}`;
					case "nocase":
						return `${operand} ${not}LIKE ${placeholder} COLLATE NOCASE`;
					case "upper":
						return `UPPER(${operand}) ${not}LIKE UPPER(${placeholder})`;
				}
			}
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
