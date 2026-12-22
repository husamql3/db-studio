export type RoutineInfoSchemaType = {
	routineName: string;
	schemaName: string | null;
	routineType: "function" | "procedure";
	signature: string | null;
	returnType: string | null;
	language: string | null;
	definition: string | null;
};
