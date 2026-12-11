import type { DatabaseTypeSchema } from "@db-studio/shared/types";

/** The schema the chat assistant is shown: structure only, never row values. */
export type DatabaseSchema = {
	dbType: DatabaseTypeSchema;
	tables: Table[];
};

type Table = {
	name: string;
	columns: Column[];
};

export type Column = {
	name: string;
	type: string;
	nullable: boolean;
	isPrimaryKey?: boolean;
	foreignKey?: string;
	description?: string;
};
