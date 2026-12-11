import { createFileRoute } from "@tanstack/react-router";
import { TableScreen } from "@/features/tables";
import { tableSearch } from "@/lib/sections";

export const Route = createFileRoute("/_pathlessLayout/table/$table")({
	validateSearch: tableSearch,
	component: RouteComponent,
});

function RouteComponent() {
	const { table } = Route.useParams();

	return <TableScreen tableName={table} />;
}
