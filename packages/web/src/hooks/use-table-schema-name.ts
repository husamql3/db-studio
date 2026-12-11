import { useSearch } from "@tanstack/react-router";

/**
 * The open table's schema, from the URL. Undefined on engines without schemas and on links
 * that predate it; the server then resolves the bare table name through the search path.
 * Read through the router, not nuqs: nuqs does not see router navigations, so a mounted
 * component would keep the previous table's schema.
 */
export const useTableSchemaName = () =>
	useSearch({ strict: false, select: (search) => search.tableSchema });
