import { Button } from "@db-studio/ui/button";
import { Spinner } from "@db-studio/ui/spinner";
import { Database } from "lucide-react";
import { useConnect } from "../hooks/use-connections";

/** Opens the bundled SQLite shop in one click, for a first look without a database of one's own. */
export const TrySampleDatabaseButton = ({ variant }: { variant: "outline" | "ghost" }) => {
	const { connectSample, isConnectingSample } = useConnect();

	return (
		<Button
			type="button"
			variant={variant}
			size="sm"
			disabled={isConnectingSample}
			onClick={() => void connectSample()}
		>
			{isConnectingSample ? <Spinner size="size-3" /> : <Database />}
			Try sample database
		</Button>
	);
};
