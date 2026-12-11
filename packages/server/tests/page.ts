import { type TableDataQuerySchemaType, tableDataQuerySchema } from "@db-studio/shared/types";
import type { GetTableDataParams, TableParams } from "@/adapters/adapter.interface.js";

/** A page request as the route passes it to `getTableData`: the query's defaults, then `params`. */
export const pageOf = ({
	db,
	...params
}: TableParams & Partial<TableDataQuerySchemaType>): GetTableDataParams => ({
	...tableDataQuerySchema.parse({ db }),
	...params,
});
