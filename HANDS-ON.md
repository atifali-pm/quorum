# Quorum: Hands-on guide

This file is the operating manual for the next Claude Code session that picks up Quorum. Read it top to bottom before writing code.

## Screenshots

When you hit a UI milestone (entity graph rendered, resolution draft generated, vault Q&A working, realtime editor cursors visible, filing-prep agent producing a packet) capture a screenshot and save it to `/screenshots/` at the repo root. Use descriptive filenames like `01-entity-graph.png`, `02-resolution-drafting.png`, `03-vault-qa.png`, `04-realtime-editor.png`, `05-filing-agent.png`.

**Embed every screenshot in README.md** via relative markdown image refs: `![Entity graph](screenshots/01-entity-graph.png)`. The README already has placeholder embeds for the five milestones; replace the placeholders with real images as they land. A public repo with screenshots embedded in the README is a complete portfolio artifact. A live deploy URL is optional, not required. Most viewers who land on the GitHub page see the app in action through the README; that IS the demo.

`/screenshots/` is the one canonical location for source image files. Do not duplicate them into `/docs/` or `/public/`. The README and the portfolio site both reference them from `/screenshots/` (the portfolio-maintainer copies them to the site's public dir at promotion time).

The portfolio-maintainer at `~/projects/portfolio/.claude/agents/portfolio-maintainer.md` looks in `/screenshots/` when deciding whether to promote the project to atifali.pages.dev. No screenshots = the project does not qualify.

## Preflight

Before you start Phase 0, verify the local machine:

- Node 20 or newer (`node -v`).
- pnpm available (`pnpm -v`); fall back to npm if not.
- Docker running for local Postgres with pgvector.
- Ports 3000 (Next.js) and 5432 (Postgres) free.
- `ANTHROPIC_API_KEY` and `OPENAI_API_KEY` available in your shell or ready to drop in `.env.local`.
- Optional: Langfuse self-host or cloud account for tracing once Phase 2 lands.

## Kickoff prompt for the next session

Paste this into a fresh Claude Code session at `/home/atif/projects/quorum/`:

```
We are building Quorum, an AI-native corporate governance platform. The spec lives at ~/.claude/projects/-home-atif-projects-portfolio/memory/project_quorum_idea.md. Per-project memory is at ~/.claude/projects/-home-atif-projects-quorum/memory/.

Start Phase 0: initialize a Next.js 14 App Router project with TypeScript, Tailwind, Drizzle ORM against local Postgres with pgvector, an auth solution (Auth.js or Clerk, your call), and a tenants table with tenant_id scoping plus Postgres RLS policies. Stand up the base UI shell with a sidebar for Entities, Resolutions, Vault, Calendar, and Settings. Wire up a docker-compose for Postgres+pgvector. Show me the running shell with a placeholder dashboard and a working sign-in flow before moving on. When the milestone screen looks right, save a screenshot to /screenshots/00-shell.png and embed it in README.md (the README already has the Screenshots section in place).

No employer work, no "X clone" framing, no Co-Authored-By on commits, no em dashes, no " - " prose separators. Read the memory files before drafting anything user-facing.
```

## Phase plan

### Phase 0: scaffold

- [ ] `pnpm create next-app` with TS + Tailwind + App Router.
- [ ] Add Drizzle ORM with Postgres driver and a migration runner.
- [ ] docker-compose.yml for `pgvector/pgvector:pg16`.
- [ ] Auth (Auth.js with email magic link, or Clerk if faster).
- [ ] `tenants`, `users`, `memberships` tables; `tenant_id` on every domain table.
- [ ] Postgres RLS policies that use a `current_tenant` setting.
- [ ] Base UI shell: sidebar, top bar, placeholder dashboard.
- [ ] Screenshot: `00-shell.png` and embed in README.

### Phase 1: entity graph

- [ ] Tables: `entities`, `relationships` (parent/subsidiary, ownership %), `officers`, `directors`, `share_ledger`.
- [ ] CRUD UI for entities and relationships.
- [ ] React Flow (or D3) visualization of the ownership graph.
- [ ] Jurisdiction tagging on every entity.
- [ ] Screenshot: `01-entity-graph.png`.

### Phase 2: AI resolution drafting

- [ ] Templates table (board resolution, shareholder resolution, written consent, etc.).
- [ ] Anthropic Claude call with structured prompt and entity-context injection.
- [ ] Clause-level retrieval over prior resolutions using pgvector.
- [ ] Side-by-side: template on the left, AI draft on the right.
- [ ] Langfuse trace on every draft call.
- [ ] Screenshot: `02-resolution-drafting.png`.

### Phase 3: document vault with RAG Q&A

- [ ] Document upload to R2 or S3-compatible storage.
- [ ] Chunker for legal documents (clause-aware, not naive token-split).
- [ ] Embeddings via OpenAI `text-embedding-3-small` into pgvector.
- [ ] Q&A endpoint with citation rendering (link to source paragraph in viewer).
- [ ] Screenshot: `03-vault-qa.png`.

### Phase 4: realtime collaborative editor

- [ ] Yjs document per resolution draft.
- [ ] `y-postgres` (or Liveblocks if Yjs persistence proves painful) for persistence.
- [ ] Tiptap or ProseMirror as the editor surface.
- [ ] Presence: multi-cursor, avatar bubbles, live selection.
- [ ] Inline comments.
- [ ] Screenshot: `04-realtime-editor.png`.

### Phase 5: filing-prep agent + compliance calendar + audit log

- [ ] LangGraph agent: plan filing packet, gather docs, draft cover letter, stop at approval gate.
- [ ] Human-in-loop approval UI: agent state visible, accept/revise/reject actions.
- [ ] Compliance calendar: per-jurisdiction filing deadlines, auto-generated checklists.
- [ ] Audit log table that captures every state change with actor, before/after, timestamp.
- [ ] Audit log viewer with filters.
- [ ] Screenshot: `05-filing-agent.png`.

## Known gotchas

**Drizzle plus Postgres RLS.** Drizzle's default connection pool does not set per-request session variables. You need a wrapper that runs `SET LOCAL app.current_tenant = '...'` inside the same transaction as the query, or a custom Drizzle session that hooks `beforeQuery`. Plan for this on day one; bolting it on after Phase 2 means rewriting every query.

**pgvector index choice.** `ivfflat` needs training data and a `lists` parameter that depends on row count; `hnsw` is more forgiving but newer. Start with `hnsw` unless the host Postgres is below 16. Either way, do not skip the index and rely on sequential scans; the demo will feel sluggish on anything past a few hundred chunks.

**Yjs persistence.** `y-postgres` exists but is thin. If syncing breaks under load, swap to Liveblocks before the demo. Budget half a day for this either way. Persisting `Y.Doc` snapshots plus an update log is the safer pattern than persisting every update individually.

**LangGraph human-in-loop.** The agent must serialize its state at the approval gate, return control to the UI, and resume from the serialized state when the human responds. Use LangGraph's checkpointer with a Postgres backend; do not try to hold the agent in memory across the approval wait.

**Anthropic long-context cost.** Loading a full corporate document set into context on every resolution draft will burn money fast. Use the RAG layer to retrieve clauses, not whole documents, and reserve full-context Claude calls for the final draft pass on a single document.

**Tenant isolation drift.** Every new table needs `tenant_id`, every new query needs to filter on it, every new RLS policy needs to cover it. Add a CI check that greps for missing `tenant_id` on new migrations before this gets out of hand.

**Realtime + RSC.** Server Components do not stream Yjs updates; the editor surface has to be a client component. Keep the boundary explicit so the rest of the app stays on RSC where it makes sense.

## After each phase

- Run the lint and typecheck.
- Take a fresh screenshot and overwrite the prior milestone file.
- Commit with a plain imperative subject. No Co-Authored-By, no AI attribution, no em dashes in the message.
- When the project feels presentable, head to the portfolio session and run `@portfolio-maintainer dry-run`.
