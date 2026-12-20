import { readFileSync } from "node:fs";
import path from "node:path";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/_pathlessLayout";
import { useDatabaseStore } from "@/stores/database.store";
import {
	SIDEBAR_DEFAULT_WIDTH,
	usePersonalPreferencesStore,
} from "@/stores/personal-preferences.store";
import { connectTo } from "../../../tests/connection";
import { SidebarWrapper } from "./sidebar-wrapper";

/*
 * Failure modes:
 * - While the sidebar edge is dragged, the content's margin keeps its transition and trails the
 *   pointer by the transition's duration: the rule in index.css that turns it off matches nothing.
 * - A half-screen window (terminal beside the browser) keeps the pinned sidebar's 300px margin,
 *   leaving the grid two columns.
 * - Fixing that writes "hidden" over the saved "pinned" preference, so widening the window again
 *   leaves the sidebar closed.
 * - On a narrow window the sidebar, once opened, pushes the grid instead of overlaying it, or
 *   cannot be dismissed with Escape or by picking a table.
 * - Cmd/Ctrl+B does nothing, or does nothing while focus is in an editor or input.
 */

vi.mock("@tanstack/react-router", async (importOriginal) => ({
	...(await importOriginal<typeof import("@tanstack/react-router")>()),
	createFileRoute: () => (options: { component: () => ReactNode }) => ({ options }),
	Navigate: () => null,
	Outlet: () => (
		<>
			<p>grid</p>
			<textarea aria-label="editor" />
		</>
	),
	useLocation: ({ select }: { select: (location: { pathname: string }) => string }) =>
		select({ pathname: "/table/contributions" }),
	useNavigate: () => () => {},
	useParams: () => undefined,
	useSearch: () => undefined,
	Link: () => null,
}));

vi.mock("@/components/nav-rail", () => ({ NavRail: () => null }));

vi.mock("@/components/sidebar/sidebar", () => ({
	Sidebar: () => (
		<SidebarWrapper>
			<a href="#contributions">contributions</a>
		</SidebarWrapper>
	),
}));

let viewportWidth = 1280;
const mediaListeners = new Set<() => void>();

const resizeTo = (width: number) => {
	viewportWidth = width;
	act(() => {
		for (const listener of mediaListeners) listener();
	});
};

Object.defineProperty(window, "matchMedia", {
	configurable: true,
	value: (query: string) => {
		const maxWidth = Number(/max-width:\s*(\d+)px/.exec(query)?.[1] ?? Number.NaN);

		return {
			media: query,
			get matches() {
				return viewportWidth <= maxWidth;
			},
			addEventListener: (_: string, listener: () => void) => mediaListeners.add(listener),
			removeEventListener: (_: string, listener: () => void) =>
				mediaListeners.delete(listener),
		};
	},
});

// SAFETY: the router mock above returns the route options, and the layout route has a component.
const Layout = Route.options.component as () => ReactNode;

const renderLayout = () => {
	// The layout's sample-database guide reads the connection state; with no server, it stays empty.
	const queryClient = new QueryClient({ defaultOptions: { queries: { enabled: false } } });

	render(
		<QueryClientProvider client={queryClient}>
			<Layout />
		</QueryClientProvider>,
	);

	return {
		// SAFETY: the outlet renders inside the layout's content <div>.
		content: () => screen.getByText("grid").parentElement as HTMLElement,
		sidebarState: () =>
			document.querySelector("[data-slot=sheet-content]")?.getAttribute("data-state"),
		savedMode: () => usePersonalPreferencesStore.getState().sidebar.mode,
	};
};

describe("sidebar layout", () => {
	beforeEach(() => {
		viewportWidth = 1280;
		connectTo("pg");
		useDatabaseStore.setState({ selectedDatabase: "dbstudio" });
		usePersonalPreferencesStore.setState({
			sidebar: { width: SIDEBAR_DEFAULT_WIDTH, mode: "pinned" },
			narrowSidebarOpen: false,
		});
	});

	it("overlays the sidebar on a half-screen window and keeps the pinned preference", async () => {
		const user = userEvent.setup();
		resizeTo(760);
		const { content, sidebarState, savedMode } = renderLayout();

		expect(content().style.marginLeft).toBe("0px");
		expect(sidebarState()).toBe("closed");

		await user.keyboard("{Control>}b{/Control}");
		expect(sidebarState()).toBe("open");
		expect(content().style.marginLeft).toBe("0px");

		await user.keyboard("{Escape}");
		expect(sidebarState()).toBe("closed");

		await user.keyboard("{Control>}b{/Control}");
		await user.click(screen.getByText("contributions"));
		expect(sidebarState()).toBe("closed");
		expect(savedMode()).toBe("pinned");

		resizeTo(1280);
		expect(sidebarState()).toBe("open");
		expect(content().style.marginLeft).toBe(`${SIDEBAR_DEFAULT_WIDTH}px`);
	});

	it("hides and shows the pinned sidebar with Cmd/Ctrl+B, even from an editor", async () => {
		const user = userEvent.setup();
		const { content, sidebarState, savedMode } = renderLayout();

		expect(content().style.marginLeft).toBe(`${SIDEBAR_DEFAULT_WIDTH}px`);

		await user.keyboard("{Meta>}b{/Meta}");
		expect(sidebarState()).toBe("closed");
		expect(content().style.marginLeft).toBe("0px");
		expect(savedMode()).toBe("hidden");

		await user.click(screen.getByRole("textbox", { name: "editor" }));
		await user.keyboard("{Control>}b{/Control}");
		expect(sidebarState()).toBe("open");
		expect(content().style.marginLeft).toBe(`${SIDEBAR_DEFAULT_WIDTH}px`);
		expect(savedMode()).toBe("pinned");
	});
});

const indexCss = readFileSync(path.resolve(__dirname, "../../index.css"), "utf8");

const whileResizing = /(body:has\([^)]*\)) \.rail-content\s*\{\s*transition: none;/.exec(
	indexCss,
)?.[1];

describe("SidebarWrapper resize", () => {
	it("turns off the content's margin transition while the edge is dragged", () => {
		if (!whileResizing) throw new Error("index.css no longer turns off the transition");
		render(<SidebarWrapper>content</SidebarWrapper>);

		fireEvent.mouseDown(screen.getByTitle("Drag to resize sidebar"), { clientX: 300 });
		const duringDrag = document.body.matches(whileResizing);
		fireEvent.mouseUp(document);

		expect(duringDrag).toBe(true);
		expect(document.body.matches(whileResizing)).toBe(false);
	});
});
