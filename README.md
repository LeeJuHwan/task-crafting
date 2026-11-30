# Task crafting

A sticky-note kanban for Obsidian. Keep work-in-progress under a limit, see what is stuck, and review each week from your own history.

> The interface is in Korean.

## Install

**Community plugins:** open **Settings → Community plugins → Browse**, search for **Task crafting**, then install and enable it.

**Manual:** download `main.js`, `manifest.json` and `styles.css` from the latest [release](../../releases). Put them in `<vault>/.obsidian/plugins/task-crafting/`, then enable **Task crafting** in **Settings → Community plugins**.

## Use

1. Run **Task crafting: Open board** from the command palette, or click the sticky-note icon in the ribbon.
2. Run **Task crafting: Add work**, or press **N** on the board. Write one task per line.
3. Drag stickies between columns. Click a sticky to edit it.
4. Set your columns, WIP limit, lanes, colors and priority levels in **Settings → Task crafting**.
5. Check **회고** (Review) and **지표** (Metrics) at the end of the week.

You can bind a hotkey to **Add work** in **Settings → Hotkeys**.

## Data

Everything is stored in your vault:

- `task-crafting/flow.json`: board, rules and history
- `task-crafting/cards/`: card notes
- `task-crafting/reviews/`: weekly review notes

The folder can be changed in settings.

## License

MIT
