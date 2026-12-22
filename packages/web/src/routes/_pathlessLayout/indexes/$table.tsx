import { createFileRoute } from "@tanstack/react-router";
import { IndexesScreen } from "@/features/indexes";
import { tableSearch } from "@/lib/sections";

export const Route = createFileRoute("/_pathlessLayout/indexes/$table")({
	validateSearch: tableSearch,
	component: RouteComponent,
});

function RouteComponent() {
	const { table } = Route.useParams();
	const { tableSchema } = Route.useSearch();

	return (
		<IndexesScreen
			tableName={table}
			schemaName={tableSchema}
		/>
	);
}
