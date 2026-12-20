import "@xyflow/react/dist/style.css";
import { useNavigate } from "@tanstack/react-router";
import {
	Background,
	BackgroundVariant,
	ControlButton,
	Controls,
	type Edge,
	MiniMap,
	ReactFlow,
	ReactFlowProvider,
	useNodesInitialized,
	useNodesState,
	useReactFlow,
} from "@xyflow/react";
import { RotateCcw } from "lucide-react";
import { useQueryState } from "nuqs";
import { useEffect, useMemo, useRef, useState } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import {
	HEADER_HEIGHT,
	ROW_HEIGHT,
	type VisualizerTableNode,
	VisualizerTableNodeView,
} from "@/features/visualizer/components/visualizer-table-node";
import {
	type SchemaFilter,
	VisualizerToolbar,
} from "@/features/visualizer/components/visualizer-toolbar";
import {
	columnHandle,
	type GraphEdge,
	type GraphTable,
	layoutGraph,
	neighbourhood,
	tableWidth,
} from "@/features/visualizer/utils/schema-graph";
import { useSchemaChoice } from "@/hooks/use-schema-choice";
import { useTheme } from "@/hooks/use-theme";
import { tableLink } from "@/lib/sections";
import { CONSTANTS } from "@/utils/constants";

const nodeTypes = { table: VisualizerTableNodeView };

// Keeps the outermost tables clear of the controls and minimap after a fit.
const FIT_PADDING = 0.16;

type CanvasProps = {
	tables: GraphTable[];
	edges: GraphEdge[];
	schemaFilter: SchemaFilter | undefined;
};

const layoutNodes = (tables: GraphTable[], edges: GraphEdge[]): VisualizerTableNode[] => {
	const sized = tables.map((table) => ({
		id: table.id,
		width: tableWidth(table),
		height: HEADER_HEIGHT + table.columns.length * ROW_HEIGHT + 2,
	}));

	const positions = layoutGraph(sized, edges);

	return tables.map((table, i) => ({
		id: table.id,
		type: "table",
		position: positions.get(table.id) ?? { x: 0, y: 0 },
		width: sized[i].width,
		data: {
			table,
			schemaPrefix: undefined,
			active: false,
			dimmed: false,
			highlightedColumns: new Set(),
		},
	}));
};

// Referenced (parent) tables sit on the left, so an edge leaves the referenced column's right
// side and enters the FK column's left side.
const toFlowEdge = (edge: GraphEdge, highlighted: boolean, dimmed: boolean): Edge => ({
	id: edge.id,
	source: edge.target,
	sourceHandle: columnHandle(edge.targetColumn, "right"),
	target: edge.source,
	targetHandle: columnHandle(edge.sourceColumn, "left"),
	type: "smoothstep",
	animated: highlighted,
	zIndex: highlighted ? 1 : 0,
	style: {
		stroke: highlighted ? "var(--primary)" : "var(--muted-foreground)",
		strokeWidth: highlighted ? 2 : 1.25,
		opacity: dimmed ? 0.15 : highlighted ? 1 : 0.55,
	},
});

// The key belongs to a link, button, open select or menu, not to the focused table.
const handledElsewhere = (event: KeyboardEvent) =>
	event.defaultPrevented ||
	(event.target instanceof Element &&
		event.target.closest("a, button, [role=option], [role=menuitem]") !== null);

const Canvas = ({ tables, edges, schemaFilter }: CanvasProps) => {
	const { isDark } = useTheme();
	const navigate = useNavigate();
	const { fitView } = useReactFlow();
	const measured = useNodesInitialized();
	const [focused, setFocused] = useQueryState("table", { defaultValue: "" });
	const [hovered, setHovered] = useState<string | null>(null);
	const { schemaPrefix } = useSchemaChoice(tables, CONSTANTS.ALL_SCHEMAS);

	const initial = useMemo(() => layoutNodes(tables, edges), [tables, edges]);
	const [nodes, setNodes, onNodesChange] = useNodesState(initial);
	const fitted = useRef(false);
	useEffect(() => {
		setNodes(initial);
		fitted.current = false;
	}, [initial, setNodes]);

	const focusedTable = tables.find((table) => table.id === focused);
	const focusedVisible = focusedTable !== undefined;

	// Fit each new layout once: to the table the URL names, else to every table. A click on
	// the canvas then selects without moving the view, since the user is already looking there.
	useEffect(() => {
		if (!measured || fitted.current) return;
		fitted.current = true;
		void fitView(
			focusedVisible
				? { nodes: [{ id: focused }], duration: 400, maxZoom: 1.1 }
				: { padding: FIT_PADDING },
		);
	}, [focused, focusedVisible, measured, fitView]);

	// Pans even when the picked table is already focused, since the user may have panned away.
	const jumpTo = (id: string) => {
		void setFocused(id);
		void fitView({ nodes: [{ id }], duration: 400, maxZoom: 1.1 });
	};

	const openTable = (table: GraphTable) => void navigate(tableLink(table));

	useHotkeys(
		"enter",
		(event) => {
			if (!handledElsewhere(event) && focusedTable) openTable(focusedTable);
		},
		{ enabled: focusedVisible },
	);
	useHotkeys(
		"escape",
		(event) => {
			if (!handledElsewhere(event)) void setFocused(null);
		},
		{ enabled: Boolean(focused) },
	);

	const activeId = hovered ?? (focused || null);
	const near = activeId ? neighbourhood(edges, activeId) : null;

	const displayNodes = nodes.map((node) => ({
		...node,
		data: {
			...node.data,
			schemaPrefix: schemaPrefix(node.data.table.schemaName),
			active: node.id === focused,
			dimmed: near !== null && !near.tables.has(node.id),
			highlightedColumns: near?.columns ?? new Set<string>(),
		},
	}));

	const displayEdges = edges.map((edge) => {
		const highlighted = near?.edgeIds.has(edge.id) ?? false;

		return toFlowEdge(edge, highlighted, near !== null && !highlighted);
	});

	return (
		<div className="flex h-full flex-col">
			<VisualizerToolbar
				tables={tables}
				schemaFilter={schemaFilter}
				onPick={jumpTo}
			/>
			<div className="relative min-h-0 flex-1">
				<ReactFlow
					nodes={displayNodes}
					edges={displayEdges}
					nodeTypes={nodeTypes}
					onNodesChange={onNodesChange}
					onNodeMouseEnter={(_, node) => setHovered(node.id)}
					onNodeMouseLeave={() => setHovered(null)}
					onNodeClick={(_, node) => void setFocused(node.id === focused ? null : node.id)}
					onNodeDoubleClick={(_, node) => openTable(node.data.table)}
					onPaneClick={() => void setFocused(null)}
					nodesConnectable={false}
					colorMode={isDark ? "dark" : "light"}
					minZoom={0.1}
					maxZoom={2}
					proOptions={{ hideAttribution: true }}
					className="bg-background!"
				>
					<Background
						variant={BackgroundVariant.Dots}
						gap={18}
						size={1.5}
					/>
					<Controls
						position="top-right"
						showInteractive={false}
					>
						<ControlButton
							title="Reset layout"
							aria-label="Reset layout"
							onClick={() => {
								setNodes(initial);
								void fitView({ duration: 300, padding: FIT_PADDING });
							}}
						>
							<RotateCcw />
						</ControlButton>
					</Controls>
					<MiniMap
						pannable
						zoomable
					/>
				</ReactFlow>
			</div>
		</div>
	);
};

export const VisualizerCanvas = (props: CanvasProps) => (
	<ReactFlowProvider>
		<Canvas {...props} />
	</ReactFlowProvider>
);
