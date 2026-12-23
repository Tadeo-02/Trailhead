# Trailhead design guide

Trailhead is a quiet, dark workspace for one person's projects. Its one
memorable element is the **hand-drawn tool tiles** on a project page: a
coral tool name above a square tile holding a sketch of what the tool does.
Everything around them stays plain so the sketches carry the personality.

All tokens live in `src/app.css`. Components use the variables, never raw hex
values or ad-hoc pixel sizes. If a new value is needed, add a token there and
note it here.

## Color

| Token              | Use                                                |
| ------------------ | -------------------------------------------------- |
| `--bg`             | Page background, form field background             |
| `--surface`        | Cards, panels, tool tiles                          |
| `--surface-raised` | Hover state on quiet buttons                       |
| `--border`         | Outlines of things you can click (tiles, inputs)   |
| `--border-soft`    | Dividers and panels that aren't clickable          |
| `--sketch`         | Strokes of the hand-drawn illustrations only       |
| `--text`           | Body text and titles                               |
| `--muted`          | Secondary text, descriptions, meta                 |
| `--tool`           | Tool names and section headings (coral)            |
| `--accent`         | Links, focus rings, checked state, primary buttons |
| `--accent-ink`     | Text on `--accent`                                 |
| `--danger`         | Destructive actions, form errors                   |
| `--success`        | Confirmations ("Saved")                            |
| `--pin`            | The pinned star                                    |

## Type

One family: **Figtree** (self-hosted via `@fontsource-variable/figtree`).
Sentence case everywhere; no all-caps labels.

| Token       | Size | Use                                    |
| ----------- | ---- | -------------------------------------- |
| `--step--1` | 13px | Meta, labels, buttons, small print     |
| `--step-0`  | 16px | Body                                   |
| `--step-1`  | 18px | Tool names, card titles, section heads |
| `--step-2`  | 24px | Panel titles                           |
| `--step-3`  | 36px | Page title (`h1`, weight 800)          |

## Shape and space

- Spacing is multiples of `--space` (8px): `calc(var(--space) * n)`.
- `--radius` (8px) for tiles, cards, panels; `--radius-sm` (6px) for inputs
  and small controls; buttons are pills (999px).
- No drop shadows. Hover is shown by the border lightening to `--muted`.

## Shared classes (`src/app.css`)

- `.wrap` page width container
- `.panel` bordered block on `--surface`
- `.btn`, `.btn.primary` (one per screen), `.btn.danger`
- `.field` label + input/textarea + optional `.error`
- `.muted` secondary text

Markdown (Message Board posts and comments) renders through
`src/lib/components/Markdown.svelte`, which styles headings, lists, quotes
and code with the same tokens. Write/preview editing uses `MarkdownField.svelte`.

## Wide views

The Card Table board breaks out of `.wrap` to the full window width, lined
up with the page content. Triage runs across the top with its cards
wrapping in rows; the drop line there is a 3px `--accent` bar in the gap
beside a card, so it doesn't push cards around. Below it, only the row of
custom columns scrolls sideways. Done and Not now sit on the right as
folded strips (count above the name, written top to bottom) that open into
a column on click. Under 720px the sections stack and the strips lie flat.
`body` clips horizontal overflow so only the custom row scrolls.

Story cards show their story id in small bold `--tool` text above the title,
a side note with a 2px `--pin` left rule, and a `--success` outlined pill for
the status note next to the "n AC" count and the due date.

Labels are quiet `--border-soft` pills with `--muted` text under the card
text; the board's label filter uses the same pills, the chosen one in
`--accent`. A blocked card gets a `--danger` outlined "Blocked" pill. On the
card page, links sit in a Links panel (Part of, Parts, Blocked by, Blocks),
with blockers already in Done struck through, and comments use the same
thread as the Message Board (`CommentThread.svelte`).

## Illustrations

`src/lib/components/ToolSketch.svelte` draws each tool in a 200×200 box
with round-capped strokes in `--sketch`, roughened by an SVG displacement
filter so they look hand-drawn. "Text" is a zigzag scribble, never real
words. A new tool gets a new sketch in the same style.

## Docs & Files

Folders, docs, files and links sit in one grid of 4:3 tiles with the title
under each tile, like the tool tiles. Images show a thumbnail, docs a muted
excerpt, and everything else a small hand-drawn mark from
`src/lib/components/DocsIcon.svelte` (same rough filter, strokes in
`--muted`, a file's extension in `--tool`).

## Hill chart

`src/lib/components/HillChart.svelte` draws the hill with the same rough
filter, in `--muted`. Each to-do list on it is a `--accent` dot with a
`--surface` ring, named by a direct label in `--text` (no per-list colors).
Labels that would overlap climb a line and get a thin `--border` leader.
The list under the hill doubles as the chart's text view.

## Lineup

`src/routes/lineup/+page.svelte` lays every dated project on a 12-week
timeline, weeks starting Sunday. Bars are see-through `--accent` pills (so
week lines and the today line show behind them); a bar that runs past the
window loses its rounded end and fades out. Schedule milestones are small
`--tool` diamonds on the bar's line with a direct label that stops at the
next milestone. The "At once" strip counts projects per day: one is a quiet
`--border-soft` band, two or more turn `--tool` with the count inside, and
the "Running at the same time" list below is its text view. Today is a
2px `--accent` line with an `--accent` pill in the week scale.

## Arranging tools

"Arrange tools" on a project page (`?arrange` in the URL, so it works
without JavaScript) turns the tiles into a reorder view: dashed `--muted`
tile borders, a grab cursor, and round ← → buttons beside each tool name.
Tiles can be dragged; the one being dragged fades to 40%, and the others
slide aside with a short `flip`. Every change saves at once.

## Motion

Only in answer to the person: border color on hover. Nothing animates on
its own, and `prefers-reduced-motion` turns transitions off.

## Timelines

Check-in answers show as a timeline: a 2px `--border-soft` line on the left
with an `--accent` dot (ringed in `--bg`) per day, the day in small bold text
and the answer as Markdown beneath it.

## Hey!

The header's Hey! button opens a native `popover` menu with the newest unread
notifications; `/hey` is the full inbox plus the Focus panel. Each item leads
with a short kind label in a role color (`--danger` overdue, `--pin` due
today and milestones, `--accent` today's events and check-ins, `--tool`
comments). The
unread count sits in a `--tool` pill; while alerts are paused it turns into a
muted "zz". Read items stay listed under "Seen" in `--muted`.

## Version history

`src/routes/projects/[id]/history/+page.svelte` reuses the timeline: one
`--accent` dot per release (or week) with its title, a muted one-line
headline ("3 new things and 1 fix"), then small `--tool` headings per kind
(New, Fixed, Improved, Other changes). "Behind the scenes" (docs, tests, CI,
chores) is folded in a `<details>` so it doesn't crowd the rest. An entry's
area is a quiet `--border-soft` pill before its title; breaking changes get
a `--danger` pill. The tool tile sketches a tag above a commit line with a
merged branch.
