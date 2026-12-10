import type { FileRoutesByTo } from "@/routeTree.gen";

export const SPONSOR_EMAIL = "dbstudio@ql3.dev";

const SMALL_CELL =
	"text-sm dark:bg-[radial-gradient(50%_80%_at_50%_0%,--theme(--color-foreground/.05),transparent)]";

/** Highest tier first, with how the homepage shows each: higher tiers get larger cells. */
export const sponsorTiers = [
	{
		id: "mythic",
		label: "Mythic sponsors",
		price: "$150/mo",
		/** Slots on the homepage, filled or open. */
		spots: 1,
		height: "h-48",
		cellClass:
			"text-2xl bg-[radial-gradient(60%_90%_at_50%_0%,--theme(--color-brand/.15),transparent)]",
		logoClass: "h-12",
		openLabel: "Your logo here",
	},
	{
		id: "legendary",
		label: "Legendary sponsors",
		price: "$75/mo",
		spots: 2,
		height: "h-40",
		cellClass: SMALL_CELL,
		logoClass: "h-7",
		openLabel: "Your logo here",
	},
	{
		id: "sponsor",
		label: "Sponsors",
		price: "$100 for 12 months",
		spots: 3,
		height: "h-32",
		cellClass: SMALL_CELL,
		logoClass: "h-7",
		openLabel: "Your logo here",
	},
	{
		id: "platform",
		label: "Platform sponsors",
		price: "In kind",
		spots: 2,
		height: "h-32",
		cellClass: SMALL_CELL,
		logoClass: "h-7",
		openLabel: "Offer your platform",
	},
] as const;

export type SponsorTier = (typeof sponsorTiers)[number];

/** One sponsor as stored in the SPONSORS KV namespace, edited in avocado-admin. */
export type Sponsor = {
	id: string;
	name: string;
	url: string;
	tier: SponsorTier["id"];
	/** Upload time of the logo, when there is one; it versions the logo URL. */
	logo?: number;
};

const LOGO_ROUTE = "/api/sponsors/logo/$id" satisfies keyof FileRoutesByTo;

export const sponsorLogoUrl = ({ id, logo }: Sponsor) =>
	`${LOGO_ROUTE.replace("$id", id)}?v=${logo}`;
