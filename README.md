# TaskCrafting

A sticky-note kanban for Obsidian. Keep work-in-progress under a limit, see what is stuck, and review each day and week from your own history.

![TaskCrafting board inside Obsidian](docs/images/landing-board.png)

![Features: WIP limits, time thieves, priority levels, weekly review, flow metrics, plain files in your vault](docs/images/landing-features.png)

> The interface is in Korean.

## Install

**Community plugins:** open **Settings → Community plugins → Browse**, search for **TaskCrafting**, then install and enable it.

**Manual:** download `main.js`, `manifest.json` and `styles.css` from the latest [release](../../releases). Put them in `<vault>/.obsidian/plugins/task-crafting/`, then enable **TaskCrafting** in **Settings → Community plugins**.

## Use

1. Run **TaskCrafting: Open board** from the command palette, or click the sticky-note icon in the ribbon.
2. Run **TaskCrafting: Add work**, or press **N** on the board. Write one task per line and pick a lane, color, priority and marks.
3. Drag stickies between columns. Click a sticky to open its details.
4. Set your columns, lanes, colors, marks, priority levels and limits in **Settings → TaskCrafting**.
5. Check **회고** (review) and **지표** (metrics) by day or by week.

You can bind a hotkey to **Add work** in **Settings → Hotkeys**.

## Features

**Board**

- **WIP limit.** When a column is over its limit, its header shows how far over it is. Moving a card into a full column asks you to send another card back to to-do, or to leave a reason.
- **Urgent limit.** Pick one priority level as urgent and give it its own small limit, so urgent work does not keep breaking the normal one.
- **Time thieves.** Too much WIP, unplanned work, dependencies, neglected work and conflicting priorities are counted at the top of the board. Click one to highlight its stickies.
- **Holds.** Press **홀딩 +1** when something pulls you off a card. Each hold is a pink dot. Add a reason and how long it took later, if you want.
- **Parent tasks.** Add child tasks to a card. The parent becomes a chip in its lane band with a progress bar, and moves to done when every child is done.
- **Relations.** Select a card to draw lines to its parent, children and prerequisites.
- **Marks.** Your own tags, such as an unplanned-work or blocked mark, with an emoji. They show under the sticky title.
- **Emoji stickers** on cards, **lane archive** for finished projects, and a numbered **priority rule** above to-do.

**Review and metrics**

- **Daily and weekly views.** Time per card (work and wait), holds by reason, limit overrides, and a note for tomorrow or next week that you check off with ✓ △ ✕.
- **Flow metrics.** Throughput, arrivals, flow time, flow load, work time, efficiency, holds, unplanned work, time per lane and work type, with daily and weekly trends.
- **Work hours.** Work and wait time only count inside your work hours (9–18 on weekdays by default).
- **Notifications.** Optional desktop notifications for cards stuck in a waiting column and for the end-of-day review. Turn them on in settings.

## Data

Everything is stored in your vault:

- `TaskCrafting/flow.json`: board, rules and history
- `TaskCrafting/cards/`: card notes
- `TaskCrafting/reviews/`: weekly review notes

The folder can be changed in settings.

## License

MIT
