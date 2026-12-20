import { Button } from "@db-studio/ui/button";
import { useActiveConnection } from "@/hooks/use-database-engine";
import type { ApiError } from "@/shared/api";

const BUG_REPORT_URL = "https://github.com/husamql3/db-studio/issues/new";

/**
 * A prefilled bug report for a failure that is db-studio's own: a 5xx other than 503, which is
 * the user's database not answering. It carries the version, engine, status and request ID (the
 * server log and error report carry the same ID), never the error text, which can quote rows.
 */
export const ReportProblemLink = ({ error }: { error: ApiError }) => {
	const dbType = useActiveConnection()?.dbType;
	const { status, requestId } = error;

	if (!status || status < 500 || status === 503) return null;

	const logs = [
		dbType && `Database: ${dbType}`,
		`Status: ${status}`,
		requestId && `Request ID: ${requestId}`,
	]
		.filter(Boolean)
		.join("\n");

	const params = new URLSearchParams({
		template: "bug_report.yml",
		version: import.meta.env.VITE_APP_VERSION,
		logs,
	});

	return (
		<Button
			variant="outline"
			asChild
		>
			<a
				href={`${BUG_REPORT_URL}?${params}`}
				target="_blank"
				rel="noreferrer"
			>
				Report a problem
			</a>
		</Button>
	);
};
