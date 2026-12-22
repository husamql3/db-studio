import type { RoutineInfoSchemaType } from "@db-studio/shared/types";
import { z } from "zod";
import { ROUTINE_TYPES } from "./routine-types";

/** How /routines names the open routine. Overloads share a name, so the signature and type are part of it. */
export const routineSearchSchema = z.object({
	routine: z.string().optional().catch(undefined),
	schema: z.string().optional().catch(undefined),
	signature: z.string().optional().catch(undefined),
	type: z
		.custom<RoutineInfoSchemaType["routineType"]>(
			(value) => typeof value === "string" && Object.hasOwn(ROUTINE_TYPES, value),
		)
		.optional()
		.catch(undefined),
});

export type RoutineSearch = z.infer<typeof routineSearchSchema>;

export const routineSearch = (routine: RoutineInfoSchemaType): RoutineSearch => ({
	routine: routine.routineName,
	schema: routine.schemaName ?? undefined,
	signature: routine.signature ?? undefined,
	type: routine.routineType,
});

export const routineId = ({ routine, schema, signature, type }: RoutineSearch) =>
	JSON.stringify([routine, schema, signature, type]);
