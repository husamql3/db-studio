import { Diamond } from "lucide-react";
import { ColumnKeyIcon } from "@/features/schema";

export const VisualizerLegend = () => (
	<div className="hidden items-center gap-3 px-3 text-xs text-muted-foreground lg:flex">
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
