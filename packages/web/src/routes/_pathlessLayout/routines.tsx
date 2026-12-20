import { createFileRoute } from "@tanstack/react-router";
import { RoutinesScreen, routineSearchSchema } from "@/features/routines";

export const Route = createFileRoute("/_pathlessLayout/routines")({
	validateSearch: routineSearchSchema,
	component: RouteComponent,
});

function RouteComponent() {
	return <RoutinesScreen selected={Route.useSearch()} />;
}
