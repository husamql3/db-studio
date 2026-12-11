import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { rootApi } from "@/shared/api/client";
import { fakeServer } from "../../../../tests/api";
import { ConnectUrlForm } from "./connect-url-form";

/*
 * Failure modes:
 * - In Fields mode, an engine without read-only sessions keeps Read-only ticked and enabled, so
 *   the user believes a writable connection refuses writes.
 * - The flag sent differs from what the checkbox shows.
 */

const renderForm = () => {
	const sent = fakeServer(
		{ "POST /connections": { data: { data: { connections: [], active: null } } } },
		rootApi,
	);

	const router = createRouter({ routeTree: createRootRoute({ component: ConnectUrlForm }) });

	render(
		<QueryClientProvider client={new QueryClient()}>
			<RouterProvider router={router} />
		</QueryClientProvider>,
	);

	return sent;
};

describe("ConnectUrlForm read-only", () => {
	it("refuses Read-only for a Fields engine without read-only sessions", async () => {
		const sent = renderForm();
		const user = userEvent.setup();

		await user.click(await screen.findByRole("radio", { name: "Fields" }));
		await user.click(screen.getByRole("checkbox", { name: /Read-only/ }));
		await user.click(screen.getByLabelText("Engine"));
		await user.click(await screen.findByRole("option", { name: "SQL Server" }));

		const checkbox = screen.getByRole("checkbox", { name: /Read-only/ });
		expect(checkbox).not.toBeChecked();
		expect(checkbox).toBeDisabled();
		expect(screen.getByText("(not supported)")).toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Connect" }));

		await waitFor(() => expect(sent).toHaveLength(1));
		expect(sent[0]?.body).toMatchObject({ readOnly: false });
	});
});
