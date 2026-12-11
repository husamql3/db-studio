import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { TooltipProvider } from "@db-studio/ui/tooltip";
import { fireEvent, render, screen } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { FormProvider, useForm } from "react-hook-form";
import { afterEach, describe, expect, it, vi } from "vitest";
import { column } from "../../../../tests/column";
import { AddRecordField } from "./add-record-field";

const avatar = (overrides: Partial<ColumnInfoSchemaType> = {}) =>
	column("avatar", { dataTypeLabel: "bytea", ...overrides });

const Harness = ({
	col,
	defaultValues,
}: {
	col: ColumnInfoSchemaType;
	defaultValues: Record<string, string>;
}) => {
	const methods = useForm({ defaultValues });

	return (
		<NuqsTestingAdapter>
			<FormProvider {...methods}>
				<AddRecordField
					{...col}
					hideLabel
				/>
				<output aria-label="form value">{methods.watch(col.columnName)}</output>
			</FormProvider>
		</NuqsTestingAdapter>
	);
};

describe("AddRecordField — binary columns", () => {
	// A file picker's value is a File, which the JSON body sends as `{}`, overwriting the bytes.
	it("edits stored bytes as text", () => {
		render(
			<Harness
				col={avatar()}
				defaultValues={{ avatar: "\\x89504e47" }}
			/>,
		);

		const input = screen.getByRole<HTMLInputElement>("textbox", { name: "avatar" });
		expect(input.value).toBe("\\x89504e47");

		fireEvent.change(input, { target: { value: "\\x00ff" } });

		expect(screen.getByRole("status", { name: "form value" }).textContent).toBe("\\x00ff");
	});
});

describe("AddRecordField — DATE columns", () => {
	const day = column("day", { dataType: "date", dataTypeLabel: "date" });

	afterEach(() => {
		vi.useRealTimers();
	});

	// East of UTC, the ISO instant of local midnight is the previous day.
	it("writes TODAY as the local day east of UTC", () => {
		process.env.TZ = "Europe/Istanbul";
		vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 10, 10, 10, 0) });
		render(
			<Harness
				col={day}
				defaultValues={{ day: "" }}
			/>,
		);

		fireEvent.click(screen.getByRole("button", { name: "NULL" }));
		fireEvent.click(screen.getByRole("button", { name: "TODAY" }));

		expect(screen.getByRole("status", { name: "form value" }).textContent).toBe("2026-11-10");
	});

	// West of UTC, `new Date("yyyy-mm-dd")` is UTC midnight, the previous local day.
	it("shows a stored day as that day west of UTC", () => {
		process.env.TZ = "America/New_York";
		render(
			<Harness
				col={day}
				defaultValues={{ day: "2026-11-10" }}
			/>,
		);

		expect(screen.getByRole("button", { name: "10/11/2026" })).toBeTruthy();
	});
});

describe("AddRecordField — UUID columns", () => {
	const id = column("id", { dataTypeLabel: "uuid" });

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	// Plain HTTP on a LAN address is not a secure origin, so crypto.randomUUID is missing there.
	it("generates a UUID where crypto.randomUUID is missing", () => {
		const { getRandomValues } = crypto;
		vi.stubGlobal("crypto", { getRandomValues: getRandomValues.bind(crypto) });
		render(
			<TooltipProvider>
				<Harness
					col={id}
					defaultValues={{ id: "" }}
				/>
			</TooltipProvider>,
		);

		fireEvent.click(screen.getByRole("button", { name: "Generate UUID" }));

		expect(screen.getByRole("status", { name: "form value" }).textContent).toMatch(
			/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
		);
	});
});
