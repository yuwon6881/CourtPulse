# CourtPulse design contract

CourtPulse is used by club players and hosts, mostly on a phone, often standing next to a court. A player
opens it to answer one of three questions: *when do I play, who is in, what do I owe?* Each screen answers its
question first, in large type, and keeps everything else quiet.

## Look

- **The court is the brand.** Mat green, white lines. `CourtLines` (a to-scale court) belongs to one hero per
  screen: the next game, a session, a profile, an empty page. Never put two green panels on one screen.
- **Surfaces, not boxes.** The page is `--app-ground`; content sits on `.surface` cards (20px radius, hairline from
  the shadow). Do not add a `border` to a card, and never put a bordered box inside a card: use spacing, a
  `divide-y divide-slate-200/70 dark:divide-white/6`, or `.inset-panel`.
- **People have faces.** Wherever a player is listed, show `Avatar` (seed = player id) or `AvatarStack`.
- Both themes are first class. `emerald-*` is the brand scale, `slate-*` the neutral scale, `amber-*` means money
  owed or a deadline, `blue-*` means waiting for confirmation, `rose-*` means destructive or lost. No other hues
  except the avatar tones, and no literal colours in feature code. In dark mode tint with `dark:bg-<hue>-400/10`.
- No gradients, glows, coloured outlines around cards or decorative icons beside every label.

## Type

Archivo only. `font-display` (wide) is for titles, `font-mono` means *tabular figures* (never a code face) and
`font-score` (condensed bold) is for the scoreboard: session times, match scores, headcounts, ratings, big money.

| Step | Use |
| --- | --- |
| `text-2xl font-bold font-display` | Page title (`PageHeader`) |
| `text-lg` / `text-base font-bold font-display` | Dialog title / card and section title |
| `text-sm` | Primary row text, phone buttons |
| `text-xs` (13px) | Secondary text, desktop controls |
| `text-2xs` (12px) | Metadata, badges |
| `text-3xs` (11px) | Tab labels and calendar tiles only |

Sentence case everywhere: "Add player", not "Add Player". No all-caps labels, no letter-spaced eyebrows, no
`text-[..px]`. Text on `slate-400` is for placeholders and disabled states only.

## Words

- Say what a person would say: "5 of 8 going", "Free to cancel until Wed 8 pm", "+3.0 points a game".
- One idea per line. If a row needs three `·` separators, something should move or go.
- A button says what happens and keeps its name through the flow: "Join session" → "You're in".
- Empty states say what will appear and offer the action. Errors say what to do next, without apologising.

## Components (`src/components/ui`)

`PageHeader`, `SectionHeader`, `Button`, `IconButton`, `Badge`, `Avatar`, `AvatarStack`, `DateBlock`, `SlotMeter`,
`NumberTicker`, `EmptyState`, `Skeleton`, `Dialog` + `DialogHeader/Body/Footer`, `Modal`, `ConfirmModal`, `Toast`,
`ActionMenu`, `ChoiceChips`, `SegmentedControl`, `TabPanel`, `SlidingIndicator`, `StyledSelect`, `StyledInput`,
`NumberInput`. Reuse these before writing markup.

- **One `primary` button per view or dialog.** Others are `secondary`, `tonal`, `ghost`; `destructive` for a tinted
  delete, `danger` only to confirm one. Row actions beyond one or two go into a menu or the row's detail.
- **Tabs and filters look different.** `SegmentedControl` changes what is shown (or picks one of two answers in a
  form) and its content goes in a `TabPanel`. `ChoiceChips` narrow the list below them. Never stack two segmented
  controls.
- A list that is settled bill by bill has one button at the foot, not one in every row: ticked rows are what it
  settles, and with none ticked it settles them all. Its label says how many and how much. The club ledger and a
  final split (`session/SettlementList`) both work this way.
- Rows that show money share one set of columns: tick or picture, who, state, amount, menu. The state is a `Badge` of
  one width, and a row without a menu keeps its room, so the amounts stay in one line. What was covered or waived shows
  its amount muted, never as a zero.
- A `Badge` beside a name takes `inLine`, so that row is as tall as the others. Check rows at 320px with a long name
  and an amount over 1,000: names wrap or shorten, amounts are never cut.
- A change that could settle or reopen a bill shows it first: which bill, what it takes from the wallet and what is
  left to pay. Nothing is ticked for the organiser, and the main button says what happens as it stands.
- A dialog with tabs has one height for all of them (`className` on `Dialog`, `scrollKey` on `DialogBody`).
- Numbers held as a number use `NumberInput`, which can be emptied while typing.
- Every dialog uses `Dialog`/`Modal`: it brings the phone sheet, drag to dismiss, focus and scroll handling. Do not
  hand-write `fixed inset-0`.
- Touch targets are 44px on phones (the primitives do this). Text inputs stay at 16px on phones or iOS zooms.
- Tables are for `md` and up; phones get rows.
- Actions sit on the trailing edge, or full width on phones. Nothing floats left with dead space beside it.

## Motion (`src/components/ui/motion.ts`)

- Views: tabs rise, details push in from the right, back reverses it (`shell/ViewTransition`).
- Lists: `listContainer` + `listItem` on first appearance only. Do not re-animate when a filter changes a list.
- The pill behind a selected tab is `SlidingIndicator`. Never use `layoutId` for it: that measures the page, so the
  pill also moves up or down when the content under the tabs changes height or the page scrolls. A `layout` row in a
  list needs a `layoutDependency` for the same reason.
- What belongs to one view (like the balance card on Sessions) is rendered inside `ViewTransition`, so it never pushes
  the next view up or down.
- Indicators slide with `SPRING.snappy`; disclosure uses `collapse`; a confirmed action may use `SPRING.pop` once.
- Figures that change in place use `NumberTicker`. Meters fill once.
- Everything communicates a change of state. No looping decoration, no motion on scroll. Reduced motion is handled
  by `MotionConfig` and `index.css`; anything driven by hand must check `useReducedMotion`.

## Layout

- Compact < 768px: tab bar and sheets. 768–1023px: icon rail. From 1024px: sidebar. Content is at most `max-w-6xl`.
- Pages use `space-y-6`; cards `p-4 sm:p-5`; rows at least 56px tall.
- Check 360, 390, 768 and 1280px in both themes before shipping.
