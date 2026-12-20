import { createFileRoute } from "@tanstack/react-router";
import { TableScreen } from "@/features/tables";
import { tableSearch } from "@/lib/sections";

export const Route = createFileRoute("/_pathlessLayout/table/$table")({
	validateSearch: tableSearch,
	component: RouteComponent,
});

function RouteComponent() {
	const { table } = Route.useParams();
	const { tableSchema } = Route.useSearch();

	return (
		<TableScreen
			tableName={table}
			schemaName={tableSchema}
		/>
	);
}
