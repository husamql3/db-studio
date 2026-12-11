import type { DatabaseTypeSchema } from "@db-studio/shared/types";
import { setActiveConnection } from "@/shared/api/client";

/** Opens a writable connection to `dbType` for the code under test, as the connections query would. */
export const connectTo = (dbType: DatabaseTypeSchema) =>
	setActiveConnection({ id: null, connectionId: "test-connection", dbType, readOnly: false });
