import type { DatabaseTypeSchema } from "@db-studio/shared/types";
import { setActiveConnection } from "@/shared/api/client";

/** Opens a connection to `dbType` for the code under test, as the connections query would; `id` is its saved entry. */
export const connectTo = (
	dbType: DatabaseTypeSchema,
	readOnly = false,
	id: string | null = null,
) => setActiveConnection({ id, connectionId: "test-connection", dbType, readOnly });
