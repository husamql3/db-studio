/** A table as the API names it. Screens read it from the URL once and pass it down. */
export type TableRef = { tableName: string; schemaName: string | undefined };

/** Tells same-named tables in different schemas apart. */
export const tableId = ({
	schemaName,
	tableName,
}: {
	schemaName?: string;
	tableName: string;
}) => (schemaName ? `${schemaName}.${tableName}` : tableName);
