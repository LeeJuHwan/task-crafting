# Task Crafting

A personal sticky-note kanban for Obsidian. Put every piece of work on the board, keep work-in-progress under a limit, and review each week with flow metrics built from your own move history.

> The interface is in Korean. The plugin shows up in Obsidian as **흐름** (Flow).

## Features

- **Sticky-note board.** Columns, swimlanes and colored stickies you define yourself.
- **WIP limits.** A global in-progress limit plus optional per-column limits. Cards past the limit drop below a limit line, and moving a card over the limit asks for a reason.
- **Time-thief alerts.** Too much WIP, unplanned work, dependencies and neglected cards are counted live at the top of the board.
- **Priority levels.** Your own levels, e.g. P1 / P2 / P3 or Urgent / High / Normal, shown as a stamp on each sticky.
- **Weekly review.** Day-by-day timeline of what you touched, what you finished, and one thing to change next week.
- **Metrics.** Throughput, flow time, flow efficiency, flow load and work distribution over the last four weeks.
- **Vault-native.** Everything is stored in one JSON file in your vault. Card notes and weekly review notes are plain Markdown.

## Installation

### Manual

1. Download `main.js`, `manifest.json` and `styles.css` from the latest [release](../../releases).
2. Create the folder `<your vault>/.obsidian/plugins/flow-board/` and put the three files in it.
3. Reload Obsidian, then enable **흐름** in **Settings → Community plugins**.

### From source

```bash
npm install
npm run obsidian                          # builds into dist-obsidian/
node obsidian/build.mjs "/path/to/vault"  # builds and installs into a vault
```

## Usage

### Open the board

- Click the sticky-note icon in the left ribbon, or
- Run **흐름: 보드 열기** (Open board) from the command palette.

### Add work

- Press **Cmd/Ctrl + Shift + N** anywhere in Obsidian, or **N** while the board is focused.
- Write one task per line. Pasting several lines creates one sticky per line.
- Pick a color, marks and a priority, then press **Enter** to add to the queue, or **Cmd/Ctrl + Enter** to start it right away.
- You can also double-click an empty spot in any column to write a sticky in place.

### Move work

- Drag stickies between columns and lanes, or use the **Move** buttons in the card panel.
- Moving a card into a waiting column asks what you are waiting on. Moving past a WIP limit asks for a reason; both are recorded.
- The queue is numbered in the order you will start things. The in-progress column is ordered top-down by what to finish first.
- Click a sticky to open the card panel. Double-click it to rename it.

### Card panel

| Section | What it does |
|---|---|
| Move / order | Change column, or move up and down in the queue. |
| Priority | Set a priority level. |
| Waiting on | Who or what the card is waiting for. Earlier entries appear as quick picks. |
| Color / marks | Work type color and marks (e.g. unplanned, blocked). |
| Hold +1 | Count how many times this card was put on hold for other work. |
| Memo / note | A short memo, or **노트 만들기** to create a linked Markdown note. |
| Links | Parent task, prerequisites, and who is waiting on you. |
| Card info | Ticket ID, due date, lane. |
| History | Every move, edit and override reason. |

### Weekly review and metrics

- **회고** (Review) shows the week's summary, a day-by-day timeline, neglected cards, and a field for one change to try next week. That note is pinned at the top of next week's review.
- **지표** (Metrics) shows flow efficiency, work distribution, four-week trends and the time thieves for the selected week.
- Use **예시 4주로 미리 보기** to preview both screens with sample data.

### Rules

Open **Settings → 흐름** or the **나 → 내 규칙** menu to define:

- **Statuses** with a name, a meaning (queue, in progress, waiting, done, backlog) and an optional limit
- **Swimlanes**
- **Sticky colors**
- **Marks**
- **Priority levels**, with presets for P1–P3 or Urgent / High / Normal
- **Priority rule**, a sentence shown above the queue
- **WIP limit** and the reminder threshold in days

## Commands

| Command | Default hotkey |
|---|---|
| 흐름: 보드 열기 (Open board) | |
| 흐름: 작성하기 (Add work) | Cmd/Ctrl + Shift + N |
| 흐름: 이번 주 회고 노트 쓰기 (Write this week's review note) | |

## Data

| Path | Contents |
|---|---|
| `흐름/flow.json` | Rules and the full event history, one event per line. The board is rebuilt by replaying it. |
| `흐름/카드/*.md` | Card notes created from the card panel. |
| `흐름/회고/YYYY-Www.md` | Weekly review notes. Only the block between the `flow:start` and `flow:end` comments is rewritten, so text you add below it is kept. |

- The folder name can be changed in settings.
- Changes to `flow.json` made on another device, for example through iCloud, are picked up automatically.
- Use **나 → 백업 내보내기 / 백업 불러오기** to export or import the whole board as a JSON file.

## Development

```bash
npm run dev       # web version at http://localhost:5173
npm run obsidian  # type-check and build the plugin
```

The same React app runs on the web, with IndexedDB storage, and inside Obsidian, with vault storage. Only the storage layer (`src/store/repo.ts`) and the host (`src/host.ts`) differ between the two.
