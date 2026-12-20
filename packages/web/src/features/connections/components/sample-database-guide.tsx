import { Button } from "@db-studio/ui/button";
import { cn } from "@db-studio/ui/utils";
import { Link, useNavigate } from "@tanstack/react-router";
import { Check, RotateCcw, X } from "lucide-react";
import { useOverlayStore } from "@/stores/overlay.store";
import { openInRunner } from "@/stores/runner-request.store";
import { useConnect, useIsSampleConnection } from "../hooks/use-connections";
import { type SampleGuideStep, useSampleGuideStore } from "../stores/sample-guide.store";
import { ResetSampleDialog } from "./reset-sample-dialog";

/** Revenue per customer across three tables, ready to run in the Query Runner. */
const SAMPLE_JOIN_QUERY = `SELECT c.name AS customer,
       c.country,
       COUNT(DISTINCT o.id) AS orders,
       ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
FROM customers c
JOIN orders o ON o.customer_id = c.id
JOIN order_items oi ON oi.order_id = o.id
WHERE o.status <> 'cancelled'
GROUP BY c.id
ORDER BY revenue DESC;`;

const segment = "h-8! rounded-none border-r border-border px-3 font-normal";

const StepMark = ({ step, index }: { step: SampleGuideStep; index: number }) =>
	useSampleGuideStore().done.includes(step) ? (
		<Check
			aria-label="Done"
			className="text-emerald-500"
		/>
	) : (
		<span className="text-muted-foreground">{index}</span>
	);

/**
 * A one-row bar above the sample database's screens: three steps through the grid, the runner
 * and the visualizer, a reset back to the seeded rows, and a dismiss that sticks.
 */
export const SampleDatabaseGuide = () => {
	const isSample = useIsSampleConnection();
	const { dismissed, dismiss, complete } = useSampleGuideStore();
	const { isResettingSample } = useConnect();
	const { openOverlay } = useOverlayStore();
	const navigate = useNavigate();

	if (!isSample || dismissed) return null;

	return (
		<div
			role="region"
			aria-label="Sample database guide"
			className="flex h-8 shrink-0 items-center border-b border-border bg-muted/30 text-xs"
		>
			<span className="border-r border-border px-3 font-medium">Sample database</span>
			<Button
				asChild
				variant="ghost"
				size="sm"
				className={segment}
			>
				<Link
					to="/table/$table"
					params={{ table: "orders" }}
					onClick={() => complete("filter")}
				>
					<StepMark
						step="filter"
						index={1}
					/>
					Filter or edit orders
				</Link>
			</Button>
			<Button
				variant="ghost"
				size="sm"
				className={segment}
				onClick={() => {
					complete("join");
					// Sent after arriving, or a saved query's runner still mounted takes it.
					void navigate({ to: "/runner" }).then(() =>
						openInRunner(SAMPLE_JOIN_QUERY, { run: true }),
					);
				}}
			>
				<StepMark
					step="join"
					index={2}
				/>
				Run a sample JOIN
			</Button>
			<Button
				asChild
				variant="ghost"
				size="sm"
				className={segment}
			>
				<Link
					to="/visualizer"
					onClick={() => complete("visualize")}
				>
					<StepMark
						step="visualize"
						index={3}
					/>
					View relationships
				</Link>
			</Button>
			<div className="ml-auto flex items-center">
				<Button
					variant="ghost"
					size="sm"
					className={cn(segment, "border-l border-r-0")}
					disabled={isResettingSample}
					onClick={() => openOverlay("connections.reset-sample")}
				>
					<RotateCcw />
					Reset sample
				</Button>
				<Button
					variant="ghost"
					size="icon-sm"
					aria-label="Dismiss sample guide"
					className="size-8! rounded-none border-l border-border"
					onClick={dismiss}
				>
					<X />
				</Button>
			</div>
			<ResetSampleDialog />
		</div>
	);
};
