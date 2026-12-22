import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TableRecord } from "@/features/tables/table.types";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { connectTo } from "../../../../tests/connection";
import { useLiveModeStore } from "../stores/live-mode.store";
import { useRowDetailsStore } from "../stores/row-details.store";
import { useUpdateCellStore } from "../stores/update-cell.store";
import { LIVE_MAX_CONSECUTIVE_FAILURES, useLiveTable } from "./use-live-table";

describe("useLiveTable", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		useDatabaseStore.setState({ selectedDatabase: "default_db" });
		connectTo("pg");
		useLiveModeStore.getState().reset();
		useUpdateCellStore.getState().clearUpdates();
		useOverlayStore.getState().closeAllOverlays();
		useRowDetailsStore.getState().closeRowDetails();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("polls every 1 second when Live mode is enabled", async () => {
		const refetch = vi.fn().mockResolvedValue({ isError: false });

		renderHook(() =>
			useLiveTable({
				keyColumns: [],
				tableDataRows: [],
				refetchTableData: refetch,
				isEditingCell: false,
			}),
		);

		await act(async () => {
			useLiveModeStore.getState().setLive(true);
		});

		expect(refetch).toHaveBeenCalledTimes(1); // Immediate on toggle

		await act(async () => {
			vi.advanceTimersByTime(1000);
		});
		expect(refetch).toHaveBeenCalledTimes(2);

		await act(async () => {
			vi.advanceTimersByTime(1000);
		});
		expect(refetch).toHaveBeenCalledTimes(3);
	});

	it("pauses Live mode when user begins cell editing", () => {
		const refetch = vi.fn().mockResolvedValue({ isError: false });
		let isEditingCell = false;

		const { rerender } = renderHook(() =>
			useLiveTable({
				keyColumns: [],
				tableDataRows: [],
				refetchTableData: refetch,
				isEditingCell,
			}),
		);

		act(() => {
			useLiveModeStore.getState().setLive(true);
		});
		expect(useLiveModeStore.getState().isLive).toBe(true);

		isEditingCell = true;
		act(() => {
			rerender();
		});

		expect(useLiveModeStore.getState().isLive).toBe(false);
		expect(useLiveModeStore.getState().status).toBe("paused");
	});

	it("pauses Live mode when pending cell updates exist", () => {
		const refetch = vi.fn().mockResolvedValue({ isError: false });

		const { rerender } = renderHook(() =>
			useLiveTable({
				keyColumns: [],
				tableDataRows: [],
				refetchTableData: refetch,
				isEditingCell: false,
			}),
		);

		act(() => {
			useLiveModeStore.getState().setLive(true);
		});
		expect(useLiveModeStore.getState().isLive).toBe(true);

		act(() => {
			useUpdateCellStore.getState().setUpdate({ id: 1 }, "name", "New Name", "Old Name", {
				id: "users",
				keyColumns: ["id"],
			});
		});
		act(() => {
			rerender();
		});

		expect(useLiveModeStore.getState().isLive).toBe(false);
		expect(useLiveModeStore.getState().status).toBe("paused");
	});

	it("pauses Live mode when a record sheet overlay is opened", () => {
		const refetch = vi.fn().mockResolvedValue({ isError: false });

		const { rerender } = renderHook(() =>
			useLiveTable({
				keyColumns: [],
				tableDataRows: [],
				refetchTableData: refetch,
				isEditingCell: false,
			}),
		);

		act(() => {
			useLiveModeStore.getState().setLive(true);
		});

		act(() => {
			useOverlayStore.getState().openOverlay("records.add-record");
		});
		act(() => {
			rerender();
		});

		expect(useLiveModeStore.getState().isLive).toBe(false);
		expect(useLiveModeStore.getState().status).toBe("paused");
	});

	it("pauses Live mode when the row details sheet has unsaved changes", () => {
		const refetch = vi.fn().mockResolvedValue({ isError: false });

		const { rerender } = renderHook(() =>
			useLiveTable({
				keyColumns: [],
				tableDataRows: [],
				refetchTableData: refetch,
				isEditingCell: false,
			}),
		);

		act(() => {
			useLiveModeStore.getState().setLive(true);
			useRowDetailsStore.getState().request(0);
			useRowDetailsStore.getState().setDirty(true);
		});
		rerender();

		expect(useLiveModeStore.getState().isLive).toBe(false);
		expect(useLiveModeStore.getState().status).toBe("paused");
	});

	it("never overlaps slow polls", async () => {
		let resolvePoll: ((result: { isError: boolean }) => void) | undefined;

		const refetch = vi.fn(
			() =>
				new Promise<{ isError: boolean }>((resolve) => {
					resolvePoll = resolve;
				}),
		);

		renderHook(() =>
			useLiveTable({
				keyColumns: [],
				tableDataRows: [],
				refetchTableData: refetch,
				isEditingCell: false,
			}),
		);

		act(() => useLiveModeStore.getState().setLive(true));
		expect(refetch).toHaveBeenCalledTimes(1);
		await act(async () => vi.advanceTimersByTime(3_000));
		expect(refetch).toHaveBeenCalledTimes(1);

		await act(async () => resolvePoll?.({ isError: false }));
		await act(async () => vi.advanceTimersByTime(1_000));
		expect(refetch).toHaveBeenCalledTimes(2);
	});

	it("pulses and sets highlights when data changes during Live mode", () => {
		const refetch = vi.fn().mockResolvedValue({ isError: false });
		let rows: TableRecord[] = [{ id: 1, name: "Alice" }];

		const { rerender } = renderHook(() =>
			useLiveTable({
				keyColumns: ["id"],
				tableDataRows: rows,
				refetchTableData: refetch,
				isEditingCell: false,
			}),
		);

		act(() => {
			useLiveModeStore.getState().setLive(true);
		});

		rows = [
			{ id: 1, name: "Alice Updated" },
			{ id: 2, name: "Bob Inserted" },
		];
		rerender();

		expect(useLiveModeStore.getState().isPulsing).toBe(true);
		expect(useLiveModeStore.getState().highlightedRowIds.has("[2]")).toBe(true);
		expect(useLiveModeStore.getState().highlightedCellKeys.has("[1]:name")).toBe(true);
	});

	it("cleans up Live state on unmount", () => {
		const refetch = vi.fn().mockResolvedValue({ isError: false });

		const { unmount } = renderHook(() =>
			useLiveTable({
				keyColumns: [],
				tableDataRows: [],
				refetchTableData: refetch,
				isEditingCell: false,
			}),
		);

		act(() => {
			useLiveModeStore.getState().setLive(true);
		});

		unmount();
		expect(useLiveModeStore.getState().isLive).toBe(false);
		expect(useLiveModeStore.getState().status).toBe("idle");
	});

	it("stops polling when tab is hidden and polls immediately when tab becomes visible", async () => {
		const refetch = vi.fn().mockResolvedValue({ isError: false });

		renderHook(() =>
			useLiveTable({
				keyColumns: [],
				tableDataRows: [],
				refetchTableData: refetch,
				isEditingCell: false,
			}),
		);

		await act(async () => {
			useLiveModeStore.getState().setLive(true);
		});
		expect(refetch).toHaveBeenCalledTimes(1);

		// Hide tab
		Object.defineProperty(document, "hidden", { value: true, configurable: true });

		await act(async () => {
			vi.advanceTimersByTime(2000);
		});
		// Should not have polled while hidden
		expect(refetch).toHaveBeenCalledTimes(1);

		// Tab becomes visible again
		Object.defineProperty(document, "hidden", { value: false, configurable: true });
		await act(async () => {
			document.dispatchEvent(new Event("visibilitychange"));
		});

		// Should poll immediately upon becoming visible
		expect(refetch).toHaveBeenCalledTimes(2);

		// And resume 1s interval
		await act(async () => {
			vi.advanceTimersByTime(1000);
		});
		expect(refetch).toHaveBeenCalledTimes(3);
	});

	it("cleans up Live state when database switches", () => {
		const refetch = vi.fn().mockResolvedValue({ isError: false });

		const { rerender } = renderHook(() =>
			useLiveTable({
				keyColumns: [],
				tableDataRows: [],
				refetchTableData: refetch,
				isEditingCell: false,
			}),
		);

		act(() => {
			useLiveModeStore.getState().setLive(true);
		});
		expect(useLiveModeStore.getState().isLive).toBe(true);

		act(() => {
			useDatabaseStore.setState({ selectedDatabase: "other_db" });
		});
		act(() => {
			rerender();
		});

		expect(useLiveModeStore.getState().isLive).toBe(false);
		expect(useLiveModeStore.getState().status).toBe("idle");
	});

	it("ignores in-flight poll completion after editing pauses Live mode", async () => {
		let resolvePoll: ((result: { isError: boolean }) => void) | undefined;

		const refetch = vi.fn(
			() =>
				new Promise<{ isError: boolean }>((resolve) => {
					resolvePoll = resolve;
				}),
		);

		let isEditingCell = false;

		const { rerender } = renderHook(() =>
			useLiveTable({
				keyColumns: [],
				tableDataRows: [],
				refetchTableData: refetch,
				isEditingCell,
			}),
		);

		act(() => {
			useLiveModeStore.getState().setLive(true);
		});

		await act(async () => {
			vi.advanceTimersByTime(1000);
		});
		expect(refetch).toHaveBeenCalledTimes(1);

		isEditingCell = true;
		act(() => {
			rerender();
		});
		expect(useLiveModeStore.getState().status).toBe("paused");
		expect(useLiveModeStore.getState().isLive).toBe(false);

		await act(async () => {
			resolvePoll?.({ isError: false });
		});

		expect(useLiveModeStore.getState().status).toBe("paused");
	});

	it("ignores in-flight poll completion after database switch", async () => {
		let resolvePoll: ((result: { isError: boolean }) => void) | undefined;

		const refetch = vi.fn(
			() =>
				new Promise<{ isError: boolean }>((resolve) => {
					resolvePoll = resolve;
				}),
		);

		const { rerender } = renderHook(() =>
			useLiveTable({
				keyColumns: [],
				tableDataRows: [],
				refetchTableData: refetch,
				isEditingCell: false,
			}),
		);

		act(() => {
			useLiveModeStore.getState().setLive(true);
		});

		await act(async () => {
			vi.advanceTimersByTime(1000);
		});
		expect(refetch).toHaveBeenCalledTimes(1);

		act(() => {
			useDatabaseStore.setState({ selectedDatabase: "other_db" });
		});
		act(() => {
			rerender();
		});
		expect(useLiveModeStore.getState().status).toBe("idle");

		await act(async () => {
			resolvePoll?.({ isError: false });
		});

		expect(useLiveModeStore.getState().status).toBe("idle");
	});

	it("stops Live mode after 3 consecutive failed polls instead of polling a dead database forever", async () => {
		const refetch = vi.fn().mockResolvedValue({ isError: true });

		renderHook(() =>
			useLiveTable({
				keyColumns: [],
				tableDataRows: [],
				refetchTableData: refetch,
				isEditingCell: false,
			}),
		);

		await act(async () => useLiveModeStore.getState().setLive(true));
		await act(async () => vi.advanceTimersByTime(1_000));
		expect(useLiveModeStore.getState()).toMatchObject({
			isLive: true,
			status: "disconnected",
		});

		await act(async () => vi.advanceTimersByTime(1_000));
		expect(useLiveModeStore.getState()).toMatchObject({
			isLive: false,
			status: "disconnected",
		});

		await act(async () => vi.advanceTimersByTime(10_000));
		expect(refetch).toHaveBeenCalledTimes(LIVE_MAX_CONSECUTIVE_FAILURES);
	});

	it("stops after polls that throw, too", async () => {
		const refetch = vi.fn().mockRejectedValue(new Error("Network Error"));

		renderHook(() =>
			useLiveTable({
				keyColumns: [],
				tableDataRows: [],
				refetchTableData: refetch,
				isEditingCell: false,
			}),
		);

		await act(async () => useLiveModeStore.getState().setLive(true));

		for (let second = 1; second <= 5; second++) {
			await act(async () => vi.advanceTimersByTime(1_000));
		}

		expect(refetch).toHaveBeenCalledTimes(3);
		expect(useLiveModeStore.getState()).toMatchObject({
			isLive: false,
			status: "disconnected",
		});
	});

	it("keeps polling when a successful poll breaks the run of failures", async () => {
		const refetch = vi
			.fn()
			.mockResolvedValueOnce({ isError: true })
			.mockResolvedValueOnce({ isError: true })
			.mockResolvedValueOnce({ isError: false })
			.mockResolvedValueOnce({ isError: true })
			.mockResolvedValueOnce({ isError: true })
			.mockResolvedValue({ isError: false });

		renderHook(() =>
			useLiveTable({
				keyColumns: [],
				tableDataRows: [],
				refetchTableData: refetch,
				isEditingCell: false,
			}),
		);

		await act(async () => useLiveModeStore.getState().setLive(true));

		for (let poll = 2; poll <= 6; poll++) {
			await act(async () => vi.advanceTimersByTime(1_000));
		}

		expect(refetch).toHaveBeenCalledTimes(6);
		expect(useLiveModeStore.getState()).toMatchObject({ isLive: true, status: "healthy" });
	});

	it("resumes with a fresh set of attempts when Live is turned back on", async () => {
		const refetch = vi.fn().mockResolvedValue({ isError: true });

		renderHook(() =>
			useLiveTable({
				keyColumns: [],
				tableDataRows: [],
				refetchTableData: refetch,
				isEditingCell: false,
			}),
		);

		await act(async () => useLiveModeStore.getState().setLive(true));
		await act(async () => vi.advanceTimersByTime(1_000));
		await act(async () => vi.advanceTimersByTime(1_000));
		expect(useLiveModeStore.getState().isLive).toBe(false);

		await act(async () => useLiveModeStore.getState().setLive(true));
		await act(async () => vi.advanceTimersByTime(1_000));

		expect(refetch).toHaveBeenCalledTimes(5);
		expect(useLiveModeStore.getState()).toMatchObject({
			isLive: true,
			status: "disconnected",
		});
	});
});
