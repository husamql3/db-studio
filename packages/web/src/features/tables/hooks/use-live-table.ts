import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";
import { useIsRecordFormOpen } from "@/features/records";
import type { TableRecord } from "@/features/tables/table.types";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useDatabaseStore } from "@/stores/database.store";
import { useLiveModeStore } from "../stores/live-mode.store";
import { useRowDetailsStore } from "../stores/row-details.store";
import { useUpdateCellStore } from "../stores/update-cell.store";
import { diffTableRows } from "../utils/table-diff";

const LIVE_POLL_INTERVAL_MS = 1000;

/** Consecutive failed polls after which Live mode stops instead of polling a dead database. */
export const LIVE_MAX_CONSECUTIVE_FAILURES = 3;

interface UseLiveTableProps {
	/** The columns that identify a row, so a changed row is told from a new one. */
	keyColumns: string[];
	tableDataRows: TableRecord[];
	/** React Query's refetch: a failed fetch resolves with isError instead of rejecting. */
	refetchTableData: () => Promise<{ isError: boolean }>;
	isEditingCell: boolean;
}

export const useLiveTable = ({
	keyColumns,
	tableDataRows,
	refetchTableData,
	isEditingCell,
}: UseLiveTableProps) => {
	const canLiveMode = useDatabaseEngine()?.liveMode ?? false;

	const isLive = useLiveModeStore((state) => state.isLive);

	const { pauseLive, stopLiveDisconnected, setStatus, triggerPulse, setHighlights, reset } =
		useLiveModeStore.getState();

	const { selectedDatabase } = useDatabaseStore();
	const hasDrafts = useUpdateCellStore((state) => state.updates.size > 0);
	const isRowDetailsDirty = useRowDetailsStore((state) => state.isDirty);
	const isRecordFormOpen = useIsRecordFormOpen();

	const isEditing = isEditingCell || hasDrafts || isRecordFormOpen || isRowDetailsDirty;

	const prevRowsRef = useRef<TableRecord[] | null>(null);
	const refetchRef = useRef(refetchTableData);
	refetchRef.current = refetchTableData;
	const pollInFlightRef = useRef(false);
	const failedPollsRef = useRef(0);

	useEffect(() => {
		if (isLive && isEditing) {
			pauseLive();
		}
	}, [isLive, isEditing, pauseLive]);

	useEffect(() => {
		if (isLive && prevRowsRef.current !== null) {
			const diff = diffTableRows(prevRowsRef.current, tableDataRows, keyColumns);

			if (diff.hasVisibleChanges) {
				triggerPulse();
				setHighlights(diff.insertedRowIds, diff.changedCellKeys);
			}
		}

		prevRowsRef.current = tableDataRows;
	}, [tableDataRows, isLive, keyColumns, triggerPulse, setHighlights]);

	const onPollFailed = useCallback(() => {
		failedPollsRef.current += 1;

		if (failedPollsRef.current < LIVE_MAX_CONSECUTIVE_FAILURES) {
			setStatus("disconnected");

			return;
		}

		stopLiveDisconnected();
		toast.warning("Live mode stopped", {
			id: "live-mode-disconnected",
			description: "The database is not responding. Click Live to resume.",
		});
	}, [setStatus, stopLiveDisconnected]);

	const executePoll = useCallback(async () => {
		if (document.hidden) return;

		if (isEditing) {
			pauseLive();

			return;
		}

		if (pollInFlightRef.current) return;

		// Leaving Live mode, the table or the database bumps the generation.
		const currentGeneration = useLiveModeStore.getState().generation;
		pollInFlightRef.current = true;

		try {
			const res = await refetchRef.current().catch(() => ({ isError: true }));
			const liveState = useLiveModeStore.getState();

			if (liveState.generation !== currentGeneration) return;

			if (res.isError) {
				onPollFailed();
			} else {
				failedPollsRef.current = 0;
				setStatus("healthy");
			}
		} finally {
			pollInFlightRef.current = false;
		}
	}, [isEditing, pauseLive, onPollFailed, setStatus]);

	useEffect(() => {
		if (!isLive || !canLiveMode) {
			return;
		}

		// Turning Live on (again) gives the database a fresh set of attempts.
		failedPollsRef.current = 0;
		executePoll();

		const intervalId = setInterval(() => {
			executePoll();
		}, LIVE_POLL_INTERVAL_MS);

		return () => {
			clearInterval(intervalId);
		};
	}, [isLive, canLiveMode, executePoll]);

	useEffect(() => {
		if (!isLive || !canLiveMode) return;

		const handleVisibilityChange = () => {
			if (!document.hidden) executePoll();
		};

		document.addEventListener("visibilitychange", handleVisibilityChange);

		return () => {
			document.removeEventListener("visibilitychange", handleVisibilityChange);
		};
	}, [isLive, canLiveMode, executePoll]);

	useEffect(() => {
		return () => {
			reset();
		};
	}, [selectedDatabase, reset]);
};
