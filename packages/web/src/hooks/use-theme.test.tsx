/**
 * Failure mode: the page keeps a dark color scheme in the light theme, so native controls
 * (spin buttons, scrollbars, date pickers, autofill) stay dark.
 */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { usePersonalPreferencesStore } from "@/stores/personal-preferences.store";
import { useApplyTheme } from "./use-theme";

describe("useApplyTheme", () => {
	it("gives the page the color scheme of the chosen theme", () => {
		usePersonalPreferencesStore.getState().setTheme("light");
		renderHook(useApplyTheme);

		expect(getComputedStyle(document.documentElement).colorScheme).toBe("light");

		act(() => usePersonalPreferencesStore.getState().setTheme("dark"));

		expect(getComputedStyle(document.documentElement).colorScheme).toBe("dark");
	});
});
