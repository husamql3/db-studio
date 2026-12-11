import type { RoutineInfoSchemaType } from "@db-studio/shared/types";
import { Toaster } from "@db-studio/ui/sonner";
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDatabaseStore } from "@/stores/database.store";
import { fakeServer } from "../../../../tests/api";
import { connectTo } from "../../../../tests/connection";
import { routineSearch } from "../utils/routine-search";
import { RoutinesScreen } from "./routines-screen";

// Monaco does not run in happy-dom.
vi.mock("@/features/query-runner/components/code-editor", () => ({ CodeEditor: () => null }));

const addOne: RoutineInfoSchemaType = {
	routineName: "add_one",
	schemaName: "public",
	routineType: "function",
	signature: "n integer",
	returnType: "integer",
	language: "sql",
	definition:
		"CREATE FUNCTION add_one(n integer) RETURNS integer AS 'SELECT n + 1' LANGUAGE sql;",
};

const renderRoutine = () =>
	render(
		<QueryClientProvider client={new QueryClient()}>
			<NuqsTestingAdapter>
				<TooltipProvider>
					<RoutinesScreen selected={routineSearch(addOne)} />
					<Toaster />
				</TooltipProvider>
			</NuqsTestingAdapter>
		</QueryClientProvider>,
	);

describe("Copy definition", () => {
	beforeEach(() => {
		useDatabaseStore.setState({ selectedDatabase: "main" });
		connectTo("pg");
		fakeServer({ "GET /routines": { data: { data: [addOne] } } });
	});

	// Sonner keeps toasts across renders, and a new Toaster shows the ones still active.
	afterEach(() => {
		toast.dismiss();
		Reflect.deleteProperty(navigator, "clipboard");
	});

	it("confirms once the definition is on the clipboard", async () => {
		const user = userEvent.setup();
		renderRoutine();

		await user.click(
			await screen.findByRole("button", { name: "Copy the routine definition" }),
		);

		expect(await screen.findByText("Routine code copied")).toBeInTheDocument();
		await expect(navigator.clipboard.readText()).resolves.toBe(addOne.definition);
	});

	it("says so when the clipboard refuses the write, instead of confirming", async () => {
		const user = userEvent.setup();
		vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(
			new DOMException("Document is not focused.", "NotAllowedError"),
		);
		renderRoutine();

		await user.click(
			await screen.findByRole("button", { name: "Copy the routine definition" }),
		);

		expect(await screen.findByText("Could not copy to the clipboard")).toBeInTheDocument();
		expect(screen.queryByText("Routine code copied")).not.toBeInTheDocument();
	});

	it("says so on a page without clipboard access, such as plain http from another host", async () => {
		const user = userEvent.setup();
		Object.defineProperty(navigator, "clipboard", {
			configurable: true,
			get: () => undefined,
		});
		renderRoutine();

		await user.click(
			await screen.findByRole("button", { name: "Copy the routine definition" }),
		);

		expect(await screen.findByText("Could not copy to the clipboard")).toBeInTheDocument();
	});
});
