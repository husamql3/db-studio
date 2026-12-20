import {
	addRecordSchema,
	bulkInsertRecordsSchema,
	deleteRecordSchema,
	tableQuerySchema,
	updateRecordsSchema,
} from "@db-studio/shared/types";
import { Elysia } from "elysia";
import { adapterPlugin, requireCapability } from "@/routes/adapter.plugin.js";

export const recordsRoutes = new Elysia({ prefix: "/records" })
	.use(adapterPlugin)

	.post(
		"/",
		async ({ adapter, query, body }) => {
			const { insertedCount } = await adapter.addRecord({ ...query, ...body });

			return {
				data: `Record inserted into "${body.tableName}" with ${insertedCount} rows inserted`,
			};
		},
		{ query: tableQuerySchema, body: addRecordSchema },
	)

	.patch(
		"/",
		async ({ adapter, dbType, query, body }) => {
			if (body.updates.some((u) => u.useDefault)) requireCapability(dbType, "cellDefault");

			requireCapability(dbType, "rowMutation");
			const { updatedCount } = await adapter.updateRecords({ ...query, ...body });

			return { data: `Updated ${updatedCount} records in "${body.tableName}"` };
		},
		{ query: tableQuerySchema, body: updateRecordsSchema },
	)

	.delete(
		"/",
		async ({ adapter, dbType, query, body }) => {
			requireCapability(dbType, "rowMutation");

			return { data: await adapter.deleteRecords({ ...query, ...body }) };
		},
		{ query: tableQuerySchema, body: deleteRecordSchema },
	)

	.delete(
		"/force",
		async ({ adapter, dbType, query, body }) => {
			requireCapability(dbType, "rowMutation");

			return { data: await adapter.forceDeleteRecords({ ...query, ...body }) };
		},
		{ query: tableQuerySchema, body: deleteRecordSchema },
	)

	.post(
		"/bulk",
		async ({ adapter, query, body }) => ({
			data: await adapter.bulkInsertRecords({ ...query, ...body }),
		}),
		{ query: tableQuerySchema, body: bulkInsertRecordsSchema },
	);
