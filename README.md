# db-studio

<p align="center">
  <img src="assets/icon.png" alt="db-studio icon" width="128" height="128">
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/db-studio"><img src="https://img.shields.io/npm/v/db-studio" alt="npm version"></a>
  <a href="https://www.npmjs.com/package/db-studio"><img src="https://img.shields.io/npm/dm/db-studio" alt="npm downloads"></a>
  <a href="https://github.com/husamql3/db-studio/stargazers"><img src="https://img.shields.io/github/stars/husamql3/db-studio" alt="GitHub stars"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache_2.0-blue.svg" alt="License: Apache 2.0"></a>
  <a href="https://deepwiki.com/husamql3/db-studio"><img src="https://deepwiki.com/badge.svg" alt="Ask DeepWiki"></a>
</p>

<p align="center">
Every database. One studio<br>
Browse tables, edit records, design schemas, and run queries from one UI, launched with a single <code>npx</code> command.
</p>

<p align="center">
  <img src="assets/screenshot.png" alt="db-studio screenshot" width="800">
</p>

## Installation

No installation required:

```bash
npx db-studio
```

db-studio uses `DATABASE_URL` from your shell first. Otherwise it reads the `.env` and `.env.local` files (`.env.local` wins) in the nearest directory, starting from the current one, that has either file; it stops there even if they lack `DATABASE_URL`. Without a URL, paste a connection URL on the Connect page. In a terminal, db-studio opens your browser once it starts; pass `--no-open` to skip that.

Every connection that opens is saved to `~/.dbstudio/connections.json`, readable only by your user, so you can switch between them from the sidebar. The server listens on `127.0.0.1` only; to serve it on your network, set `HOST` and list the hostname or IP you connect through in `ALLOWED_HOSTS`. db-studio then asks for a password: any username, and the password printed at startup or set in `DB_STUDIO_PASSWORD`.

You can also run `db-studio` as a Docker container. Simply run:

```bash
docker build -t db-studio .
docker run --rm -p 127.0.0.1:3333:3333 -v db-studio-config:/home/node/config db-studio
```

Check [Running db studio with Docker](https://dbstudio.sh/docs/docker) to learn more and customize the container.

**As a project script:**

```json
{
	"scripts": {
		"db:studio": "npx db-studio"
	}
}
```

**Flags:**

| Flag                       | Description                                              | Example                                          |
| -------------------------- | -------------------------------------------------------- | ------------------------------------------------ |
| `-e, --env <path>`         | Use only this env file                                   | `npx db-studio --env .env.staging`               |
| `--no-env`                 | Do not read a `.env` or `.env.local` file                | `npx db-studio --no-env`                         |
| `-n, --var-name <name>`    | Read a different environment variable                    | `npx db-studio --var-name MY_DB_URL`             |
| `-p, --port <number>`      | Change the server port (default: 3333)                   | `npx db-studio --port 4000`                      |
| `--host <address>`         | Listen on another address (default: 127.0.0.1)           | `npx db-studio --host 0.0.0.0`                   |
| `-d, --database-url <url>` | Pass the connection string directly                      | `npx db-studio -d "postgresql://localhost/mydb"` |
| `--no-database-url`        | Start on the Connect page, even when a URL is configured | `npx db-studio --no-database-url`                |
| `--sample`                 | Open the sample database instead of a configured one     | `npx db-studio --sample`                         |
| `--open`                   | Open the browser even when output is piped               | `npx db-studio --open`                           |
| `--no-open`                | Do not open the browser                                  | `npx db-studio --no-open`                        |
| `-s, --status`             | Check the configured URL syntax without connecting       | `npx db-studio --status`                         |
| `-v, --version`            | Show the installed version                               | `npx db-studio --version`                        |
| `-h, --help`               | Show all options                                         | `npx db-studio --help`                           |

Full documentation: [dbstudio.sh](https://dbstudio.sh)

## Features

### Databases

- 🐘 PostgreSQL, CockroachDB, MySQL, MariaDB, TiDB, SQL Server, Oracle
- 🪶 SQLite, Turso / libSQL, Cloudflare D1, DuckDB
- 🍃 MongoDB, Redis, ClickHouse
- 🔌 Connect with a single connection URL

### Table Browser

- 📋 Edit cells inline and press Cmd/Ctrl+S to save the active cell and all staged edits
- 🔎 Filter, sort, and paginate rows
- 🔴 Live mode refreshes the grid and highlights changed rows and cells
- 🧾 Row details sheet with keyboard navigation between rows
- 🙈 Hide and reorder columns, saved per table
- 📤 Export tables as CSV, Excel, or JSON

### Records

- ➕ Add records with type-aware forms
- 📥 Bulk insert from CSV, Excel, or JSON
- 🔗 Pick foreign key values from the referenced table
- 🗑️ Delete rows, with force delete for dependent rows

### Schema

- 🏗️ Create and rename tables, with foreign keys
- ✏️ Add and edit columns
- 📇 Create and drop indexes

### Query Runner

- ⌨️ Monaco-powered editor with syntax highlighting and autocomplete
- ✨ Generate, optimize, or fix queries with AI

### AI Assistant

- 💬 Ask questions about your data in plain English
- 🔑 Bring your own key for Gemini, OpenAI, Anthropic, Grok, or OpenRouter

### Everywhere

- ⌘ Command palette to jump to tables and run actions
- 🌗 Light and dark themes
- 📊 Anonymous usage data, off with `DB_STUDIO_TELEMETRY=0`

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development setup. Check the [roadmap](https://dbstudio.sh/roadmap) and [changelog](https://dbstudio.sh/changelog) for what's planned and what shipped.

## License

Apache License 2.0 - see [LICENSE](LICENSE).
