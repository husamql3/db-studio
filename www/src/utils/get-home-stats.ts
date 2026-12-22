import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { SITE } from "@/lib/site";

export type Week = { start: string; count: number };

/** The npm package's first publication; npm counts its downloads from here on. */
const NPM_FIRST_PUBLISHED = "2025-10-28";

const githubRepo = z.object({ stargazers_count: z.number(), forks_count: z.number() });

const npmRange = z.object({
	downloads: z.array(z.object({ downloads: z.number(), day: z.string() })),
});

const npmPoint = z.object({ downloads: z.number().int().nonnegative() });

/**
 * The answer of a public stats API, or `null` when it fails or times out: the homepage renders
 * without that number rather than wait or fail.
 */
const fetchStat = async <T>(url: string, schema: z.ZodType<T>, cacheTtl: number) => {
	try {
		const response = await fetch(url, {
			headers: { Accept: "application/json", "User-Agent": "db-studio-website" },
			signal: AbortSignal.timeout(3000),
			// Cloudflare's edge keeps a good answer; errors such as GitHub's hourly rate limit are never cached.
			cf: { cacheTtlByStatus: { "200-299": cacheTtl, "400-599": 0 } },
		});

		if (!response.ok) throw new Error(`HTTP ${response.status}`);

		return schema.parse(await response.json());
	} catch (error) {
		console.error("Home stat unavailable", url, error);

		return null;
	}
};

/** Downloads since the first publication, `null` unless every period answers. */
const getNpmTotal = async () => {
	const end = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
	const firstYear = Number(NPM_FIRST_PUBLISHED.slice(0, 4));
	const endYear = Number(end.slice(0, 4));
	const periods: string[] = [];

	// One request per calendar year keeps each below npm's 18-month limit.
	for (let year = firstYear; year <= endYear; year++) {
		const start = year === firstYear ? NPM_FIRST_PUBLISHED : `${year}-01-01`;
		periods.push(`${start}:${year === endYear ? end : `${year}-12-31`}`);
	}

	const counts = await Promise.all(
		periods.map((period) =>
			fetchStat(
				`https://api.npmjs.org/downloads/point/${period}/${SITE.npmPackage}`,
				npmPoint,
				3600,
			),
		),
	);

	return counts.every((count) => count !== null)
		? counts.reduce((sum, { downloads }) => sum + downloads, 0)
		: null;
};

export const getHomeStats = createServerFn().handler(async () => {
	const [github, npm, npmTotal] = await Promise.all([
		fetchStat(`https://api.github.com/repos/${SITE.githubRepo}`, githubRepo, 86_400),
		fetchStat(
			`https://api.npmjs.org/downloads/range/last-year/${SITE.npmPackage}`,
			npmRange,
			3600,
		),
		getNpmTotal(),
	]);

	// Whole weeks, aligned to end on the latest day, starting at the first week with downloads.
	const days = npm?.downloads.slice(npm.downloads.length % 7) ?? [];
	const weeks: Week[] = [];

	for (let i = 0; i < days.length; i += 7) {
		weeks.push({
			start: days[i].day,
			count: days.slice(i, i + 7).reduce((sum, d) => sum + d.downloads, 0),
		});
	}

	return {
		github: github && { stars: github.stargazers_count, forks: github.forks_count },
		npmTotal,
		npmWeeks: weeks.slice(
			Math.max(
				0,
				weeks.findIndex((w) => w.count > 0),
			),
		),
	};
});
