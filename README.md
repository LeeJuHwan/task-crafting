# TaskCrafting

A sticky-note kanban for Obsidian. Keep work-in-progress under a limit, see what is stuck, and review each week from your own history.

![TaskCrafting board inside Obsidian](docs/images/landing-board.png)

![Features: WIP limits, time thieves, priority levels, weekly review, flow metrics, plain files in your vault](docs/images/landing-features.png)

> The interface is in Korean.

## Install

**Community plugins:** open **Settings → Community plugins → Browse**, search for **TaskCrafting**, then install and enable it.

**Manual:** download `main.js`, `manifest.json` and `styles.css` from the latest [release](../../releases). Put them in `<vault>/.obsidian/plugins/task-crafting/`, then enable **TaskCrafting** in **Settings → Community plugins**.

## Use

1. Run **TaskCrafting: Open board** from the command palette, or click the sticky-note icon in the ribbon.
2. Run **TaskCrafting: Add work**, or press **N** on the board. Write one task per line.
3. Drag stickies between columns. Click a sticky to edit it.
4. Set your columns, WIP limit, lanes, colors and priority levels in **Settings → TaskCrafting**.
5. At the end of the week, run **TaskCrafting: Open weekly review** and **TaskCrafting: Open stats**.

You can bind a hotkey to **Add work** in **Settings → Hotkeys**.

## Data

Everything is stored in your vault:

- `TaskCrafting/flow.json`: board, rules and history
- `TaskCrafting/cards/`: card notes
- `TaskCrafting/reviews/`: weekly review notes

The folder can be changed in settings.

## License

MIT
