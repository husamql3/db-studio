# AGENTS.md

This file provides guidance to coding agents when working with code in this repository.

## Commands

```bash
# Install dependencies
bun install

# Development (starts services through Portless)
bun run dev

# Build all packages
bun run build

# Run all tests
bun run test

# Format (oxfmt) and lint (oxlint), with fixes
bun run format

# Lint only
bun run lint

# Type checking
bun run typecheck

# Seed a local database of one engine (the scripts are listed in the root package.json
# and in CONTRIBUTING.md)
bun run init-db:<engine>  # e.g. init-db:pgsql
bun run init-db:d1        # Cloudflare D1 is remote, via wrangler (D1_DATABASE, default db-studio-e2e)
```

### Running a single test (server package)

```bash
cd packages/server
bun run test                         # all tests
bun run test:watch                   # watch mode
bun run test:coverage                # with coverage
bunx vitest run tests/path/to/file.test.ts  # single file
```

> **Dev URLs**: Frontend (Vite) → `https://web.db-studio.localhost`, API → `https://api.db-studio.localhost`, proxy → `https://proxy.db-studio.localhost`, docs → `https://www.db-studio.localhost`. Production-style local serving uses `https://db-studio.localhost` via the server package `start` script.

## Architecture

This is a **Bun + Turbo monorepo** with these packages:

| Package | Role |
|---------|------|
| `packages/server` | Elysia API server on Node (`@elysiajs/node`) + CLI (`npx db-studio`) |
| `packages/web` | React 19 web app (Vite, TanStack Router/Query/Table) |
| `packages/shared` | Shared types and constants |
| `packages/ui` | shadcn/ui primitives, and the data grid the web app renders with the row and column virtualizers (`useRowVirtualizer`, `useColumnVirtualizer`) the tables grid shares |
| `packages/proxy` | Cloudflare Workers proxy (rate limiting via Upstash Redis) |
| `packages/desktop` | Electron desktop shell: starts the server CLI as a child process and opens its web app |
| `www` | Marketing/docs site (TanStack Start + Fumadocs, deploys to Cloudflare) |

### Server (`packages/server`)

- **CLI entry**: `src/index.ts` runs `main()` from `src/cmd/main.ts`; `src/cmd/` holds only CLI code (`commander` flags such as `--env`/`--no-env`, `--port`, `--host`, `--database-url`/`--no-database-url`, `.env` loading, help and status output).
- **Configuration**: `resolveConfig()` in `src/config.ts` reads the flags, the environment and the `.env` file once (flag, then environment, then `.env`; the database URL is the exception, where `.env` beats the shell, see `startupDatabaseUrl`) into the typed options `createServer()`, the chat routes (proxy URL) and observability (telemetry) take. The CLI then copies `.env` into `process.env` only for what reads it there: the drivers (`PGSSLMODE`, `CLOUDFLARE_API_TOKEN`) and `stateDir()`. `NODE_ENV` switches nothing: `bun run dev` sets `ALLOW_LOOPBACK_ORIGINS`, `DB_STUDIO_TELEMETRY` and `DB_STUDIO_PROXY_URL` instead. One state directory, `stateDir()` (`DB_STUDIO_CONFIG_DIR`, else `~/.dbstudio`), holds the saved connections, the sample database and `telemetry.json`.
- **Elysia app**: `src/app.ts` — creates the app, mounts routes, and serves the frontend build. `.wrap()` runs every request inside its request context (request ID, Sentry span, `server_operation` event); `.onError()` hands every failure to `handleError` in `src/middlewares/error-handler.ts`, which answers with the `ApiError` body.
- **DB connections**: `src/connection-url.ts` parses a connection URL once (engine, host, port, credentials, database, file path) from the `DATABASE_ENGINES` protocol traits. `src/connectors/<engine>.ts` holds each engine's connection code: a connector opens its clients lazily, one per database where the engine has several, and has `ping()` and `close()`; concurrent first calls share one connect attempt. Connect, startup and HTTP request timeouts and pool sizing live in `src/connectors/limits.ts`; `closeClients()` in `src/open-connections.ts` closes a connector and logs `db_pool_closed`. Adapters reach their database only through `connector("<engine>")` from `src/open-connections.ts`, e.g. `connector("pg").pool(db)`.
- **Open connections**: the server can start without a database URL; until one opens, database routes answer 409 and the web app shows `/connect`. Several connections stay open at once, one per browser tab: a tab keeps its `connectionId` in `sessionStorage` and sends it as `X-Connection-Id` on every request, and `src/open-connections.ts`, the registry of open connections (each with its URL, read-only flag and connector), answers from that connection (a request without one gets the latest opened; one naming a closed connection gets 409). The connection is fixed once per request; code outside `/:dbType` routes reads it with its adapter through `requestAdapter()` from `src/adapters/adapter.registry.ts`. Adapters stay connection-agnostic, so keep any per-connection cache keyed by the client, not a module or adapter field. `src/connection.ts` tests a URL before it opens it (the connector's `ping()`, bounded by `STARTUP_TIMEOUT_MS`), reuses an already open URL, and saves it through `src/connections-store.ts` to `~/.dbstudio/connections.json` (`DB_STUDIO_CONFIG_DIR` overrides; owner-only file). Saved URLs never reach the browser: `/connections` returns masked URLs and takes ids. The server listens on `127.0.0.1` (`HOST` or `--host` changes it; a non-loopback address requires a password) and refuses requests whose `Host` header is neither loopback nor listed in `ALLOWED_HOSTS`.
- **Adapters**: `src/adapters/` — one strategy class per engine. PostgreSQL, MySQL, SQL Server, MongoDB, SQLite, Redis, DuckDB, Oracle, and ClickHouse each route through their adapter.
- **Adapter contract**: `src/adapters/adapter.interface.ts` defines `IDbAdapter`, the interface the routes depend on; the key browser's routes (`keys.routes.ts`) depend on `IKeyValueAdapter` from `src/adapters/key-value-adapter.interface.ts` instead.
- **Adapters map**: `src/adapters/adapter.registry.ts` exports `ADAPTERS`, one instance per engine (`satisfies Record<DatabaseTypeSchema, IDbAdapter> & Record<KeyValueEngine, IKeyValueAdapter>`, so typecheck fails until a new engine has one, and until a key-value engine's adapter also browses keys), `isDatabaseType`, `requestAdapter()` (the adapter of the request's connection) and `keyValueAdapter(dbType)` (400 for an engine that is not key-value).
- **Routes**: `src/routes/` — each route file is an Elysia plugin (`new Elysia({ prefix })`). Routes under `/:dbType` `.use(adapterPlugin)` from `src/routes/adapter.plugin.ts`, which validates `:dbType` against `ADAPTERS`, checks it against the request's connection, and adds `dbType` and `adapter` to the context.
- **Errors**: adapters throw `HTTPException(status, { message, cause })` from `src/http-exception.ts` for their own refusals and let driver errors escape to `handleError`, which classifies them with the engine's adapter (see Adapter Pattern). `HTTPException` has no framework dependency; never import Elysia into adapters.

**Multi-database routing pattern**: requests under `/:dbType/*` resolve their adapter through `adapterPlugin`, then handlers call methods on the `adapter` from the context. Routes never branch on database type; database-specific behavior lives inside the adapter classes.

### Frontend (`packages/web`)

- TanStack Router with file-based routing in `src/routes/`
- TanStack Query for server state; Zustand for client state (see [Zustand Stores](#zustand-stores))
- shadcn/ui primitives live in `packages/ui`; Monaco editor for JSON/query editing
- API calls go through `src/shared/api/` — pure transport wrappers over Axios
- App sections (`/table`, `/runner`, `/browser`, …) are listed once in `src/lib/sections.ts` with their label, icon, sidebar, id param and the engines they apply to; the layout guard, nav rail, sidebar, command palette and page-view events read it. Link to a table with `tableLink({ tableName, schemaName }, view?, filters?)` from the same file, never a hand-built path or `tableSchema` search
- The open connection lives in the transport: `setActiveConnection` and `getActiveConnection` in `src/shared/api/client.ts`. Components read it with `useActiveConnection()` and the engine's traits with `useDatabaseEngine()`, both in `src/hooks/use-database-engine.ts`; `useConnections()` gives the saved connections, not the open one
- Cell values: a column's `dataType` (`dataTypesSchema` in `column-info.types.ts`) picks its grid editor and record form input; `src/utils/cell-codec.ts` reads stored values as the grid edits them (`readCellValue`: JSON text, 0/1 booleans) before they are shown, copied or edited, reads typed, pasted and imported text as a column's value (`parseCellText`) and shows values as text (`cellText`, `cellMarker`) for the grid, paste, review, record forms and bulk insert. One import rule differs: CSV has no NULL, so bulk insert reads an empty field and the literal `null` as NULL, where the grid keeps `null` as text

**Feature-first structure** — domain logic lives in `src/features/`, not flat `src/hooks/` or `src/components/`:

```txt
src/
  features/
    query-runner/   — SQL editor, query execution, result display
    schema/         — column list, add/edit column forms, edit-table sheet; the column row
                      (`ColumnFieldsRow`) and `columnFieldSchema` that table-builder reuses
    table-builder/  — create table form, foreign key builder (actions from the engine's `foreignKeys` trait)
    indexes/        — index list, create and drop index
    visualizer/     — schema diagram of tables and foreign keys
    redis-browser/  — Redis key list, per-type value editors, create key; key-type descriptors in `utils/redis-key-types.ts`
    tables/         — table grid, cell editing, pagination, exports; the per-table actions
                      (`useTableActions`) the sidebar menu and the palette both list
    records/        — add record form, bulk insert sheet, FK reference picker
    ai-assistant/   — chat sidebar, hosted quota (useAiQuota)
    connections/    — connect page, connection switcher, the read-only and schema-lock reasons
                      every write and schema change is gated on (`useReadOnlyReason`,
                      `useSchemaLockReason`)
    saved-queries/  — the runner sidebar's saved queries, folders and favorites
    routines/       — functions and procedures list and definition
    logs/           — server log viewer
    settings/       — app settings overlay
  shared/
    api/            — endpoint functions (pure transport wrappers)
    query/          — query-key factories and the table cache refreshes (invalidate-table.ts)
  stores/           — app-wide Zustand: database, overlay registry, preferences, and the
                      runner and assistant requests other features send
  hooks/            — cross-cutting hooks (databases list, engine, theme)
  lib/              — app-wide modules with setup or state: sections, query client, telemetry,
                      Sentry, PostHog, Monaco and theme
  utils/            — React-free helpers more than one feature uses (cell codec, clipboard,
                      TSV, table ids, platform) and app constants
  routes/           — file-based routes; each renders one screen (a feature screen, or a shared
                      placeholder from `components/` such as `NoTableSelected`), and the screen
                      renders its own `<main>`
  components/       — the app shell (`sidebar/`, `nav-rail.tsx`, `command-palette/`) and the
                      widgets features share (copy button, sheet sidebar, discard dialog, filter
                      popup, table sub-screen, the sidebar row, search input and schema select)
```

Each feature folder follows this shape:

```txt
features/[name]/
  components/   — feature-specific React components
  hooks/        — query + mutation hooks scoped to this feature
  stores/       — feature-local Zustand state (if any)
  utils/        — React-free helpers (parsers, codecs, diffs, constants) and their tests
  screens/      — entry-point component rendered by the matching route
  *.types.ts    — types the feature's folders share (if any), such as `tables/table.types.ts`
  index.ts      — public barrel; only export what routes or other features need
```

**Package dependency direction**:

```
web → ui
web → shared
ui  → shared (type imports only, if unavoidable)
server  → shared
proxy   → shared
desktop → shared
www     → shared
```

Features within `packages/web` follow the same rule internally — a feature may import
from `src/shared/`, `src/stores/`, `src/hooks/`, `src/lib/`, `src/utils/`, the shared widgets
in `src/components/` (never the shell, which imports feature barrels) and sibling feature
`index.ts` barrels, but never from a sibling feature's internal files. `shared/`, `stores/`,
`hooks/`, `lib/` and `utils/` import no feature and no component.

### Desktop (`packages/desktop`)

- **Thin shell**: Electron main (`src/main.ts`, bundled to `dist-electron/` by `tsup`, with a sandboxed preload, `src/preload.ts`, that gives `/connect` a native file dialog and dropped-file paths) starts one server child at launch (`src/server.ts`: port 43333 so the origin's localStorage survives restarts, any free port when it is taken, `DB_STUDIO_DESKTOP_PORT` overrides; `--host 127.0.0.1 --no-env --no-database-url`, ready once `/api/connections` answers) and opens a window on `http://127.0.0.1:<port>/`. The preload's API is the `DesktopBridge` type in shared. Links off that origin open in the system browser.
- **Connections**: the web app's `/connect` page handles them, saved by the server in `~/.dbstudio`, so the desktop app and the CLI share one list.
- **Server child**: dev runs `packages/server/dist/index.js` with the system `node`; packaged runs Electron as Node (`ELECTRON_RUN_AS_NODE=1`) against `resources/server`, staged by `scripts/stage-server.mjs` with the target platform's native packages. If it fails to start or exits, the app shows the last output lines and the log path, then quits.
- **Commands**: `bun run dev:desktop` (builds the server, then launches Electron); to package, `bun run build:desktop`, then `bun run --cwd packages/desktop package -- --mac --arch arm64 --arch x64` (also `--win`, `--linux`), as `release-desktop.yml` does. Version follows `packages/server`. macOS builds are signed with the Developer ID certificate (`CSC_LINK`) and notarized when `APPLE_API_KEY`, `APPLE_API_KEY_ID` and `APPLE_API_ISSUER` are set; without them a local package is signed with any Developer ID identity in the keychain and skips notarization. Windows builds are unsigned.

### Shared (`packages/shared`)

Two export paths:
- `@db-studio/shared/types` → `src/types/index.ts`
- `@db-studio/shared/constants` → `src/constants/index.ts`

### Key types

- `DATABASE_TYPES` in `database.types.ts` — the engine ids (`pg`, `mysql`, …) that name the `/:dbType` routes
- `DATABASE_ENGINES` in `database-engines.types.ts` — per-engine traits, each field commented there (label, URL protocols, data model, editor language, and the capability flags the routes and web gate on); web reads it via `useDatabaseEngine()`
- `DataTypes` — the cell variants; `DATA_TYPE_OF_LABEL` in `column-info.types.ts` gives each type label (`StandardizedDataType`) its cell variant, so adapters only label a native type (DuckDB overrides LIST and BIT in `DUCKDB_DATA_TYPES`; MongoDB's BSON table in `mongo.bson.ts` names its own, since a BSON Timestamp is text)
- `FORM_COLUMN_TYPES` and `MONGO_BSON_TYPES` in `column.types.ts` — the column types the add-column and create-table forms offer (category, description, whether it can be an array); `mongo.bson.ts` is keyed by `MONGO_BSON_TYPES`
- `key-browser.types.ts` — the Redis key browser contract: `REDIS_KEY_TYPES`, `redisBytesText` (the bytes-to-text rule), `redisKeyParam`/`redisKeyFromParam` (the empty key is `-` in URLs), `quoteRedisArg` (the runner's quoting), `KEY_DETAILS_PAGE_SIZE`, `KEY_STRING_FULL_BYTES`, `KEY_RAW_CHUNK_BYTES`; every collection value, a set's too, carries `entries`

## Tooling

- **Formatter**: oxfmt (`.oxfmtrc.json`: tabs, 95-char width, sorted imports), JS/TS only.
- **Linter**: oxlint (`.oxlintrc.json`) with the vendored [anti-slop](https://github.com/dmmulroy/anti-slop) rules in `tools/oxlint/anti-slop/` (ours to edit; `UPSTREAM.md` records the source commit; `bun run test:lint-rules` runs their tests). Rules set to `warn` are being worked down; turn one to `error` once it reaches zero. `bun run format` formats and applies lint fixes.
- **Tests**: Vitest (`server`, `web`, `www`). Deliberately minimal — see [Testing](#testing) before adding any.
- **Pre-commit hook**: runs `bun run format && bun run typecheck && bun run test && bun run build` via Husky.
- **CI**: `check.yml` on pushes to `stage` and on PRs to `stage` and `main` (except the `stage` → `main` PR, whose commit the push already checked) — build (without desktop) → oxfmt check, oxlint, typecheck, knip, web and www tests, the lint rule tests, server tests with coverage.

## Conventions

- **Commit format**: `<type>(<scope>): <message>` (e.g., `feat(server): add mysql row insert`); scopes: `server`, `web`, `shared`, `ui`, `www`, `desktop`, `proxy`, `e2e`, `ci`, `deps`, `release` (CONTRIBUTING.md says what each covers)
- **Branch format**: `<type>/<issue-number>/<description>` (e.g., `feat/123/support-mysql`)
- **Release scope**: bump the app version and add a versioned changelog entry only when changes affect the desktop app or db-studio CLI/server, including their bundled web app, shared code, runtime dependencies, or packaging. Website-only changes in `www/`, documentation, and unrelated files do not require an app release; keep the app version unchanged and omit a new versioned changelog entry.
- **App releases (`stage` → `main`)**: before merging app changes, confirm that every user-facing app change since the last release has an entry in `www/src/lib/content/changelog.ts` and that `version` in `packages/server/package.json` matches the new changelog version. Keep entries brief: one short sentence per change, written for users, with no implementation details.
- **Version bump**: derive it from the new changelog entry, not from the size of the diff. Minor (`1.19.0` → `1.20.0`) when `features` has an entry or an improvement changes what users can see or do (a new screen, setting, CLI flag or engine). Patch (`1.19.0` → `1.19.1`) when the entry has only `bugsFixed` or improvements users do not see (speed, dependencies, docs). Major when an existing setup stops working (a removed or renamed CLI flag, a connection URL that no longer parses, a `connections.json` that no longer loads, a dropped Node version); ask before releasing one.
- **Logging**: server code never calls `console.*` outside `src/cmd/` (CLI output). Use `writeOperationalLog(level, event, fields)` from `src/operational-log.ts`: `event` is a fixed `snake_case` name, and anything variable goes in `fields` — never interpolated into the name. Pass errors as `errorFields(error)` (type + driver code); never log a message, connection string, table name or row. Each line already carries `instance_id` and, inside a request, `request_id`, `operation` and `db_type`. The request ID arrives as `X-Request-Id` (the web client sends one), is echoed on the response and in the `ApiError` body, tagged on Sentry reports, and forwarded to the proxy, whose logs go through `writeLog` in `packages/proxy/src/log.ts`.
- **PG specifics**: `$1/$2` placeholders, FK violation code `23503`; implemented in `PgAdapter`
- **MySQL specifics**: backtick identifiers, `?` placeholders, no `RETURNING` clause, FK violation errno `1451`; `mysql2`'s `execute()` requires `as any` cast for `unknown[]` — this is expected, no suppression comment needed; implemented in `MySqlAdapter`
- **MSSQL specifics**: bracket identifiers (`[col]`), `@p0`, `@p1`, … placeholders (`mssqlPlaceholder`), each value bound by the `rows`/`execute` hooks through `request.input`; every statement names its schema (`[dbo].[table]` through `tableRef`, from `DATABASE_ENGINES.mssql.defaultSchema`), so a login whose default schema is another one still reaches the listed tables; implemented in `MsSqlAdapter`
- **MongoDB specifics**: no schema enforcement beyond the `$jsonSchema` validator a created collection gets (`validationAction: "error"`); column changes edit that validator through `editFieldValidator`, keeping its validationAction, and take a BSON type or the type label `getTableColumns` gave the field (anything else is 400); each BSON type's column label, driver class, default reader and grid text live in one table in `mongo.bson.ts`; an `_id` string that names an ObjectId is that ObjectId on every read and write (`withObjectIds` in `src/adapters/mongo/object-id.ts`); a grid filter matches its text and each value it reads as (null, boolean, number, ObjectId); pages by OFFSET through `sql-pagination.ts` with `_id` as the tie-breaker; the runner's JSON payload is validated per operation in `mongo.runner.ts`; "tables" are collections; implemented in `MongoAdapter`.
- **SQLite / libSQL specifics**: one `SqliteAdapter` on `@libsql/client` (`intMode: "bigint"`, rows normalized in `toRows`) serves `sqlite://` files (opened as `file:` URLs) and remote `libsql://` / Turso URLs (`?authToken=`, `?tls=0` for local sqld) under dbType `sqlite`; `PRAGMA foreign_keys` does not persist between requests on a remote server and is a no-op inside a transaction, so the table rebuild in `alterColumn` goes through `client.migrate()`. The adapter only sees the `SqliteClient` interface in `src/sqlite-client.ts` (`fromLibsql` wraps the libSQL client), which answers for what differs between libSQL and D1: `canSuspendForeignKeys`, `SqliteAuthRefused` for a refused token (503), and a failed batch's `statementIndex`. Cloudflare D1 is a third protocol of the same engine: `d1://<account_id>/<database_id>?authToken=<api token>` (or `CLOUDFLARE_API_TOKEN`) goes through `src/d1-client.ts`, which calls the REST `/raw` endpoint, where one batch is one transaction and interactive transactions do not exist. So `updateRecords` is one write batch with a guard after each UPDATE that fails the batch when the UPDATE matched no row. D1 always enforces foreign keys and cannot suspend them, so `alterColumn` returns 400 for a table that other tables, or the table itself, reference. D1's internal `_cf_*` tables refuse every access and are hidden. D1 serializes integers as JSON doubles, so values past 2^53 arrive rounded; select them with `CAST(x AS TEXT)` to read them exactly.
- **Redis specifics**: schemaless key-value store mapped onto six fixed type-tables (`strings`, `hashes`, `lists`, `sets`, `zsets`, `streams`) — one row per key with type-specific value column; logical DBs `0..N-1` (from `CONFIG GET databases`) appear as db-studio databases; pagination is forward-only via `SCAN` (no `prev`: the adapter answers 400; sort and filters: the route answers 400 through its `filterSort: false` trait); cluster mode is rejected at connect time; `executeQuery` runs one redis-cli style command per call (quote-aware tokenizer; input of several lines answers 400) on a connection of its own, lets a reply error escape, and shapes replies via a command-name dispatch table with single-cell JSON fallback; per-type row counts are cached briefly, estimated past `EXACT_COUNT_LIMIT` keys, and dropped by `writeTo`, the one write path; implemented in `RedisAdapter` using `ioredis`, which delegates to `redis.key-types.ts` (the per-type table), `redis.keyspace.ts` (clients, counts, cursors, writes), `redis.key-browser.ts`, `redis.runner.ts` and `redis.server-info.ts`. Schema mutations (create, rename, drop, column changes) return 400 through its `schemaMutation: false` trait.
- **DuckDB specifics**: file-based like SQLite (`duckdb:///abs/path.duckdb` or `duckdb://./rel.duckdb`); one `DuckDBInstance` + connection per file via `@duckdb/node-api`, and every call goes through the connector's `withConnection()`, which serializes access so transactions cannot interleave; the instance checkpoints on every commit (`checkpoint_threshold: "0b"`) because DuckDB cannot replay an `ALTER TABLE` on a table with a `nextval()` default from the WAL; a file locked by another process surfaces as 503; `"ident"` quoting, `?` placeholders; rows go through one boundary (`getRowObjectsJson()`, then safe-range BIGINT/HUGEINT to numbers); keyset pagination as described under the Adapter Pattern; only the current schema (`main`) is listed; identity/serial columns become a `<table>_<column>_seq` sequence default; FK actions CASCADE/SET NULL/SET DEFAULT, ADD COLUMN with UNIQUE/PRIMARY KEY, and ALTER on tables other tables reference return 400; `forceDeleteRecords` uses the ordinary single-statement delete and refuses 400 when dependent rows exist, because DuckDB cannot delete a parent and its children in one atomic transaction; implemented in `DuckDbAdapter`.
- **Oracle specifics**: `oracle://user:pass@host:1521/SERVICE` via `oracledb` in Thin mode (no Instant Client), one pool per open connection; the connected container (`CON_NAME`) is the only database and only the user's own tables (`USER_TABLES`) are listed; every identifier is quoted as stored, so `"ident"` quoting preserves case, and names containing `"` are rejected with 400 because Oracle cannot quote them; `:n` bind placeholders; OFFSET/FETCH pagination with an offset cursor like MSSQL, ordered by the user sort then the primary key (`ROWID` without one); `text` becomes `VARCHAR2(4000)`, not CLOB, so it stays sortable and comparable; DDL auto-commits, so every schema operation is a single statement that cannot half-apply; `oracleServerVersion >= 23ai` gates native `BOOLEAN` and `JSON` (older releases get `NUMBER(1)` and `CLOB`); array columns, ON UPDATE actions and ON DELETE SET DEFAULT return 400; reads return RAW as lower-case hex and RAW values bind through `HEXTORAW`, so a RAW key round-trips; a bulk insert runs `executeMany` with `batchErrors`, whose offset names the failing record; implemented in `OracleAdapter`. Adapter-owned reads return `DATE` and `TIMESTAMP` columns as strings and preserve nine fractional digits. The query runner returns 400 for native temporal result columns because Thin mode converts them to millisecond-only JavaScript `Date` values. Select those columns with `TO_CHAR` and an explicit Oracle format.
- **ClickHouse specifics**: OLAP engine over the HTTP interface via `@clickhouse/client` (`clickhouse://` → http, `clickhouses://` → https, one client per database in `src/connectors/clickhouse.ts`); every request sets `wait_end_of_query = 1` so late server failures reach the API; row counts come from `system.tables.total_rows` (no `count()` scans); `isPrimaryKey` marks sorting-key columns, which are not unique, so pagination is OFFSET-based ordered by user sort, then the sorting key, then `_part`/`_part_offset`; inserts use `JSONEachRow`; grid updates, deletes, and force deletes return 400 because sorting keys cannot identify one row safely, while explicit query-runner mutations remain available and wait with `mutations_sync = 2`; created tables are `MergeTree ORDER BY (<pk>)`, identity/serial columns become `UInt64 DEFAULT generateSnowflakeID()`; no FKs or UNIQUE (400); JSON output quotes 64/128/256-bit integers and decimals so their exact values cross the JavaScript boundary as strings; implemented in `ClickhouseAdapter`.

## Patterns

### File Naming

| Artifact | Convention | Example |
|----------|-----------|---------|
| React hook | `use-[feature].ts` | `use-databases-list.ts` |
| Component | `[feature]-[description].tsx` | `sidebar-list-tables-item.tsx` |
| Store | `[entity].store.ts` | `database.store.ts`, `queries.store.ts` |
| Server route | `[resource].routes.ts` | `tables.routes.ts`, `records.routes.ts` |
| DB adapter | `[db].adapter.ts` | `pg.adapter.ts`, `mysql.adapter.ts` |
| SQL query builder | `[db].query-builder.ts` | `pg.query-builder.ts`, `mssql.query-builder.ts` |
| MongoDB pipeline builder | `mongo.pipeline-builder.ts` | `mongo.pipeline-builder.ts` |
| Type module | `[feature].types.ts` | `column-info.types.ts` |
| Test | `[file-name].test.ts` | `parse-bulk-data.test.ts` |

### Types

**Naming**:
- Schema validators (Zod): `[entity]Schema` → `databaseSchema`
- Inferred types: `[Entity]SchemaType` → `DatabaseSchemaType`, `ColumnInfoSchemaType`
- Constants array: `ALL_CAPS` → `DATABASE_TYPES`

**Pattern** (Zod-first):
```ts
export const databaseSchema = z.object({
  db: z.string(),
});
export type DatabaseSchemaType = z.infer<typeof databaseSchema>;

export const DATABASE_TYPES = ["pg", "mysql"] as const; // the real list names every engine
export const databaseTypeSchema = z.enum(DATABASE_TYPES);
export type DatabaseTypeSchema = z.infer<typeof databaseTypeSchema>;
```

**Exports**: All shared types re-exported from `packages/shared/src/types/index.ts` using `.js` extensions (ESM):
```ts
export * from "./database.types.js";
export * from "./column-info.types.js";
```

**TanStack Table module augmentation** (in `packages/web/src/features/tables/table.types.ts`; a merged declaration must repeat the library's type parameter names, so keep `TData`/`TValue`):
```ts
declare module "@tanstack/react-table" {
  interface ColumnMeta<TData extends RowData, TValue> {
    column?: ColumnInfoSchemaType;
    hasDefault?: boolean;
  }
  // ...TableMeta
}
```

### React Hooks

**Feature hooks** (query, mutation, derived state scoped to one feature):
Location: `packages/web/src/features/[feature]/hooks/use-[name].ts`

**Cross-cutting hooks** (app-wide concerns: databases list, engine, theme):
Location: `packages/web/src/hooks/use-[name].ts`

**Pattern** — return a named object (not a tuple):
```ts
export const useDatabasesList = () => {
  const { data, isLoading } = useQuery({
    queryKey: databaseKeys.list(),
    queryFn: getDatabases, // an endpoint function from src/shared/api/
    select: (response) => response.data.data.databases,
    staleTime: 1000 * 60 * 5,
  });

  return { databases: data, isLoadingDatabases: isLoading };
};
```

**Categories**:
- **Data fetching**: `useQuery` with an endpoint function from `src/shared/api/` and a key from `src/shared/query/`; return the fields under names that say what they hold (`databases`, `isLoadingDatabases`), not the raw query result. An infinite query (`useRedisKeys`, `useRedisKey`) returns its `useInfiniteQuery` result, whose callers page through it
- **Initialization**: derive "initialized" from store state set in effects, not from a ref
- **State helpers**: wrap store + derived logic, expose clean API

### Components

**Export**: named export, PascalCase, same name as file (kebab → Pascal):
```ts
// File: sidebar-list-tables-item.tsx
export const SidebarListTablesItem = ({ tableName, rowCount }: TableInfoSchemaType) => { ... };
```

**Props**: destructure inline, type with imported schema types (no separate `Props` interface):
```ts
export const MyComponent = ({ id, label }: SomeSchemaType) => { ... };
```

**Imports order** (sorted by oxfmt, `sortImports` in `.oxfmtrc.json`):
1. Packages, `@db-studio/*` among them in alphabetical order
2. Local `@/` aliases
3. Relative imports

**className composition**: always via `cn()` utility.

### Zustand Stores

Location: app-wide stores in `packages/web/src/stores/`, a feature's own in `packages/web/src/features/[feature]/stores/`; named `[entity].store.ts`

**Pattern**:
```ts
interface DatabaseStore {
  selectedDatabase: string | null;
  setSelectedDatabase: (db: string | null) => void;
}

export const useDatabaseStore = create<DatabaseStore>()((set) => ({
  selectedDatabase: null,
  setSelectedDatabase: (db) => set({ selectedDatabase: db }),
}));
```

**With persistence**:
```ts
export const useQueriesStore = create<QueriesStore>()(
  persist(
    (set, get) => ({ ... }),
    { name: "dbstudio-queries" }, // localStorage key
  ),
);
```

Rules:
- Updates always produce new objects (immutable pattern via `set`)
- Use `get()` for reading state inside derived/computed functions
- Consumers destructure from the hook; use a selector where a whole-store subscription would re-render each cell or row on every store change (`table-cell.tsx`, `table-cell-wrapper.tsx`, `use-cell-draft.ts`, `table-body-row.tsx`); a grid row takes its cells, selection and the column sizes as props, never the whole table state
- A store holding state of the open connection (selections, edits, open sheets) registers its reset with `onConnectionReset` from `src/stores/connection-reset.ts`; switching connection runs them all

### UI design

`.better-web-ui.md` holds the design context for the web app: who it is for, its tone, and five layout principles (reuse the runner for SQL, `h-8` segmented toolbars, hierarchy through weight and muted color, one sidebar list grammar, one-line empty states). Read it before building or restyling a screen.

### Overlay Registry (`src/stores/overlay.store.ts`)

An overlay (sheet, drawer, modal) opened from outside the component that renders it is
controlled through a single typed registry; never create an ad-hoc `isOpen` boolean in a store
for one. A dialog that one component both opens and renders may keep local state.
The `OverlayId` union in `overlay.store.ts` names every overlay as `<feature>.<overlay>`
(for example `schema.edit-column`, `indexes.drop-index`, `redis-browser.create-key`).

**Usage**:
```ts
const { openOverlay, closeOverlay, isOverlayOpen } = useOverlayStore();

// open
openOverlay("settings.app");

// close
closeOverlay("settings.app");

// check
isOverlayOpen("settings.app");
```

To add a new overlay: add its ID to the `OverlayId` union in `overlay.store.ts`, then
render the overlay component wherever it belongs (route screen or app shell).

An overlay that needs a payload (the column or index it edits) keeps it in its feature store,
next to an `openX(payload)` helper that sets the payload and opens the overlay, such as
`openEditColumn(column)` and `openEditTable(table)` in `schema-edit.store.ts` or
`openDropIndex(index)` in `index-drop.store.ts`, or `openTableDialog("rename" | "delete", table)`
in `features/tables/stores/table-dialog.store.ts`. The schema, index, table-builder, add-record
and Redis create-key forms render inside their sheet, so a form unmounts and resets on close, and
close their overlay once the save succeeds.

### Server Routes (Elysia)

Location: `packages/server/src/routes/[resource].routes.ts`

**Pattern**:
```ts
export const tablesRoutes = new Elysia({ prefix: "/tables" })
  .use(adapterPlugin)

  .get("/", async ({ adapter, query }) => ({ data: await adapter.getTablesList(query.db) }), {
    query: databaseSchema,
  })

  .post(
    "/",
    async ({ adapter, dbType, query, body }) => {
      requireCapability(dbType, "schemaMutation"); // see Unsupported operations
      await adapter.createTable({ tableData: body, db: query.db });
      return { data: `Table ${body.tableName} created successfully` };
    },
    { query: databaseSchema, body: createTableSchema },
  );
```

**Rules**:
- Chain every call on the instance; Elysia infers context and response types through the chain.
- A new plugin's prefix goes in `API_ROOT_RESOURCES` or `API_DB_RESOURCES` (`@db-studio/shared/constants`), which server and web telemetry name requests from; `app.ts` fails typecheck until it does.
- Validation via the route's `query` / `params` / `body` options with the Zod schemas from `@db-studio/shared/types`. A failure reaches `handleError` and answers 400 `{ error: "Validation error", details }`.
- Query values reach the schema as raw strings: `src/app.ts` replaces Elysia's query parser, which JSON-parses `[...]`/`{...}` values and splits on commas.
- DB dispatch via the `adapter` that `adapterPlugin` adds — never switch/if-else on dbType in routes.
- Return the `{ data }` envelope and throw `HTTPException` for failures.
- Return a stream as its body and put its headers on `set.headers`: Elysia on Node drops the headers of a returned chunked `Response`.
- Do not use Elysia's `file()` on Node: it sends `Content-Length` together with chunked encoding.

### Adapter Pattern

**Architecture**: Strategy. Each database is a single class (`PgAdapter`, `MySqlAdapter`, `MsSqlAdapter`, `MongoAdapter`, …) with one instance in `ADAPTERS`. Every adapter extends `BaseAdapter`. The relational engines (PostgreSQL, MySQL, SQL Server, SQLite, DuckDB, Oracle) extend `SqlAdapter<Conn>`, which writes once what they do alike: the grid page (`getTableData`, keyset or OFFSET by the engine's `paging`), record inserts (one INSERT builder on `writeTarget`, naming only the columns a record has so the rest take their DEFAULT), updates and bulk inserts, deletes and force deletes, table creation and the column definition (name, type, auto-increment or DEFAULT, NOT NULL, keys), column adds, alters and drops, renames and drops, related rows of a refused delete, table and column checks, index listing, create and drop, the table list and its row-count policy (also for an unfiltered page total), the query runner, transactions (`runInTransaction`) and the export. Each engine supplies small hooks and dialect fields (`connect`, `rows`, `execute`, `quoteIdentifier`, `placeholder`, `filterDialect`, `paging`, `primaryKey`, `columnNames`, `referencingKeys`, `writeTarget`, `skippedInsertColumns`, `pageSource`, `selectList`, `columnType`, `autoIncrementSql`, `defaultSql`, `addColumnSql`, `renameTableSql`, `tableRef`, `dropTable`, `listIndexes`, `tableEstimates`, `runStatement`, `queryError`, `indexError`, …) and overrides a template only where its semantics differ (SQLite's one-batch writes and table rebuild, the column alters of MySQL, SQL Server and Oracle, DuckDB's force-delete refusal). Read and write through the hooks: `this.connect(db, (conn) => this.rows(conn, sql, values))`, not the connector's pool. ClickHouse (no row updates or deletes, foreign keys or indexes) extends `BaseAdapter` directly. MongoDB and Redis extend `ForeignKeyFreeAdapter`, where a force delete is a plain delete through one `deleteRows` hook. All three write their own `getTableData()`.

**Key files**:
- `src/adapters/adapter.interface.ts` — `IDbAdapter` interface and adapter method contract
- `src/adapters/adapter.interface.ts` request shapes — `DbParams`, `TableParams`, `GetTableDataParams`, and one `<Method>Params` per write (`TableParams` and its body schema type, e.g. `UpdateRecordsParams`): name these instead of inlining `{ tableName; schemaName?; db }`
- `src/adapters/key-value-adapter.interface.ts` — `IKeyValueAdapter`, the key browser's methods, which a key-value engine's adapter implements besides `IDbAdapter`
- `src/adapters/base.adapter.ts` — `BaseAdapter`: `classifyError()` (with the `classifyDriverError` and `queryError` hooks), the methods every engine implements as `abstract`, and 501 defaults for the ones a trait can switch off. `EXACT_COUNT_LIMIT`, past which every engine that counts rows reports an estimate instead of a count, lives here too. The key checks every engine's record writes share (`assertWholeKey` for updates, `deleteKeyColumn` for deletes) live here; `sqlStateStatus`, which only SQL engines use, lives in `sql.adapter.ts`
- `src/adapters/cursor.ts` — `encodeCursor()` / `requireCursor(cursor, schema)`: the validated base64url JSON cursors of every engine; `requireCursor()` answers 400 "Invalid or stale page cursor" for one the engine did not make
- `src/adapters/sql-filters.ts` — the grid's filter conditions for every SQL engine; each builder supplies a `FilterDialect` (quote, LIKE operand, ILIKE strategy) and values bind through a `createBinds()` placeholder closure
- `src/adapters/sql-pagination.ts` — ORDER BY terms (requested sorts, then key tie-breakers in the leading sort's direction) and cursors. PostgreSQL, MySQL, SQLite and DuckDB page by keyset (`paging` is a `KeysetDialect`), ordered after the sorts by the primary key or a row id (`ctid`, `rowid`; a table with neither pages by OFFSET): NULLs last in both directions (MySQL orders by `col IS NULL` first, having no `NULLS LAST`) and a per-column predicate `(c1 after v1) OR (c1 = v1 AND c2 after v2) …`, never a row-value tuple comparison, which cannot mix directions or match NULL. SQL Server, Oracle, ClickHouse and MongoDB page by OFFSET
- `src/adapters/sql.adapter.ts` — `SqlAdapter`: the shared relational templates and their engine hooks
- `src/adapters/foreign-key-free.adapter.ts` — `ForeignKeyFreeAdapter`: deletes and force deletes for an engine without foreign keys (MongoDB, Redis)
- `src/adapters/adapter.registry.ts` — `ADAPTERS`, the adapter of each engine
- `src/adapters/[db]/[db].adapter.ts` — concrete adapter per database
- `src/adapters/[db]/[db].query-builder.ts` — the dialect: its one identifier quote function (every identifier goes through it, escaping the quote character), filter and keyset dialects, the type label of a native type
- `src/adapters/mongo/mongo.pipeline-builder.ts` — the MongoDB `$match` of the grid's filters

**Request flow**:
```
Request → adapterPlugin validates dbType and the request's connection → ADAPTERS[dbType]
  → route calls adapter.someMethod(params)
  → adapter reaches the database through connector("<engine>")
```

**Implementing a method**: an operation the SQL engines share is a template on `SqlAdapter`, and an engine supplies only the hook where it differs:
```ts
// sql.adapter.ts — the template: check the table, then ask the engine
async getTableIndexes({ tableName, schemaName, db }: TableParams) {
  return this.connect(db, async (conn) => {
    await this.requireTable(conn, tableName, schemaName); // 404 for a missing table
    return this.listIndexes(conn, tableName, schemaName); // the engine's hook
  });
}

// pg.adapter.ts — the hook: one catalog read, values bound through the engine's placeholder
protected async listIndexes(conn: PgQueryable, tableName: string, schemaName?: string) {
  return this.rows<ListedIndex>(conn, `SELECT … WHERE i.indrelid = $1::regclass`, [
    qualifiedTable(tableName, schemaName),
  ]);
}
```
Answer a request's mistake with `HTTPException` (`this.tableMissing`, `this.columnMissing`, …) and let driver errors escape to `classifyError`.

**Unsupported operations**: the routes refuse, with `requireCapability(dbType, …)` from `src/routes/adapter.plugin.ts`, what an engine's `DATABASE_ENGINES` traits leave out (`indexes: false`, `serverLogs: false`, `schemaMutation: false`, `cellDefault: false`, `filterSort: false`, `routines: false`, `rowMutation: false` with its `rowMutationReason`), so an adapter does not stub them. The key browser (`/keys`) serves the engines whose `dataModel` is `"key-value"`; `ADAPTERS` fails to typecheck until such an engine's adapter implements `IKeyValueAdapter`.

**Error handling**: let driver errors escape; `handleError` hands each one to `classifyError(e)` of the request's engine (the path's `:dbType`, else the request's connection), so a driver error gets the same status from every method. Each adapter recognises its own driver's errors in `classifyDriverError(e)` (PostgreSQL: SQLSTATE class 08 → 503, 22 → 400, 23 → 409, 42501 → 403; on every engine a constraint violation (duplicate key, foreign key, NOT NULL, CHECK, a MongoDB validator) → 409 and a value the column cannot hold → 400; a read-only refusal → 403 with `READ_ONLY_MESSAGE`; an engine limitation → 400; `indexError` adds only what index DDL alone raises), and `BaseAdapter` adds the socket errors every driver shares (503) and 500 for the rest. Catch a driver error only to do real work: roll back, or turn a specific error into a specific answer (FK violation → `relatedRecords`, missing table → 404). In the query runner a mistake in the user's SQL (syntax, a missing table or column) is 400 on every SQL engine, through the engine's `queryError(e)`.

### How To Add A New Database

1. Create `src/adapters/<dbname>/<dbname>.adapter.ts`, extending `SqlAdapter<Conn>` for a relational engine, else `BaseAdapter`, or `ForeignKeyFreeAdapter` for an engine without foreign keys.
2. Create `src/adapters/<dbname>/<dbname>.query-builder.ts` for SQL databases, or a domain-specific builder like `mongo.pipeline-builder.ts` for non-SQL databases.
3. Add `src/connectors/<dbname>.ts` (its clients, `ping()` and `close()`) and add it to `CONNECTORS` in `src/connectors/index.ts`; the adapter reads it with `connector("<dbname>")`. Add the driver's lazy import to `imports` in `src/drivers.ts` (typecheck fails until you do).
4. Add the adapter to `ADAPTERS` in `src/adapters/adapter.registry.ts`: `<dbname>: new MyAdapter()`.
5. Add `"<dbname>"` to `DATABASE_TYPES` in `packages/shared/src/types/database.types.ts`.
6. Add a `DATABASE_ENGINES` entry in `packages/shared/src/types/database-engines.types.ts` (typecheck fails until you do), filling every field the type requires; each is commented there. An engine with `serverLogs: true` implements `getServerLogs`, which answers `{ available: false, reason }` when the server keeps its log out of reach; one with `routines: true` implements `getRoutines`. The server and web read these fields instead of comparing `dbType` to literals, so do not add new `dbType === "<dbname>"` checks.
7. Add the engine's new URL schemes to `SCHEMES` in `www/src/lib/content/engines.tsx` (typecheck fails until you do). Each scheme shown there is a product that needs a `## <name>` section in `www/content/docs/databases.mdx`, named by its protocol's `label`, else the engine's (www's `engines.test.ts` fails until each has one); the engine's first section also renders `<EngineLimits engine="<dbname>" />`. Then add the engine to the three lists kept by hand: the Databases bullets in `README.md`, the supported list and an example URL in `.env.example`, and the Database Type options in `.github/ISSUE_TEMPLATE/bug_report.yml`.

### Import Aliases

`@/` maps to `./src/` in each package's `tsconfig.json` `paths`, which Vite and Vitest read through `resolve.tsconfigPaths`. `@db-studio/shared` resolves through the `exports` of `packages/shared/package.json` (a `workspace:*` dependency of every package), so a new subpath goes there and nowhere else:

```ts
// packages/web  →  @/ maps to ./src/
import { useDatabaseStore } from "@/stores/database.store";

// cross-package  →  one of the shared package's exports
import type { TableInfoSchemaType } from "@db-studio/shared/types";

// server internal  →  @/ maps to ./src/
import { ADAPTERS } from "@/adapters/adapter.registry.js"; // .js extension required (ESM)
import { PgAdapter } from "@/adapters/pg/pg.adapter.js";     // adapters follow the same rule
```

### Mutation Toast Feedback

Wrap mutation calls with `toast.promise` for consistent loading/success/error feedback.

**Pattern** (`features/schema/hooks/use-add-column.ts`):
```ts
const addColumn = (data: FieldDataType) =>
  toast
    .promise(addColumnMutation(data), {
      loading: "Adding column...",
      success: (message) => message || "Column added successfully",
      error: (error: ApiError) => apiErrorMessage(error, "Failed to add column"),
    })
    .unwrap()
    .then(
      () => true,
      () => false,
    );
```

**Rules**:
- Always use `toast.promise` — never call `toast.success` / `toast.error` manually around mutations
- `success` callback receives the mutation return value; prefer server message with a fallback string
- `toast.promise` returns the toast id at once and never rejects; a hook whose callers await the outcome returns `toast.promise(...).unwrap().then(() => true, () => false)`, or `.unwrap().catch(() => undefined)` when callers read the result (`useRedisKeyMutations` resolves a 412 to `"conflict"` and any other failure to `undefined`), so it never rejects (the toast already reported the failure) and callers branch on it: `if (await createTable(data)) close()`
- `error` callback: `apiErrorMessage(error, fallback)` from `src/shared/api/client.ts` (server details, then message, then the fallback). Every failed request rejects with its `ApiError` (`status`, `details`), registered as TanStack Query's `defaultError` in `src/lib/query-client.ts`, so query and mutation errors are already `ApiError`: type the `mutationFn` parameter instead of passing `useMutation` generics

### Client API (`src/shared/api/`)

Canonical API layer — pure transport wrappers, no React or Zustand:

```txt
src/shared/api/
  client.ts      — two Axios instances (rootApi + api), the active connection, watchRequests()
  connections.ts — open, saved and closed connections
  databases.ts   — database list endpoints
  tables.ts      — table data, schema, export endpoints
  records.ts     — record CRUD endpoints
  query.ts       — SQL query execution endpoint
  redis-keys.ts  — Redis key browser endpoints
  routines.ts    — functions and procedures endpoint
  logs.ts        — server log endpoint
  chat.ts        — AI assistant rate limit and stream URL
  telemetry.ts   — telemetry preference
  index.ts       — barrel re-export
```

Two Axios instances in `client.ts`:
- `rootApi` — unscoped base URL, used for `/databases` etc.
- `api` — scoped to `/{dbType}` of the active connection; `setActiveConnection` moves its base URL. A request without a `db` param sends an empty one, which the engine routes require.

Telemetry and the development request log subscribe with `watchRequests(watcher)`; the transport imports neither.


### Testing

This repo deliberately carries very few unit tests. A large mock-heavy unit suite was deleted
because it could not fail for any bug a user would ever hit. Do not grow it back.

#### Never write unit tests after you write code

Writing tests *after* the implementation only produces tests shaped like the implementation.
They restate the code you just wrote, pass on the first run, and keep passing after you break
the behaviour. If you finished a change and your instinct is "now add a test for it" — don't.
Verify the change with an E2E run instead.

The only tests written after code are **regression tests for a specific reported bug**, and only
when the test fails before the fix and passes after it. If you cannot demonstrate that
red-then-green transition, you do not have a regression test, you have decoration.

#### Prefer E2E tests as the sole testing mechanism

E2E is the default and usually the only testing mechanism here. Use E2E to verify that a complex
feature actually works: drive the real app against a real database (see `scripts/init-db-*.sh`
for seeded instances of each supported engine), perform the user's actual sequence of actions,
and assert on what the user would see.

**Every E2E test must end by producing a verifiable, repeatable artifact.** A test that only
prints "pass" is not evidence. The artifact is the deliverable — a screenshot, a recorded trace,
an exported result set, a dumped table state, a diffable JSON snapshot of the final DB rows.
It must be:

- **Verifiable** — a human can open it and independently confirm the feature worked.
- **Repeatable** — running the test again from the same seeded state produces the same artifact.
  No timestamps, no random IDs, no connection strings, no machine-specific paths baked into it.
  Normalise or redact anything non-deterministic before writing the artifact out.

Write artifacts to a gitignored output directory and name them after the scenario, so a reviewer
can pair a failing run with the exact artifact it produced.

The E2E scripts live in `packages/server/e2e/`; its `README.md` lists each script and how to run
it. `e2e/lib.ts` is the harness that already follows these rules: `inProcessApp` and `startCli`
(plus `launchBrowser` for the web app), `writeArtifact` into the gitignored `e2e/artifacts/`,
`normalize` and `redactUrl`, and the `checks` PASS/FAIL tally. Add a scenario there rather than a
new harness.

#### If you must test a system in isolation, write the failure modes down first

Isolated tests are a last resort, reserved for logic that E2E genuinely cannot reach or cannot
pin down precisely — parsers, SQL and pipeline builders, value formatters, diffing, redaction,
auth token validation.

When you decide an isolated test is warranted, the order is mandatory:

1. **First, write down every way the system could fail.** In the PR description or a comment at
   the top of the test file, enumerate the real failure modes: wrong identifier quoting for a
   dialect, wrong placeholder style, off-by-one in LIMIT/OFFSET, a composite key silently
   matching the wrong row, `null` vs `""` vs `0` vs `false` collapsing into each other, an
   unescaped quote enabling injection, a secret surviving redaction.
2. **Then write the tests**, one per failure mode you listed, each with an expected value you
   derived independently of the implementation.
3. **Then write or fix the code.**

If you cannot name a concrete failure mode, there is no test to write.

#### What makes a test worth keeping

Apply one question to every test: *if I introduced a plausible bug in the code under test, would
this test fail?* If the answer is no, delete it. In particular, never write:

- **Mock theater** — mocking the unit's only collaborator, then asserting the mock's configured
  return value came back out. This proves `vi.fn()` works.
- **Call assertions with no argument checks** — `expect(mockFn).toHaveBeenCalled()`.
- **Pass-through route tests** — asserting a status code for a handler whose whole body is
  `return c.json(await adapter.x())`, where `adapter` is mocked.
- **Store setter/getter tests** — `setFoo(true)` then `expect(foo).toBe(true)`; "starts with
  default values"; "reset() restores defaults".
- **Render-the-prop tests** — rendering a component and asserting a string that was passed in as
  a prop appears on screen, or that clicking calls a `vi.fn()` prop.
- **Tests of what TypeScript already guarantees** — required props, enum membership, field types.
- **Copy-paste families** — the same test duplicated per database type against one shared mock.
- Snapshot tests.

#### Mechanics

- Vitest. `bun run test` at the root runs every package's suite.
- Server: `cd packages/server && bunx vitest run tests/path/to/file.test.ts`.
- Server live suites (`*.live.test.ts`) run against a real engine only when its URL is set:
  `PG_TEST_URL`, `MYSQL_TEST_URL`, `MSSQL_TEST_URL`, `MONGO_TEST_URL`, `REDIS_TEST_URL` (turbo
  passes them to the server's `test` task). Each names its tables, schemas, logins or database
  for its own run and drops them afterwards, so concurrent runs never collide; the Redis suite
  flushes the logical database its URL names (`redis://127.0.0.1:6379/13`), so give each
  concurrent run its own.
- Web: `cd packages/web && bunx vitest run src/path/to/file.test.ts` (happy-dom). Helpers in
  `packages/web/tests/`: `fakeServer(routes, client?)` answers `api` (or `rootApi`) requests and
  returns what was sent, `connectTo(dbType, readOnly?)` opens a connection, `column(name, overrides)`
  builds a column, `<GridCell column row />` renders the grid's cell for a column of one row
  (staging edits under `editScope`), `giveElementsAViewport()` gives every element an 800×600
  viewport so a virtualized grid renders rows.
- Path aliases: see [Import Aliases](#import-aliases).
- Naming: `[file-name].test.ts`, colocated with the source in `packages/web` and `www`;
  under `packages/server/tests/[area]/` for the server.

#### Performance

Benchmark a performance change with `packages/server/e2e/perf.ts` before claiming it; its
header explains the seed database and build snapshots. Compare builds in one interleaved run,
never two separate runs: wall time swings 20–40% between identical builds on a busy machine.
Judge by the layout and style-recalculation counts, best-of-N and the paired change, and run
an identical build against itself first if you need the noise floor. Changes that save database
round trips only show with `PERF_DB_LATENCY_MS` set.
