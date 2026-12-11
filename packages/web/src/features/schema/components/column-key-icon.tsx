import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { KeyRound, Link2 } from "lucide-react";

/** A column's key mark: primary key, foreign key, or an empty slot of the same size. */
export const ColumnKeyIcon = ({
	column: { isPrimaryKey, isForeignKey, referencedTable, referencedColumn },
}: {
	column: Partial<
		Pick<
			ColumnInfoSchemaType,
			"isPrimaryKey" | "isForeignKey" | "referencedTable" | "referencedColumn"
		>
	>;
}) =>
	isPrimaryKey ? (
		<KeyRound
			aria-label="Primary key"
			className="size-3.5 shrink-0 text-amber-500"
		/>
	) : isForeignKey ? (
		<Link2
			aria-label={
				referencedTable ? `References ${referencedTable}.${referencedColumn}` : "Foreign key"
			}
			className="size-3.5 shrink-0 text-sky-500"
		/>
	) : (
		<span className="size-3.5 shrink-0" />
	);
