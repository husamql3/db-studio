import { Diamond } from "lucide-react";
import { ColumnKeyIcon } from "@/features/schema";

export const VisualizerLegend = () => (
	<div className="absolute bottom-3 left-3 z-10 flex items-center gap-3 rounded-md border bg-card/95 px-3 py-2 text-xs text-muted-foreground shadow-sm">
		<span className="flex items-center gap-1.5">
			<ColumnKeyIcon column={{ isPrimaryKey: true }} /> Primary key
		</span>
		<span className="flex items-center gap-1.5">
			<ColumnKeyIcon column={{ isForeignKey: true }} /> Foreign key
		</span>
		<span className="flex items-center gap-1.5">
			<Diamond className="size-3 fill-current" /> Required
		</span>
		<span className="flex items-center gap-1.5">
			<Diamond className="size-3" /> Nullable
		</span>
	</div>
);
