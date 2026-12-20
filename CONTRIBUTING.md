# Contributing to db-studio

Thanks for your interest in contributing to db-studio! Whether you want to fix a bug, add a new database engine, improve the UI, or help with documentation, we welcome your contributions.

This guide will walk you through setting up your environment, running the app locally, running tests, and submitting your pull request.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Monorepo Overview](#monorepo-overview)
- [Getting Started](#getting-started)
- [Running Locally](#running-locally)
  - [1. Configure Environment Variables](#1-configure-environment-variables)
  - [2. Initialize Test Data (Optional)](#2-initialize-test-data-optional)
  - [3. Start the Development Stack](#3-start-the-development-stack)
  - [4. Running on a Custom Port (No Sudo)](#4-running-on-a-custom-port-no-sudo)
  - [5. Work on a Single Package](#5-work-on-a-single-package)
  - [6. Useful Portless Commands](#6-useful-portless-commands)
- [Testing and Quality Checks](#testing-and-quality-checks)
  - [Running Tests](#running-tests)
  - [Formatting and Linting](#formatting-and-linting)
  - [Type Checking](#type-checking)
- [Development Workflow](#development-workflow)
  - [Issues](#issues)
  - [Branching](#branching)
  - [Commit Messages](#commit-messages)
  - [Submitting a Pull Request](#submitting-a-pull-request)
- [First-Time Contributors](#first-time-contributors)
- [Quick Reference](#quick-reference)

## Prerequisites

Before starting, install the following tools:

- [Bun](https://bun.sh/) (version 1.4.4 or higher): db-studio uses Bun as its package manager and runtime across the monorepo.
- [Node.js](https://nodejs.org/) (version 20 or higher): required by certain toolchains and CLI utilities.
- Git: for version control.
- [OrbStack](https://docs.orbstack.dev/) (macOS): runs the containers behind the `init-db:*` seed scripts. On Linux and Windows, any Docker engine works.

## Monorepo Overview

db-studio is organized as a Bun and Turborepo monorepo with the following structure:

| Package | Location | Description |
|---|---|---|
| `db-studio` | `packages/server` | Elysia API server and the CLI tool |
| `@db-studio/web` | `packages/web` | React 19 web application (Vite, TanStack Router, TanStack Table) |
| `@db-studio/shared` | `packages/shared` | Shared TypeScript types, Zod schemas, and constants |
| `@db-studio/ui` | `packages/ui` | Reusable UI components and design tokens |
| `@db-studio/proxy` | `packages/proxy` | Cloudflare Workers proxy for AI assistant rate limiting |
| `@db-studio/desktop` | `packages/desktop` | Electron desktop app that runs the server and opens its web app |
| `@db-studio/www` | `www` | Documentation and marketing website |

## Getting Started

1. Fork the [db-studio repository](https://github.com/husamql3/db-studio) on GitHub.
2. Clone your fork locally:

   ```bash
   git clone https://github.com/<your-username>/db-studio.git
   cd db-studio
   ```

3. Install dependencies:

   ```bash
   bun install
   ```

4. Build all packages once:

   ```bash
   bun run build
   ```

## Running Locally

### 1. Configure Environment Variables

Copy the checked-in environment template, then set your database connection string in
`DATABASE_URL`. The template lists an example URL for every engine, and the seed scripts below
write the URL of the database they seed into `.env` for you (the D1 script prints its URL
instead, since it carries your Cloudflare API token).

```bash
cp .env.example .env
```

### 2. Initialize Test Data (Optional)

If you want ready-to-use sample tables and data, we provide database seed scripts:

```bash
bun run init-db:pgsql   # PostgreSQL
bun run init-db:mysql   # MySQL
bun run init-db:mssql   # SQL Server
bun run init-db:mongo   # MongoDB
bun run init-db:sqlite  # SQLite
bun run init-db:libsql  # libSQL server (sqld) in a container
bun run init-db:d1      # Cloudflare D1 (remote, via wrangler; D1_DATABASE, default db-studio-e2e)
bun run init-db:redis   # Redis
bun run init-db:mariadb # MariaDB
bun run init-db:cockroach # CockroachDB
bun run init-db:tidb    # TiDB
bun run init-db:duckdb  # DuckDB
bun run init-db:oracle  # Oracle
bun run init-db:clickhouse # ClickHouse
```

On macOS the scripts run their containers on OrbStack: they start it if it is stopped and use its `orbstack` Docker context without changing your global one. DuckDB and D1 need no container.

A script starts its container if it exists and creates it otherwise. An existing container keeps the image and settings it was created with, so remove it (for example `docker rm -f db-studio-pg`) to apply a new `DB_IMAGE`.

Running one of these commands loads database-specific sample data — for SQL engines this generally includes contributors/projects/contributions tables plus engine-specific data, while MongoDB seeds collections and Redis seeds keys — so you can test features with real data immediately.

### 3. Start the Development Stack

db-studio uses Portless to provide stable local HTTPS addresses instead of raw port numbers.

Before your first run, trust the local Portless certificate authority:

```bash
bunx portless trust
```

Start the full stack with:

```bash
bun run dev
```

Once running, access the services in your browser:

| Service | Address |
|---|---|
| Web App | `https://web.db-studio.localhost` |
| API Server | `https://api.db-studio.localhost` |
| AI Proxy | `https://proxy.db-studio.localhost` |
| Docs Site | `https://www.db-studio.localhost` |

### 4. Running on a Custom Port (No Sudo)

By default, Portless binds to port 443, which may prompt for administrator permissions (`sudo`). If you want to run completely unprivileged without any sudo prompts, start Portless on an unprivileged port such as 1355:

1. Start the Portless proxy on port 1355:

   ```bash
   bunx portless proxy start -p 1355
   ```

2. Run the dev stack with matching URLs:

   ```bash
   DB_STUDIO_PROXY_URL=https://proxy.db-studio.localhost:1355 bun run dev
   ```

3. Open `https://web.db-studio.localhost:1355` in your browser.

### 5. Work on a Single Package

If you only need to work on one part of the codebase, you do not have to run the entire stack:

```bash
bun run dev:web     # React frontend only
bun run dev:server  # Elysia API server only
bun run dev:proxy   # Cloudflare AI proxy only
bun run dev:www     # Documentation site only
bun run dev:desktop # Desktop app (builds the server, then launches Electron)
```

### 6. Useful Portless Commands

- List active routes and their internal ports:
  ```bash
  bunx portless list
  ```
- Stop the background proxy:
  ```bash
  bunx portless proxy stop
  ```

## Testing and Quality Checks

### Running Tests

We use Vitest to run our test suite through Turborepo. Please avoid running bare `bun test`, as Vitest handles our path aliases and mocking setup.

We verify changes with end-to-end runs against a real database rather than unit tests written after the code; see the [E2E scripts](packages/server/e2e/README.md). Add a unit test only as a regression test that fails before your fix, or for isolated logic as described under [Testing in AGENTS.md](AGENTS.md#testing).

- Run all tests across the repository:
  ```bash
  bun run test
  ```

- Run only server tests from the root directory:
  ```bash
  bun run test:server
  ```

- Run a single test file (great for focused development):
  ```bash
  cd packages/server
  bunx vitest run tests/adapters/pg.query-builder.test.ts
  ```

- Run tests in watch mode while editing code:
  ```bash
  cd packages/server
  bun run test:watch
  ```

- Run the server's live suites (`*.live.test.ts`) against the databases `bun run init-db:<engine>`
  starts. A suite runs only when its URL is set: `PG_TEST_URL`, `MYSQL_TEST_URL` and
  `MSSQL_TEST_URL` take the `DATABASE_URL` the script prints, `MONGO_TEST_URL` the server URL
  without a database, and `REDIS_TEST_URL` a database the suite may flush:
  ```bash
  MONGO_TEST_URL=mongodb://127.0.0.1:27017 REDIS_TEST_URL=redis://127.0.0.1:6379/13 bun run test:server
  ```

### Formatting and Linting

We use oxfmt for formatting and oxlint for linting:

```bash
bun run format
```

This formats JS and TS files (configured in `.oxfmtrc.json`), then applies oxlint's automatic fixes and reports what remains (rules in `.oxlintrc.json`). Run `bun run lint` to lint without changing files.

### Type Checking

Verify that TypeScript compiles across all configured packages without errors:

```bash
bun run typecheck
```

Our pre-commit hooks run formatting and linting, type checking, tests, and the project build
(`bun run format && bun run typecheck && bun run test && bun run build`) automatically
before every commit, so checking these locally helps your commits pass on the first try.

## Development Workflow

### Issues

We track work via GitHub issues. Pick an open issue or create one using this naming format:

```text
[<type>]: <short-description>
```

Examples:
- `[FIX]: Fix auth flow`
- `[FEATURE]: Support custom table filters`
- `[STYLE]: Improve sidebar responsiveness`

### Branching

Always create your branch from the `stage` branch (active development lives on `stage`, not `main`):

```bash
git checkout stage
git pull origin stage
git checkout -b <type>/<issue-number>/<short-description>
```

Branch naming convention:
```text
<type>/<issue-number>/<short-description>
```

Examples:
- `fix/142/fix-auth-flow`
- `feat/156/support-custom-filters`
- `docs/168/update-setup-guide`

### Commit Messages

We follow Conventional Commits format:

```text
<type>(<scope>): <short-description>
```

Common types:
- `feat`: new feature
- `fix`: bug fix
- `style`: design or UI adjustments
- `refactor`: code improvements without functional changes
- `docs`: documentation updates
- `test`: adding or fixing tests
- `chore`: maintenance or dependency updates

Common scopes:
- `server`: API server or CLI (older commits say `back`)
- `web`: web frontend (older commits say `front`)
- `shared`: types and schemas
- `ui`: shared UI components
- `www`: marketing and documentation website
- `desktop`: Electron desktop app
- `proxy`: Cloudflare proxy
- `e2e`: end-to-end scripts in `packages/server/e2e`
- `ci`: GitHub workflows
- `deps`: dependency updates
- `release`: version bumps and release notes

Examples:
- `feat(server): add support for json array filtering`
- `fix(web): prevent layout shift on table reload`
- `docs(www): update setup and testing instructions`

### Submitting a Pull Request

1. Push your branch to your fork:
   ```bash
   git push origin <your-branch-name>
   ```
2. Open a Pull Request targeting the `stage` branch.
3. Keep your PR title clear and descriptive, matching your commit format or branch name.
4. Fill in the PR template: describe your changes, why they are needed, link any related issues (such as `Closes #142`), and add before/after screenshots or recordings.
5. Automated CI checks will run project build, oxfmt and oxlint checks, TypeScript type checking, knip, and tests on pull requests targeting `stage` or `main` (and on pushes to `stage`). Maintainers will review your PR and provide feedback.

## First-Time Contributors

If this is your first contribution to db-studio, welcome aboard! Please add your name and email to the [AUTHORS](AUTHORS) file in the root directory:

```text
Your Name <your-email@example.com>
```

## Quick Reference

| Action | Command |
|---|---|
| Install dependencies | `bun install` |
| Build all packages | `bun run build` |
| Start all services | `bun run dev` |
| Start frontend only | `bun run dev:web` |
| Start server only | `bun run dev:server` |
| Start docs site only | `bun run dev:www` |
| Start the desktop app | `bun run dev:desktop` |
| Format and lint | `bun run format` |
| Type check | `bun run typecheck` |
| Run all tests | `bun run test` |
| Run server tests | `bun run test:server` |
| Seed sample database | `bun run init-db:<engine>` |
| Trust local SSL | `bunx portless trust` |
| List active routes | `bunx portless list` |
| Stop Portless proxy | `bunx portless proxy stop` |

Thank you for helping make db-studio better! If you ever have questions or need a hand, feel free to ask in GitHub Discussions or open an issue.
