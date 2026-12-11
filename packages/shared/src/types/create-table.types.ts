import { z } from "zod";

/** In the order the form offers them. */
export const FOREIGN_KEY_ACTIONS = [
	"NO ACTION",
	"RESTRICT",
	"CASCADE",
	"SET NULL",
	"SET DEFAULT",
] as const;

/** The action a foreign key takes when none is chosen; every engine with foreign keys has it. */
export const DEFAULT_FOREIGN_KEY_ACTION =
	"NO ACTION" satisfies (typeof FOREIGN_KEY_ACTIONS)[number];

export const foreignKeyActionSchema = z.enum(FOREIGN_KEY_ACTIONS);

export const fieldDataSchema = z.object({
	columnName: z.string("Column name is required"),
	columnType: z.string("Column type is required"),
	defaultValue: z.string().optional(),
	isPrimaryKey: z.boolean().default(false),
	isNullable: z.boolean().default(false),
	isUnique: z.boolean().default(false),
	isIdentity: z.boolean().default(false),
	isArray: z.boolean().default(false),
});

export type FieldDataType = z.infer<typeof fieldDataSchema>;

export const foreignKeyDataSchema = z.object({
	columnName: z.string("Column name is required"),
	referencedTable: z.string("Referenced table is required"),
	referencedColumn: z.string("Referenced column is required"),
	onUpdate: foreignKeyActionSchema.default(DEFAULT_FOREIGN_KEY_ACTION),
	onDelete: foreignKeyActionSchema.default(DEFAULT_FOREIGN_KEY_ACTION),
});

export type ForeignKeyDataType = z.infer<typeof foreignKeyDataSchema>;

export const createTableSchema = z.object({
	tableName: z.string("Table name is required"),
	fields: z.array(fieldDataSchema).min(1, "At least one field is required"),
	foreignKeys: z.array(foreignKeyDataSchema).optional(),
});

export type CreateTableSchemaType = z.infer<typeof createTableSchema>;
