import {
	DATABASE_ENGINES,
	DATABASE_TYPES,
	type DatabaseTypeSchema,
	FOREIGN_KEY_ACTIONS,
	type ProtocolTraits,
} from "@db-studio/shared/types";
import { slug } from "github-slugger";
import type { ComponentType, ReactNode } from "react";
import { SiCloudflare, SiRedis } from "react-icons/si";
import { ClickhouseIcon } from "@/components/ui/svgs/clickhouseIcon";
import { CockroachdbIcon } from "@/components/ui/svgs/cockroachdbIcon";
import { DuckdbIcon } from "@/components/ui/svgs/duckdbIcon";
import { MariadbIconDark } from "@/components/ui/svgs/mariadbIconDark";
import { MongodbWordmarkDark } from "@/components/ui/svgs/mongodbWordmarkDark";
import { MysqlWordmarkDark } from "@/components/ui/svgs/mysqlWordmarkDark";
import { OracleIcon } from "@/components/ui/svgs/oracleIcon";
import { PostgresqlWordmarkDark } from "@/components/ui/svgs/postgresqlWordmarkDark";
import { SQLite } from "@/components/ui/svgs/sqliteWordmark";
import { SqlServer } from "@/components/ui/svgs/sqlServer";
import { TidbIcon } from "@/components/ui/svgs/tidbIcon";
import { TursoWordmarkDark } from "@/components/ui/svgs/tursoWordmarkDark";
import { CLICKHOUSE_PAGE, DUCKDB_PAGE, type EnginePage } from "./engine-pages";

type Protocol = {
	[T in DatabaseTypeSchema]: keyof (typeof DATABASE_ENGINES)[T]["protocols"];
}[DatabaseTypeSchema];

/** A brand's wordmark, or its icon, which the logo grid pairs with the name. */
type Logo =
	| { wordmark: ReactNode }
	| { icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }> };

type Display = Logo & {
	/** A landing page, at its ENGINE_PAGES path. */
	page?: EnginePage;
};

/**
 * How the site shows each URL scheme db-studio connects with. `null` marks a scheme shown under
 * another one of its engine: an alias, or the TLS variant.
 */
const SCHEMES = {
	postgres: null,
	postgresql: { wordmark: <PostgresqlWordmarkDark className="h-9 w-auto" /> },
	cockroachdb: { icon: CockroachdbIcon },
	mysql: { wordmark: <MysqlWordmarkDark className="h-9 w-auto" /> },
	mysql2: null,
	mariadb: { icon: MariadbIconDark },
	tidb: { icon: TidbIcon },
	mssql: { icon: SqlServer },
	sqlserver: null,
	mongodb: { wordmark: <MongodbWordmarkDark className="h-8 w-auto" /> },
	"mongodb+srv": null,
	sqlite: { wordmark: <SQLite className="h-9 w-auto" /> },
	libsql: { wordmark: <TursoWordmarkDark className="h-7 w-auto" /> },
	d1: { icon: SiCloudflare },
	redis: { icon: SiRedis },
	rediss: null,
	duckdb: { icon: DuckdbIcon, page: DUCKDB_PAGE },
	oracle: { icon: OracleIcon },
	clickhouse: { icon: ClickhouseIcon, page: CLICKHOUSE_PAGE },
	clickhouses: null,
} satisfies Record<Protocol, Display | null>;

const isProtocol = (scheme: string): scheme is Protocol => Object.hasOwn(SCHEMES, scheme);

/** Every product db-studio connects to, grouped by engine in `DATABASE_ENGINES` order. */
export const PRODUCTS = DATABASE_TYPES.flatMap((engine) => {
	const { label, protocols } = DATABASE_ENGINES[engine];
	const entries: [string, ProtocolTraits][] = Object.entries(protocols);

	return entries.flatMap(([scheme, traits]) => {
		const display: Display | null = isProtocol(scheme) ? SCHEMES[scheme] : null;
		// Also the heading of its section on /docs/databases.
		const name = traits.label ?? label;
		const docs = { to: "/docs/$", params: { _splat: "databases" }, hash: slug(name) } as const;

		return display
			? [
					{
						...display,
						name,
						scheme,
						engine,
						slug: docs.hash,
						/** Its section on /docs/databases, as link props and as a path. */
						docs,
						docsPath: `/docs/${docs.params._splat}#${docs.hash}`,
					},
				]
			: [];
	});
});

/** The first product of each engine, for prose that names the engines rather than every product. */
export const ENGINE_NAMES = PRODUCTS.filter(
	(product, i) => PRODUCTS[i - 1]?.engine !== product.engine,
).map(({ name }) => name);

export const ENGINE_LIST = new Intl.ListFormat("en").format(ENGINE_NAMES);

const either = (items: readonly string[]) =>
	new Intl.ListFormat("en", { type: "disjunction" }).format(items);

/**
 * What an engine leaves out: what its traits switch off, then its landing page's notes. For its
 * GUI page and its section on /docs/databases.
 */
export const engineLimits = (engine: DatabaseTypeSchema): string[] => {
	const traits = DATABASE_ENGINES[engine];
	const { foreignKeys } = traits;

	const onDelete = foreignKeys && either(foreignKeys.onDelete);
	const onUpdate = foreignKeys && either(foreignKeys.onUpdate);

	const restrictedActions =
		foreignKeys &&
		(foreignKeys.onDelete.length < FOREIGN_KEY_ACTIONS.length ||
			foreignKeys.onUpdate.length < FOREIGN_KEY_ACTIONS.length);

	return [
		...(traits.filterSort ? [] : ["Rows cannot be sorted or filtered."]),
		...(traits.rowMutation ? [] : [traits.rowMutationReason]),
		...(traits.schemaMutation ? [] : ["Tables and columns cannot be created or changed."]),
		...(foreignKeys ? [] : ["There are no foreign keys."]),
		...(restrictedActions
			? [
					onDelete === onUpdate
						? `Foreign keys can only use ${onDelete} on delete and update.`
						: `Foreign keys can only use ${onDelete} on delete and ${onUpdate} on update.`,
				]
			: []),
		...(traits.liveMode ? [] : ["Live mode is not available."]),
		...PRODUCTS.flatMap(
			(product) => (product.engine === engine && product.page?.limits) || [],
		),
	];
};

/** What Live mode does, for every page that describes it. */
export const LIVE_MODE_DOES =
	"refreshes the grid every second and highlights changed rows and cells";

const LIVE_MODE = { title: "Watch data change", text: `Live mode ${LIVE_MODE_DOES}.` };

/** The products with a landing page, its copy completed from the engine's traits. */
export const ENGINE_PAGES = PRODUCTS.flatMap(({ page, name, slug, engine, docs, docsPath }) =>
	page
		? [
				{
					...page,
					name,
					slug,
					docs,
					docsPath,
					path: `/${slug}-gui`,
					highlights: [
						...page.highlights,
						...(DATABASE_ENGINES[engine].liveMode ? [LIVE_MODE] : []),
					],
					limits: engineLimits(engine),
				},
			]
		: [],
);

export type EnginePageContent = (typeof ENGINE_PAGES)[number];

/** The engines without an Indexes tab, as prose. */
export const NO_INDEXES_LIST = new Intl.ListFormat("en").format(
	DATABASE_TYPES.filter((type) => !DATABASE_ENGINES[type].indexes).map(
		(type) => DATABASE_ENGINES[type].label,
	),
);
