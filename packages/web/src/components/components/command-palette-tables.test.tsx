import type { TableInfoSchemaType } from "@db-studio/shared/types";
import { Command, CommandInput, CommandItem, CommandList } from "@db-studio/ui/command";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { useRecentTablesStore } from "@/stores/recent-tables.store";
import { CommandPaletteTables, queryStartsTableWord } from "./command-palette-tables";
import type { CommandPaletteMode } from "./use-command-palette-state";

/*
 * Failure modes:
 * - Typing a table's name in Cmd+K finds nothing when it is not one of the first five tables,
 *   unless the user knows to type `>` first.
 * - A multi-schema database shows `events` instead of `analytics.events`, so same-named tables in
 *   different schemas look identical and typing the schema finds nothing.
 * - "Recent Tables" lists the first tables alphabetically instead of the ones last opened.
 */

// The seeded PostgreSQL database, in the order the API lists it.
const TABLES: TableInfoSchemaType[] = [
	["analytics", "daily_summaries"],
	["analytics", "events"],
	["hr", "departments"],
	["hr", "employees"],
	["hr", "time_off_requests"],
	["public", "contributions"],
	["public", "contributors"],
	["public", "empty_audit_log"],
	["public", "projects"],
].map(([schemaName, tableName]) => ({ schemaName, tableName, rowCount: 3 }));

// The palette's search box, with one command beside the tables as in the real palette.
const Palette = ({ mode }: { mode: CommandPaletteMode }) => {
	const [search, setSearch] = useState("");

	return (
		<Command>
			<CommandInput
				value={search}
				onValueChange={setSearch}
			/>
			<CommandList>
				<CommandItem>Bulk Insert Records</CommandItem>
				<CommandPaletteTables
					tables={TABLES}
					mode={mode}
					search={search}
					onSelect={() => {}}
					onShowAll={() => {}}
				/>
			</CommandList>
		</Command>
	);
};

const search = (value: string) =>
	fireEvent.change(screen.getByRole("combobox"), { target: { value } });

const optionTexts = (container: HTMLElement = document.body) =>
	within(container)
		.getAllByRole("option")
		.map((option) => option.textContent);

const group = (heading: string) => screen.getByRole("group", { name: heading });

describe("CommandPaletteTables", () => {
	beforeEach(() => {
		useDatabaseStore.setState({ selectedDatabase: "dbstudio", dbType: "pg" });
		useRecentTablesStore.setState(useRecentTablesStore.getInitialState(), true);
	});

	it("finds a table past the first five by typing its name, without `>`", () => {
		render(<Palette mode="all" />);
		expect(optionTexts()).not.toContainEqual(expect.stringMatching(/contributors/));

		search("contributors");

		expect(optionTexts(group("Tables"))).toContainEqual(
			expect.stringMatching(/^contributors/),
		);
	});

	it("prefixes tables outside the default schema and matches on the schema", () => {
		render(<Palette mode="all" />);

		search("events");
		expect(optionTexts()).toContainEqual(expect.stringMatching(/^analytics\.events/));

		search("hr.emp");
		expect(optionTexts()).toContainEqual(expect.stringMatching(/^hr\.employees/));
	});

	it("lists every table, schema-prefixed, in `>` mode", () => {
		render(<Palette mode="tables" />);

		const tables = optionTexts(group("Tables"));
		expect(tables).toHaveLength(TABLES.length);
		expect(tables).toContainEqual(expect.stringMatching(/^hr\.time_off_requests/));
		expect(tables).toContainEqual(expect.stringMatching(/^projects/));
	});

	it("lists the last opened tables, most recent first, while the query is empty", () => {
		const { visitTable } = useRecentTablesStore.getState();
		visitTable("dbstudio", "public.projects");
		visitTable("dbstudio", "hr.employees");
		visitTable("other_db", "public.contributors");

		render(<Palette mode="all" />);

		expect(optionTexts(group("Recent Tables"))).toEqual([
			expect.stringMatching(/^hr\.employees/),
			expect.stringMatching(/^projects/),
			expect.stringMatching(/^\+7 more tables/),
		]);
	});
});

describe("queryStartsTableWord", () => {
	const [, events, , employees, , , , auditLog] = TABLES;

	it("leads with tables whose name, schema or a word of the name starts with the query", () => {
		expect(queryStartsTableWord(events, "events")).toBe(true);
		expect(queryStartsTableWord(events, "Analytics")).toBe(true);
		expect(queryStartsTableWord(employees, "hr.emp")).toBe(true);
		expect(queryStartsTableWord(auditLog, "audit")).toBe(true);
	});

	it("leaves commands first when the query only matches inside a word", () => {
		// "ai" sits inside "daily" and "audit"; it means the AI commands.
		expect(queryStartsTableWord(TABLES[0], "ai")).toBe(false);
		expect(queryStartsTableWord(auditLog, "ai")).toBe(false);
		expect(queryStartsTableWord(events, " ")).toBe(false);
	});
});
