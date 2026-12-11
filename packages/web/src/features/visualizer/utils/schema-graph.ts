import { graphlib, layout } from "@dagrejs/dagre";
import type { SchemaGraphTable } from "@/shared/api";
import { tableId } from "@/utils/table-id";

export type GraphTable = SchemaGraphTable & { id: string };

/** A column row's edge handle: an edge leaves a referenced column right and enters an FK left. */
export const columnHandle = (columnName: string, side: "left" | "right") =>
	`${columnName}-${side === "left" ? "l" : "r"}`;

export type GraphEdge = {
	id: string;
	source: string;
	sourceColumn: string;
	target: string;
	targetColumn: string;
};

/** Turns each FK column into an edge; an FK into a table that is not listed is dropped. */
export const buildSchemaGraph = (tables: SchemaGraphTable[]) => {
	const visible = tables.map((table) => ({ ...table, id: tableId(table) }));

	const edges: GraphEdge[] = visible.flatMap((table) =>
		table.columns.flatMap((column) => {
			const { referencedTable, referencedSchema, referencedColumn } = column;

			if (!referencedTable || !referencedColumn) return [];

			const target = visible.find(
				(t) => t.tableName === referencedTable && t.schemaName === referencedSchema,
			);

			if (!target) return [];

			return {
				id: `${table.id}.${column.columnName}->${target.id}`,
				source: table.id,
				sourceColumn: column.columnName,
				target: target.id,
				targetColumn: referencedColumn,
			};
		}),
	);

	return { tables: visible, edges };
};

/** Left-to-right dagre layout; returns each node's top-left corner. */
export const layoutGraph = (
	nodes: { id: string; width: number; height: number }[],
	edges: GraphEdge[],
) => {
	const graph = new graphlib.Graph();
	graph.setDefaultEdgeLabel(() => ({}));
	graph.setGraph({ rankdir: "LR", ranksep: 160, nodesep: 60 });

	for (const node of nodes) graph.setNode(node.id, { width: node.width, height: node.height });

	// Reversed so dagre ranks a referenced table left of the tables referencing it.
	for (const edge of edges) graph.setEdge(edge.target, edge.source);
	layout(graph);

	return new Map(
		nodes.map((node) => {
			const { x, y } = graph.node(node.id);

			return [node.id, { x: x - node.width / 2, y: y - node.height / 2 }];
		}),
	);
};

/** The tables, `<table id>.<column>` columns and edges joined to `id` by an FK. */
export const neighbourhood = (edges: GraphEdge[], id: string) => {
	const tables = new Set([id]);
	const columns = new Set<string>();
	const edgeIds = new Set<string>();

	for (const edge of edges) {
		if (edge.source !== id && edge.target !== id) continue;
		tables.add(edge.source).add(edge.target);
		columns
			.add(`${edge.source}.${edge.sourceColumn}`)
			.add(`${edge.target}.${edge.targetColumn}`);
		edgeIds.add(edge.id);
	}

	return { tables, columns, edgeIds };
};

export const tableWidth = (table: SchemaGraphTable) => {
	const longest = Math.max(
		table.tableName.length,
		...table.columns.map((c) => c.columnName.length + c.dataTypeLabel.length + 4),
	);

	return Math.min(Math.max(longest * 7.5 + 72, 220), 420);
};
