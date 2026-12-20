import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";

/**
 * Renders `ui` as the root layout of a router opened at `path`, the way the app shell renders
 * the nav rail. `/table/$table` is the only child route, so table params resolve as in the app.
 */
export const renderAtPath = (ui: ReactNode, path = "/") => {
	const rootRoute = createRootRoute({ component: () => ui });
	const tableRoute = createRoute({ getParentRoute: () => rootRoute, path: "/table/$table" });

	const router = createRouter({
		routeTree: rootRoute.addChildren([tableRoute]),
		history: createMemoryHistory({ initialEntries: [path] }),
	});

	return { router, ...render(<RouterProvider router={router} />) };
};
