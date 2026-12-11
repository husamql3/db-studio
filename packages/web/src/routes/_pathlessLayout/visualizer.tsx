import { createFileRoute } from "@tanstack/react-router";
import { VisualizerScreen } from "@/features/visualizer";

export const Route = createFileRoute("/_pathlessLayout/visualizer")({
	component: VisualizerScreen,
});
