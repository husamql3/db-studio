import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConnectUrlForm } from "./connect-url-form";

/*
 * Failure modes:
 * - Fields mode becomes the default, so a pasted URL plus Enter no longer connects.
 * - A template fills nothing, or not the input that connects.
 * - Fields mode submits the raw password, so `@` or `#` in it breaks the URL.
 * - Switching modes throws away what was typed.
 * - A file engine never reaches Connect, or its path is encoded.
 */

const connectUrl = vi.fn();

vi.mock("../hooks/use-connections", () => ({
	useConnect: () => ({
		connectUrl,
		cancelConnectUrl: () => {},
		isConnectingUrl: false,
		urlError: null,
		clearUrlError: () => {},
	}),
}));

const renderForm = () => {
	render(<ConnectUrlForm />);

	return userEvent.setup();
};

describe("ConnectUrlForm", () => {
	beforeEach(() => {
		connectUrl.mockClear();
	});

	it("connects a pasted URL on Enter in the default URL mode", async () => {
		const user = renderForm();

		await user.type(
			screen.getByLabelText("Connection URL"),
			"  mysql://root@localhost/app {Enter}",
		);

		expect(connectUrl).toHaveBeenCalledWith({
			url: "mysql://root@localhost/app",
			readOnly: false,
		});
	});

	it("fills the URL with an engine's template", async () => {
		const user = renderForm();

		await user.click(screen.getByRole("button", { name: "DuckDB" }));

		expect(screen.getByLabelText("Connection URL")).toHaveValue(
			"duckdb:///absolute/path/to/data.duckdb",
		);
	});

	it("connects the encoded URL built from the fields", async () => {
		const user = renderForm();

		await user.click(screen.getByRole("radio", { name: "Fields" }));
		await user.type(screen.getByLabelText("Host"), "db.example.com");
		await user.type(screen.getByLabelText("Username"), "app");
		await user.type(screen.getByLabelText("Password"), "p@ss#1");
		await user.type(screen.getByLabelText("Database"), "shop");
		await user.click(screen.getByRole("switch"));
		await user.click(screen.getByRole("button", { name: "Connect" }));

		expect(connectUrl).toHaveBeenCalledWith({
			url: "postgres://app:p%40ss%231@db.example.com/shop?sslmode=require",
			readOnly: false,
		});
	});

	it("opens a fields connection read-only when Read-only is checked", async () => {
		const user = renderForm();

		await user.click(screen.getByRole("radio", { name: "Fields" }));
		await user.type(screen.getByLabelText("Host"), "db.example.com");
		await user.type(screen.getByLabelText("Database"), "shop");
		await user.click(screen.getByRole("checkbox", { name: "Read-only" }));
		await user.click(screen.getByRole("button", { name: "Connect" }));

		expect(connectUrl).toHaveBeenCalledWith(expect.objectContaining({ readOnly: true }));
	});

	it("masks the password until shown", async () => {
		const user = renderForm();
		await user.click(screen.getByRole("radio", { name: "Fields" }));
		const password = screen.getByLabelText("Password");

		expect(password).toHaveAttribute("type", "password");
		await user.click(screen.getByRole("button", { name: "Show" }));
		expect(password).toHaveAttribute("type", "text");
	});

	it("keeps what was typed in each mode across switches", async () => {
		const user = renderForm();

		await user.type(screen.getByLabelText("Connection URL"), "redis://localhost");
		await user.click(screen.getByRole("radio", { name: "Fields" }));
		await user.type(screen.getByLabelText("Host"), "pg.internal");
		await user.click(screen.getByRole("radio", { name: "URL" }));

		expect(screen.getByLabelText("Connection URL")).toHaveValue("redis://localhost");
		await user.click(screen.getByRole("radio", { name: "Fields" }));
		expect(screen.getByLabelText("Host")).toHaveValue("pg.internal");
	});

	it("connects a SQLite file path picked in Fields mode", async () => {
		const user = renderForm();

		await user.click(screen.getByRole("radio", { name: "Fields" }));
		await user.click(screen.getByLabelText("Engine"));
		await user.click(await screen.findByRole("option", { name: "SQLite" }));
		await user.type(screen.getByLabelText("File path"), "/data/My Shop.db");
		await user.click(screen.getByRole("button", { name: "Connect" }));

		expect(connectUrl).toHaveBeenCalledWith({
			url: "sqlite:///data/My Shop.db",
			readOnly: false,
		});
	});
});
