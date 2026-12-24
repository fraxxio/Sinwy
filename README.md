# Sinwy

Platform to upload your service business online.

## Tech Stack

- **Runtime / package manager:** [Bun](https://bun.com)
- **Backend** (`Sinwy.Backend`): custom lightweight HTTP framework on `Bun.serve`, [Drizzle ORM](https://orm.drizzle.team) + PostgreSQL, [Better Auth](https://better-auth.com), [Polar](https://polar.sh) (billing), [Resend](https://resend.com) (email)
- **Frontend** (`Sinwy.WebFrontend`): React 19, [TanStack Start](https://tanstack.com/start) (Router, Query, Form), Vite, Tailwind CSS 4, shadcn/Base UI
- **Shared** (`Sinwy.Shared`): shared TypeScript types, imported as `@sinwy/shared`
- **Tooling:** TypeScript, Biome (format + lint), Zod for validation, Docker Compose for the local database

## Workspace Layout

```
Sinwy/
├── Sinwy.Backend/      # Bun HTTP server (@sinwy/backend)
├── Sinwy.Shared/       # Shared TypeScript types (@sinwy/shared)
├── Sinwy.WebFrontend/  # TanStack Start frontend (@sinwy/webfrontend)
└── docs/               # Architecture & roadmap docs
```

## Prerequisites

- [Bun](https://bun.com) v1.3+
- Docker (for local PostgreSQL)
- [ngrok](https://ngrok.com) (only if you need Polar webhooks locally — see below)

## Local Setup

1. **Install dependencies** (repo root):

   ```bash
   bun install
   ```

2. **Configure environment** — copy the backend env template and fill in the values (Postgres credentials, Polar/Resend/auth keys). Values left empty fall back to their defaults:

   ```bash
   cp Sinwy.Backend/.env.example Sinwy.Backend/.env
   ```

3. **Start PostgreSQL** (Docker):

   ```bash
   bun db:up
   ```

4. **Run database migrations:**

   ```bash
   bun db:migrate
   ```

5. **Start everything:**

   ```bash
   bun start
   ```

   The frontend runs on http://localhost:3000; the backend port comes from your `.env`. To run one side only:

   ```bash
   bun start:web      # frontend only
   bun start:server   # backend only
   ```

### Polar webhooks (optional)

Polar can't reach `localhost`, so webhook testing needs a public HTTPS tunnel. We use ngrok with a static domain (free tier includes one):

1. Sign up at [ngrok](https://ngrok.com), claim your free static domain, and run `ngrok config add-authtoken <token>`.
2. Add a named tunnel to your ngrok config (`ngrok config check` shows its path):

   ```yaml
   tunnels:
     sinwy:
       proto: http
       addr: 3001 # your backend port
       domain: <your-static-domain>.ngrok-free.dev
   ```

3. Point the webhook URL in Polar's dashboard at `https://<your-static-domain>.ngrok-free.dev/api/auth/polar/webhooks`, with format Raw, API version 2026-10 and the events `subscription.active`, `subscription.updated`, `subscription.revoked`, `subscription.paused` and `subscription.resumed`. Put its signing secret in `POLAR_WEBHOOK_SECRET`.
4. Start the tunnel alongside the backend:

   ```bash
   bun start:localproxy
   ```

5. Polar retries a failed delivery, and after 10 failed deliveries in a row it disables the endpoint and emails the organization. Re-enable it in the dashboard.

## AI Agents

Agents work against the local stack: the DB through `psql`, the browser through `bunx playwright-cli`, Polar sandbox and docs through the MCP servers in `.mcp.json`, and the dev toolkit (`bun run dev:*`).

### One-time setup

1. Do the [Local Setup](#local-setup) above. The backend `.env` must hold only local and sandbox values, because agents run the backend and tests that load it:
   - `NODE_ENV=local`, `POLAR_SERVER=sandbox` and a local Postgres
   - `EMAIL_DRIVER=console` (the default for `local`), so emails go to `Sinwy.Backend/.emails/` for `bun run dev:last-email`
   - `SEED_EMAIL_BASE`: an address on a domain that receives mail, for `bun run dev:seed-scenario`
2. Create the agent DB roles and write `~/.pg_service.conf` and `~/.pgpass` (again after recreating the Docker volume):

   ```bash
   bun run db:agent:setup
   ```

3. The Polar sandbox MCP server logs in with OAuth in the browser the first time an agent uses it.

Skills live in `.agents/skills/`; the `.claude/skills/` links are committed, so a clone needs no extra step. Run `bun run skills:link` after adding or removing a skill.

### Environment variables

Export these in the shell that starts the agent only if Chromium isn't at `/run/current-system/sw/bin/chromium`:

| Variable | Used by |
| --- | --- |
| `CHROMIUM_PATH` | Chrome DevTools MCP server (`.mcp.json`) |
| `PLAYWRIGHT_MCP_EXECUTABLE_PATH` | `bunx playwright-cli` (overrides `.playwright/cli.config.json`) |

On NixOS, the backend's image library (`sharp`) needs the nix-ld libraries; without them the backend, its tests and the dev toolkit (`bun run dev:*`) fail with `Could not load the "sharp" module`. Export this in the shell that starts the agent, the backend and the tests:

```bash
export LD_LIBRARY_PATH=$NIX_LD_LIBRARY_PATH
```

Nothing else needs exporting: the backend and the dev tools read `Sinwy.Backend/.env`, `psql` reads its service file, and the remote MCP servers need no keys.

### Starting the stack

```bash
bun run db:up
bun run start:server   # backend on PORT (3001)
bun run start:web      # frontend on http://localhost:3000
```

Run the two servers as separate long-running processes, each with its output in a log file the agent can read, rather than `bun start`, which mixes both logs. Add `bun run start:localproxy` only for real Polar webhook deliveries (see above). The `e2e-test` skill (`.agents/skills/e2e-test/`) covers checking what is already running, seeding and logging in.

### Agent runner

The runner takes the open sub-issues of a parent issue to pull requests. Each ticket gets its own worktree and copy of the stack. Agents post their questions on the issue and wait for your answer. Then they plan, build one phase per `claude -p` session and open a PR against `master`. Every step is a fresh session, and the runner does all GitHub writes as your `gh` account.

```bash
bun run agents <parent issue>             # run until nothing is left; Ctrl+C stops every session
bun run agents <parent issue> --dry-run   # print what it would do, change nothing
bun run agents <parent issue> --base <ref>   # branch new tickets from <ref> instead of origin/master
bun run agents --cleanup-only             # only clean up finished tickets (no parent needed)
```

It needs the [one-time setup](#one-time-setup), `gh auth login` and a logged-in `claude` CLI. A rerun resumes from the labels and worktrees, including sessions stopped by Ctrl+C or a usage limit. A usage-limit pause ends early when `claude` is logged in to another account. Only one runner runs at a time (`.agent-runs/runner.pid`).

Tickets are taken in the parent's order. A ticket that GitHub marks as blocked by an open issue isn't built until the blocker closes, but its questions may run. You drive a ticket with labels; the runner sets the rest:

| Label | Set by | Meaning |
| --- | --- | --- |
| `agent:skip` | you | The runner leaves the ticket alone. |
| `agent:asking` | runner | The questions step is running. |
| `agent:needs-human` | runner | The agent asked a question in a comment. Answer in a comment, then swap this label for `agent:answered`. |
| `agent:answered` | you | Go on. The runner also sets it, with a comment, when it has nothing to ask. |
| `agent:planning`, `agent:building`, `agent:shipping` | runner | The plan, a phase or the ship step is running. |
| `agent:failed` | runner | A step failed; the comment has the summary and the log path. There is no automatic retry. To retry, remove it and add `agent:answered`: the build goes on from the plan's status table. |
| `agent:pr-open` | runner | The PR is open. The runner is done with the ticket, and the PR has `human-review`. |

Only what you wrote on an issue counts as instructions, where "you" is the `gh` account running the runner. The agents are told to treat anyone else's text as data. That is only a prompt rule, so read what others post on tickets before you run them.

**Slots.** Slots 1 and 2 build tickets, and slot 3 runs the questions step ahead of them. Slot 0 is your own stack on 3000/3001 and the runner never touches it. `bun run slot:up <n> <worktree>` and `bun run slot:down <n>` also work by hand.

| Slot | Web | Backend | Databases | Browser session |
| --- | --- | --- | --- | --- |
| n (1–3) | `3000 + 100n` | `3001 + 100n` | `sinwy_slot<n>`, `sinwy_slot<n>_test` | `slot<n>` |

Taking a slot drops and migrates its dev database again and stops whatever listens on its ports. It refuses to stop a process that doesn't run from a worktree of this repo. The slot's env reaches a session's Bash commands through the worktree's `.claude/settings.local.json`. Worktrees are at `../Sinwy-worktrees/<N>-<slug>`, on branch `<N>-<slug>`. Screenshots in questions go to the `agent-assets` branch. Their URLs pin the commit, so they stay online even if the branch is deleted, and only GitHub Support can purge them. Use seeded data only, because the repo is public.

**Logs.** `.agent-runs/state.json` records what the runner made. Each ticket's logs are in `.agent-runs/<N>/`: a `<time>-<step>.jsonl` session transcript and a `slot-up`, `slot-stop` or `slot-down` log for each slot command.

**Cleanup** runs after every tick and with `--cleanup-only`. It touches only what `state.json` says the runner made, and never uses `--force`. Once a ticket is closed or its PR is merged, cleanup:

- stops the ticket's session and frees its slot;
- removes the worktree if it's clean;
- deletes the local and remote branch if the merged PR's head is the branch tip, or if the branch has nothing beyond `origin/master`;
- removes the transient labels (`agent:asking`, `agent:needs-human`, `agent:answered`, `agent:planning`, `agent:building`, `agent:shipping`);
- deletes the ticket's logs and state entry once nothing else is kept.

`agent:pr-open`, `agent:failed` and `agent:skip` stay as the record, so a reopened issue isn't picked up until you remove them. A failed ticket keeps its worktree for debugging until the issue closes. Anything kept is printed with the reason. PRs are never closed or reopened. The runner exits while merged tickets wait for GitHub to close their issues, so the next start or `--cleanup-only` cleans those.

### Page editor spec

`bun run test:editor` runs the page editor's Playwright spec (`Sinwy.WebFrontend/e2e/`) in the system Chromium against the running stack. Its global setup seeds a fresh `pro-org` for each group of tests (a Professional org holds only 5 pages) and a `subscribed-org`, and logs their owners in. It stops with a message if either server is down. The spec covers:

- adding blocks by click, the Add panel's hint naming where they go for the selection (into a selected Section, after it, or at the end of the page), where they land and the scroll to them;
- dragging a drawer card to the end of the page, and moving a block by its handle;
- editing a field, and undo and redo that keep the phone view;
- rich text: selecting Text blocks records no undo step, so each Undo takes back one edit and the "Deleted …" toast stays open, and typing straight after selecting a Text block lands every key;
- selecting without recording anything: a mouse press released at the old 200 ms drag start or held without moving, "Select parent block", Layers rows and an empty photo slot leave Undo disabled and announce no drop (the two press tests guard the Puck click-select patch);
- Layers rows named like the canvas ("Section · Find us", "Heading in Find us"), renamed as the heading is typed, and a row found by name dragged to a new place and saved (guards the Puck layer-label patch);
- the keyboard shortcuts;
- deleting a block from the action bar, the settings panel, the Layers row and the Delete key, the "Deleted …" toast's Undo, the toast closing on the next edit, and an edit just before a delete keeping its own undo step;
- autosave with no click, which survives a reload, and Ctrl+S saving what was just typed;
- a save refused for a newer version keeping the edits, then "Keep mine" and "Load latest";
- leaving the editor: Back saves first, and asks when a save can't go through;
- publishing and discarding from the editor and the page's detail screen, and a publish refused for a newer version;
- the pre-publish warnings about unfilled blocks;
- uploading a photo from the device into an Image and a Photos row, Publish waiting for an upload, Back asking while one runs, and a photo that finishes after its section was deleted coming back with Undo and Retry;
- one Add button per block for screen readers, with the hidden copy out of keyboard reach, and a name on every canvas block, also on blocks added while editing;
- the locked Booking tile on Starter.

It checks the saved document through the API. It isn't part of `bun run verify`. **Run it before any `@puckeditor/core` upgrade, and upgrade only if it passes. Redo its patches as `docs/dependency-patches.md` says.** Failure traces are written to `.playwright-cli/editor-e2e/results/`.

## Common Scripts

All run from the repo root.

| Command | Description |
| --- | --- |
| `bun start` / `start:web` / `start:server` | Run app (all / frontend / backend) |
| `bun start:localproxy` | ngrok tunnel for Polar webhooks (needs setup above) |
| `bun run build` | Build all workspaces |
| `bun run test` / `test:web` / `test:server` | Run tests |
| `bun run test:editor` | Page editor Playwright spec, against the running stack (see [Page editor spec](#page-editor-spec)) |
| `bun typecheck` | TypeScript type check (`--watch` via `typecheck:watch`) |
| `bun check` / `bun check:fix` | Biome lint + format check / auto-fix |
| `bun db:up` / `bun db:down` | Start / stop local PostgreSQL |
| `bun db:generate` / `bun db:migrate` | Generate / apply Drizzle migrations |
| `bun auth:schema:generate` | Regenerate the Better Auth schema |

## Further Reading

- `CLAUDE.md` — architecture conventions (module pattern, code style)
- `docs/` — design rules, docs
