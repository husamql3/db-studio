import type { RoutineInfoSchemaType } from "@db-studio/shared/types";
import { FileCode2, type LucideIcon, SquareFunction } from "lucide-react";

export const ROUTINE_TYPES: Record<
	RoutineInfoSchemaType["routineType"],
	{ icon: LucideIcon; tag: string; plural: string }
> = {
	function: { icon: SquareFunction, tag: "fn", plural: "Functions" },
	procedure: { icon: FileCode2, tag: "proc", plural: "Procedures" },
};
