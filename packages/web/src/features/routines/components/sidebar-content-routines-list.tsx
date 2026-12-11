import { Kbd } from "@db-studio/ui/kbd";
import { ScrollArea } from "@db-studio/ui/scroll-area";
import { Spinner } from "@db-studio/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@db-studio/ui/toggle-group";
import { Link, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { SidebarRow } from "@/components/sidebar/sidebar-row";
import { SidebarSchemaSelect } from "@/components/sidebar/sidebar-schema-select";
import { SidebarSearchInput } from "@/components/sidebar/sidebar-search-input";
import { useSchemaChoice } from "@/hooks/use-schema-choice";
import { useDatabaseStore } from "@/stores/database.store";
import { CONSTANTS } from "@/utils/constants";
import { useRoutines } from "../hooks/use-routines";
import { routineId, routineSearch } from "../utils/routine-search";
import { ROUTINE_TYPES } from "../utils/routine-types";

export const SidebarContentRoutinesList = () => {
	const { selectedDatabase } = useDatabaseStore();

	return <RoutinesList key={selectedDatabase} />;
};

const RoutinesList = () => {
	const [search, setSearch] = useState("");
	const [selectedSchema, setSelectedSchema] = useState<string>(CONSTANTS.ALL_SCHEMAS);
	const [typeFilter, setTypeFilter] = useState("all");
	const selectedId = routineId(useSearch({ from: "/_pathlessLayout/routines" }));
	const { routines = [], isLoadingRoutines, errorRoutines } = useRoutines();

	const { schemas, showDropdown, schema, schemaPrefix, inSchema } = useSchemaChoice(
		routines,
		selectedSchema,
	);

	const needle = search.trim().toLowerCase();

	const visible = routines.filter(
		(routine) =>
			inSchema(routine.schemaName) &&
			(typeFilter === "all" || routine.routineType === typeFilter) &&
			`${routine.schemaName ?? ""}.${routine.routineName}`.toLowerCase().includes(needle),
	);

	const isFiltered = search !== "" || schema !== CONSTANTS.ALL_SCHEMAS || typeFilter !== "all";

	return (
		<>
			{showDropdown && (
				<SidebarSchemaSelect
					schemas={schemas}
					value={schema}
					onChange={setSelectedSchema}
				/>
			)}

			<div className="space-y-2 px-3 pb-3 pt-2">
				<SidebarSearchInput
					placeholder="Search routines"
					value={search}
					onChange={(event) => setSearch(event.target.value)}
				/>
				<ToggleGroup
					type="single"
					variant="outline"
					className="w-full"
					value={typeFilter}
					onValueChange={(value) => {
						if (value) setTypeFilter(value);
					}}
					aria-label="Routine type"
				>
					<ToggleGroupItem
						value="all"
						className="flex-1"
					>
						All
					</ToggleGroupItem>
					{Object.entries(ROUTINE_TYPES).map(([type, { plural }]) => (
						<ToggleGroupItem
							key={type}
							value={type}
							className="flex-1"
						>
							{plural}
						</ToggleGroupItem>
					))}
				</ToggleGroup>
			</div>

			{/* Radix wraps the list in a `display: table` div that widens to the longest name. */}
			<ScrollArea className="flex-1 overflow-y-auto pb-3 block h-full w-full">
				{isLoadingRoutines ? (
					<div className="flex h-32 items-center justify-center">
						<Spinner size="size-6" />
					</div>
				) : errorRoutines ? (
					<p className="px-4 py-6 text-center text-sm text-destructive">
						Failed to load routines
					</p>
				) : visible.length === 0 ? (
					<p className="px-4 py-6 text-center text-sm text-muted-foreground">
						{isFiltered ? "No routines found matching" : "No routines available"}
					</p>
				) : (
					<ul>
						{visible.map((routine) => {
							const search = routineSearch(routine);
							const id = routineId(search);
							const isActive = id === selectedId;

							return (
								<li key={id}>
									<SidebarRow isActive={isActive}>
										<Link
											to="/routines"
											search={search}
											title={`${routine.routineName}(${routine.signature ?? ""})`}
										>
											<span className="min-w-0 flex-1 truncate">
												{schemaPrefix(routine.schemaName) && (
													<span className="text-muted-foreground/60">
														{schemaPrefix(routine.schemaName)}
													</span>
												)}
												{routine.routineName}
												<span className="text-muted-foreground/60">
													({routine.signature ?? "…"})
												</span>
											</span>
											<Kbd>{ROUTINE_TYPES[routine.routineType].tag}</Kbd>
										</Link>
									</SidebarRow>
								</li>
							);
						})}
					</ul>
				)}
			</ScrollArea>
		</>
	);
};
