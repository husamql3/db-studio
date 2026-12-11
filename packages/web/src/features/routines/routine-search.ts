import type { RoutineInfoSchemaType } from "@db-studio/shared/types";
import { z } from "zod";

/** How /routines names the open routine. Overloads share a name, so the signature and type are part of it. */
export const routineSearchSchema = z.object({
	routine: z.string().optional().catch(undefined),
	schema: z.string().optional().catch(undefined),
	signature: z.string().optional().catch(undefined),
	type: z.enum(["function", "procedure"]).optional().catch(undefined),
});

export type RoutineSearch = z.infer<typeof routineSearchSchema>;

export const routineSearch = (routine: RoutineInfoSchemaType): RoutineSearch => ({
	routine: routine.routineName,
	schema: routine.schemaName ?? undefined,
	signature: routine.signature ?? undefined,
	type: routine.routineType,
});

/** One string per routine, to key and compare by. */
export const routineId = ({ routine, schema, signature, type }: RoutineSearch) =>
	JSON.stringify([routine, schema, signature, type]);
