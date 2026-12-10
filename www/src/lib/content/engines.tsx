import {
	DATABASE_ENGINES,
	DATABASE_TYPES,
	type DatabaseTypeSchema,
	FOREIGN_KEY_ACTIONS,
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
	/** Also the heading of its section on /docs/databases. */
	name: string;
	/** A landing page, at its ENGINE_PAGES path. */
	page?: EnginePage;
};

/**
 * How the site shows each URL scheme db-studio connects with. `null` marks a scheme shown under
 * another one of its engine: an alias, or the TLS variant.
 */
const SCHEMES = {
	postgres: null,
	postgresql: {
		name: "PostgreSQL",
		wordmark: <PostgresqlWordmarkDark className="h-9 w-auto" />,
	},
	cockroachdb: { name: "CockroachDB", icon: CockroachdbIcon },
	mysql: { name: "MySQL", wordmark: <MysqlWordmarkDark className="h-9 w-auto" /> },
	mysql2: null,
	mariadb: { name: "MariaDB", icon: MariadbIconDark },
	tidb: { name: "TiDB", icon: TidbIcon },
	mssql: { name: "SQL Server", icon: SqlServer },
	sqlserver: null,
	mongodb: { name: "MongoDB", wordmark: <MongodbWordmarkDark className="h-8 w-auto" /> },
	"mongodb+srv": null,
	sqlite: { name: "SQLite", wordmark: <SQLite className="h-9 w-auto" /> },
	libsql: { name: "Turso", wordmark: <TursoWordmarkDark className="h-7 w-auto" /> },
	d1: { name: "Cloudflare D1", icon: SiCloudflare },
	redis: { name: "Redis", icon: SiRedis },
	rediss: null,
	duckdb: { name: "DuckDB", icon: DuckdbIcon, page: DUCKDB_PAGE },
	oracle: { name: "Oracle", icon: OracleIcon },
	clickhouse: { name: "ClickHouse", icon: ClickhouseIcon, page: CLICKHOUSE_PAGE },
	clickhouses: null,
} satisfies Record<Protocol, Display | null>;

const isProtocol = (scheme: string): scheme is Protocol => Object.hasOwn(SCHEMES, scheme);

/** Every product db-studio connects to, grouped by engine in `DATABASE_ENGINES` order. */
export const PRODUCTS = DATABASE_TYPES.flatMap((engine) =>
	Object.keys(DATABASE_ENGINES[engine].protocols)
		.filter(isProtocol)
		.flatMap((scheme) => {
			const display: Display | null = SCHEMES[scheme];

			return display ? [{ ...display, scheme, engine, slug: slug(display.name) }] : [];
		}),
);

export type Product = (typeof PRODUCTS)[number];

/** The first product of each engine, for prose that names the engines rather than every product. */
export const ENGINE_NAMES = PRODUCTS.filter(
	(product, i) => PRODUCTS[i - 1]?.engine !== product.engine,
).map(({ name }) => name);

export const ENGINE_LIST = new Intl.ListFormat("en").format(ENGINE_NAMES);

const either = (items: readonly string[]) =>
	new Intl.ListFormat("en", { type: "disjunction" }).format(items);

/** What an engine's traits leave out, for its GUI page and its section on /docs/databases. */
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
	];
};

const LIVE_MODE = {
	title: "Watch data change",
	text: "Live mode refreshes the grid every second and highlights changed rows and cells.",
};

/** The products with a landing page, its copy completed from the engine's traits. */
export const ENGINE_PAGES = PRODUCTS.flatMap(({ page, name, slug, engine }) =>
	page
		? [
				{
					...page,
					name,
					slug,
					path: `/${slug}-gui`,
					highlights: [
						...page.highlights,
						...(DATABASE_ENGINES[engine].liveMode ? [LIVE_MODE] : []),
					],
					limits: [...engineLimits(engine), ...page.limits],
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
