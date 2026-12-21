# Trailhead

A personal, Basecamp-style project manager: projects with to-dos, a message board, chat, docs & files, a schedule, check-ins, a card table, hill charts and a lineup view.

## Stack

- [SvelteKit](https://svelte.dev/docs/kit) (Svelte 5, TypeScript) with `adapter-node`
- SQLite via [Drizzle ORM](https://orm.drizzle.team) and `better-sqlite3`
- ESLint + Prettier, Vitest, `svelte-check`
- GitHub Actions CI (lint, type check, tests, build)

## Getting started

Trailhead needs Node 22 (see `.nvmrc`) and npm. `better-sqlite3` ships prebuilt binaries for common platforms; the build tools below are only needed if it has to compile from source.

### Arch Linux (Omarchy, CachyOS)

```sh
# Node 22 LTS from the official repos (plain `nodejs` tracks the newest release)
sudo pacman -S --needed nodejs-lts-jod npm
# or, on Omarchy, with mise: mise use -g node@22
# Only needed if better-sqlite3 has to compile from source:
sudo pacman -S --needed base-devel python

npm install
cp .env.example .env        # DATABASE_URL=local.db
npm run db:push             # create the SQLite schema
npm run dev -- --open
```

### Windows (PowerShell)

```powershell
# Node 22 via nvm-windows (open a new terminal after installing it)
winget install CoreyButler.NVMforWindows
nvm install 22
nvm use 22
# Only needed if better-sqlite3 has to compile from source:
winget install Microsoft.VisualStudio.2022.BuildTools --override "--wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"

npm install
Copy-Item .env.example .env   # DATABASE_URL=local.db
npm run db:push               # create the SQLite schema
npm run dev -- --open
```

### After pulling

With the desktop app installed, `npm run update` does all of this (see [Desktop app](#desktop-app)). Otherwise, when a pull brings schema changes (new tables or columns), sync the database before starting the app:

```sh
npm install
npm run db:push
```

### Production build

To run the production build, `adapter-node` needs to know the public URL so form posts pass its CSRF check:

```sh
npm run build
DATABASE_URL=local.db ORIGIN=http://localhost:3000 BODY_SIZE_LIMIT=100M node build
```

On Windows (PowerShell):

```powershell
npm run build
$env:DATABASE_URL = "local.db"; $env:ORIGIN = "http://localhost:3000"; $env:BODY_SIZE_LIMIT = "100M"
node build
```

`BODY_SIZE_LIMIT` lets Docs & Files take uploads up to 100 MB (the server's default is 512 KB). Uploads are stored on disk in `UPLOADS_DIR` (default `./uploads`, git-ignored), one folder per project; back it up together with the database.

Version history reads a project's linked GitHub repository through the GitHub API. Public repositories need nothing more, within GitHub's limit of 60 requests an hour (a first sync takes a handful, later ones three or four). For private repositories, or more headroom, put a [fine-grained token](https://github.com/settings/personal-access-tokens/new) with read access to the repository's contents, pull requests and metadata in `.env` as `GITHUB_TOKEN`.

## Online sync

Trailhead always reads and writes the SQLite file on your computer, so it stays instant. Optionally it can also keep a copy in an online [Turso](https://turso.tech) database (hosted SQLite, free plan): every minute it sends the rows you changed and brings in rows changed on your other computers. If the same row was edited on two computers between syncs, the most recent edit wins. With no `SYNC_URL` set, nothing leaves your computer.

How it works: SQLite triggers note every changed row in a `sync_row` table, and a background job in the app (`src/lib/server/sync/`) pushes those rows and pulls the rest. The header shows a **Sync** link with the last result once it's on, and `/sync` has a **Sync now** button.

Docs & Files uploads are files on disk, not database rows, so they don't sync yet: their entries show up on the other computer, but the file itself has to be copied by hand for now.

### Set it up

1. Create a database and a token, either in the [Turso dashboard](https://app.turso.tech) or with the Turso CLI. On Arch (the installer is a bash script, so this works from fish too):

   ```sh
   curl -sSfL https://get.tur.so/install.sh | bash
   turso auth signup        # or: turso auth login
   turso db create trailhead
   turso db show trailhead --url
   turso db tokens create trailhead
   ```

   On Windows the CLI needs WSL, so use the dashboard instead: create a database, copy its URL (`libsql://…`) and create a token.

2. Put both in `.env` on every computer (the same values on each):

   ```sh
   SYNC_URL=libsql://trailhead-<you>.turso.io
   SYNC_TOKEN=<the token>
   ```

3. Run `npm run db:push` (it adds the two `sync_*` tables), then restart Trailhead (`npm run app`, or `npm run update` which does both).

### First sync with two computers

The first sync merges both databases, so a project that exists on both computers would show up twice. Start from the computer that has your data, and let the other one begin empty:

1. On the computer with your data, do the setup above and start Trailhead. Wait until the header says **Synced**.
2. On the other computer, stop Trailhead and move its database out of the way instead of deleting it. On Arch (fish or bash):

   ```sh
   mv ~/.local/share/trailhead/trailhead.db ~/.local/share/trailhead/trailhead.db.before-sync
   ```

   On Windows (PowerShell):

   ```powershell
   Move-Item "$env:LOCALAPPDATA\Trailhead\trailhead.db" "$env:LOCALAPPDATA\Trailhead\trailhead.db.before-sync"
   ```

   (If `DATABASE_URL` in `.env` points somewhere else, move that file.) Then set the same `.env` values, run `npm run db:push` to create a fresh database, and start Trailhead. It downloads everything on its first sync.

## Desktop app

Once the dev setup above works, install Trailhead as an app so you can start it from your app launcher (Omarchy's menu, KDE's launcher) or the Start Menu, with no terminal:

```sh
npm run desktop:install
```

This:

1. Creates a data folder for your database, uploads, logs and backups: `~/.local/share/trailhead` on Linux, `%LOCALAPPDATA%\Trailhead` on Windows.
2. Copies your current database (`local.db`) and `uploads/` there, and points `DATABASE_URL` and `UPLOADS_DIR` in `.env` at the new place, so `npm run dev`, `npm run db:push` and the MCP server all use the same data. The old files are left untouched; delete them when you're happy.
3. Syncs the schema, builds the app (and the [app window](#app-window), if Rust is installed) and adds a **Trailhead** shortcut: `~/.local/share/applications/trailhead.desktop` on Linux, a Start Menu entry on Windows. Then it opens Trailhead.

How it runs:

- **Clicking the shortcut** starts the server in the background if it isn't running yet, then opens Trailhead in its own [app window](#app-window). Clicking it again brings the open window forward. Without the app window built, it falls back to a browser in app mode (Chromium, Chrome, Brave or Edge, no tabs or address bar; set `TRAILHEAD_BROWSER` in `.env` to pick one), then to your default browser.
- **Closing the window** leaves the server running, so reopening is instant. Idle, it uses about 130 MB of RAM in total and no CPU.
- **The tray icon** (Waybar's tray on Omarchy, the notification area on Windows) has _Open Trailhead_ (or just left-click it), _Restart server_, _Update_, _Show logs_ and _Quit Trailhead_. Quit stops everything. On Linux the launcher entry also has _Restart_ and _Quit_ actions.
- The server listens on `http://localhost:4280`, on your machine only. Set `TRAILHEAD_PORT` in `.env` to change it.

### Updating

```sh
npm run update
```

or **Update** in the tray menu. It pulls `main` (the checkout must be on `main`), runs `npm install`, backs up the database to `backups/` in the data folder (the last 5 are kept), applies schema changes, rebuilds the app and the app window (a few seconds when the window's code didn't change), refreshes the shortcut and restarts Trailhead if it was running. If a schema change could lose data, the tray's update stops and changes nothing: run `npm run update` in a terminal to confirm it. Details of a tray update are in the log (_Show logs_).

The shortcut runs the Node that ran the installer. If you switch Node installs (for example after removing an old version with mise), run `npm run update` or `npm run desktop:install` again.

### Other commands

| Command                     | What it does                                                           |
| --------------------------- | ---------------------------------------------------------------------- |
| `npm run app`               | Start Trailhead if needed and open its window (what the shortcut does) |
| `npm run app start`         | Start it in the background without a window                            |
| `npm run app stop`          | Stop it (same as Quit in the tray)                                     |
| `npm run app restart`       | Restart it                                                             |
| `npm run app status`        | Say whether it's running, and where the data folder is                 |
| `npm run desktop:window`    | Build (or rebuild) the app window and show any build errors            |
| `npm run desktop:uninstall` | Stop it and remove the shortcut; the data folder stays                 |

### App window

Trailhead's window is a small native program in [`desktop/shell`](desktop/shell/README.md), built with [Tauri](https://tauri.app). It shows the app in your system's own web engine (WebKitGTK on Linux, WebView2 on Windows), so it needs no browser: its own window, icon and taskbar entry, about 5 MB on disk. Links to other sites open in your default browser (Zen, Firefox...), downloads go to your Downloads folder, and it remembers its size and position.

It's written in Rust, so building it needs the Rust toolchain once. `npm run desktop:install` and `npm run update` build it whenever Rust is installed, and skip it (keeping the browser fallback) when it isn't. After installing Rust, run `npm run desktop:window` once; the first build takes a few minutes.

**Arch (Omarchy, CachyOS):**

```sh
sudo pacman -S --needed rustup webkit2gtk-4.1 base-devel openssl librsvg xdotool
rustup default stable
npm run desktop:window
```

**Windows:**

1. Install the [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) and tick **Desktop development with C++** (Rust uses its linker).
2. Install Rust: `winget install --id Rustlang.Rustup`, then open a new PowerShell and run `rustup default stable-msvc`.
3. WebView2 already comes with Windows 10 and 11, so there's nothing to install for it.
4. Run `npm run desktop:window`.

To go back to a browser window, set `TRAILHEAD_WINDOW=browser` in `.env`. If the window opens blank on Linux (some NVIDIA drivers), start it with `WEBKIT_DISABLE_DMABUF_RENDERER=1`; see [desktop/shell/README.md](desktop/shell/README.md#troubleshooting).

### Tray

On Arch, the tray needs a panel with a StatusNotifierItem tray, which Waybar has (the `tray` module, on by default in Omarchy). Without one, Trailhead runs the same, just without the icon.

## AI agents (MCP server)

Trailhead includes a local [MCP](https://modelcontextprotocol.io) server, so coding agents such as Claude Code can list projects, read a project overview, pick up and move cards, check off to-dos, post messages and check-in answers, and keep docs current. It uses the same database as the app (including the desktop app's data folder). Register it once with your agent, using the absolute path to your checkout:

```sh
# Arch Linux
claude mcp add --scope user trailhead -- node ~/Projects/Trailhead/src/mcp/start.js
```

```powershell
# Windows (PowerShell)
claude mcp add --scope user trailhead -- node "$HOME\Projects\Trailhead\src\mcp\start.js"
```

See [AGENTS.md](AGENTS.md) for other MCP clients, the full list of tools, and how to link a code repository to its Trailhead project.

## Scripts

| Command             | What it does                         |
| ------------------- | ------------------------------------ |
| `npm run dev`       | Start the dev server                 |
| `npm run build`     | Production build (`node build` runs) |
| `npm run lint`      | Prettier check + ESLint              |
| `npm run format`    | Format everything with Prettier      |
| `npm run check`     | Svelte/TypeScript type check         |
| `npm test`          | Run unit tests once                  |
| `npm run db:push`   | Sync the schema to the database      |
| `npm run db:studio` | Browse the database                  |
| `npm run update`    | Update the desktop app (see above)   |
| `npm run mcp`       | Start the MCP server on stdio        |

`npm test -- --coverage` writes a coverage report to `coverage/` (open `coverage/lcov-report/index.html`).

## CI

GitHub Actions runs lint, type check, tests with coverage and the build on every push to `main` and every pull request. It then sends the results to [SonarQube Cloud](https://sonarcloud.io/project/overview?id=Tadeo-02_Trailhead) for code quality checks (bugs, code smells, duplication, coverage). The Sonar step is skipped when the `SONAR_TOKEN` secret isn't set. Settings live in `sonar-project.properties`.

## Layout

- `desktop/` — the desktop launcher: background host, tray icon, shortcut, `npm run update`
- `desktop/shell/` — the Tauri app window (Rust), see its [README](desktop/shell/README.md)
- `src/lib/server/db/` — Drizzle client and schema
- `src/lib/server/sync/` — online sync: change-tracking triggers, the push/pull job, the Turso connection
- `src/routes/` — pages and endpoints
- `src/lib/` — shared code (`*.spec.ts` files are unit tests)
- `src/lib/tools.ts` — the catalog of project tools (to-dos, message board, chat…)
- `src/lib/server/project-store.ts` — project queries; `projects.ts` binds them to the app database
- `src/mcp/` — the MCP server for AI agents (see `AGENTS.md`)
- `docs/` — the wiki for anyone changing the code: product rules, standards, decisions (start at `docs/index.md`)

## Routes

| Path                                  | Page                                             |
| ------------------------------------- | ------------------------------------------------ |
| `/`                                   | Home: pinned projects, then all projects         |
| `/lineup`                             | All projects on a 12-week timeline               |
| `/sync`                               | Online sync status and Sync now                  |
| `/projects/new`                       | Create a project and pick its tools              |
| `/projects/[id]`                      | Project page with its switched-on tools          |
| `/projects/[id]/settings`             | Rename, switch tools on/off, delete              |
| `/projects/[id]/[tool]`               | Placeholder until a tool gets its own route      |
| `/projects/[id]/docs`                 | Docs & Files: folders, docs, uploads, links      |
| `/projects/[id]/cards`                | Card Table; `?label=bug` shows one label's cards |
| `/projects/[id]/cards/items/[cardId]` | One card: fields, labels, links, comments        |
