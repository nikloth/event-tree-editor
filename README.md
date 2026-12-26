# Orion's Community Toolbelt

**Unofficial mod suite for the grand strategy game ORION.** It used to be called Event Tree Editor.

Make [mods for ORION](https://www.loworbitgames.com/modding/) without writing files by hand: events as a branching tree, empires, technologies, crises and the interface. Export a mod the game can load. Everything is optional, so a mod can be a single event or just an empire. This is a fan-made tool, not made or endorsed by LowOrbitGames.

> **This tool is vibe coded.** All of its code was written by AI. It is tested, but it can still have mistakes. If you don't like that, or feel unsure about it, please don't use it.

## Start

**[Open Orion's Community Toolbelt](https://nikloth.github.io/orions-community-toolbelt/)** in your browser. Your mods are saved in your own browser, on your computer. Nothing is uploaded, and there are no cookies and no tracking. If you clear the browser's data for the site, the mods are gone too, so use **Save file** or a backup folder.

To work offline, download `index.html` and open it with a double-click. There is nothing to install, but a downloaded copy does not update itself. Chrome or Edge is best: there, **Save file** keeps writing to the same file. Other browsers download a new copy each time.

## What you can make

| Part | What you can set |
|---|---|
| Events | Decisions, chains of chapters, science ship work, chance, rewards |
| Empires | Ruler, ethics, government, colors, pictures, home system, character, first ships |
| Ruler and governor traits | Effects, and how they change the computer's mind |
| Planet buildings | What they make, prices and levels, for everyone or only your empire |
| Technologies | Research cost, bonuses, weapons, shields and armor, what they unlock, a picture |
| Crises | One of the eight kinds in the game, an invader of your own, and a story window |
| Interface | From one color to a complete overhaul: ready-made looks, round or cut corners, fonts, every style, a designer for buttons, map icons, panels of your own, and any part of a window of the game. Menu buttons in any order, the logo, the small texts and the alerts where you want them (a grid helps you place them), with a glow or a light along the border. One checkbox restyles every window from a few colors, and the menu, the resources and the time can move to another side of the map (new, see [Limits](#limits)). All in a live preview (main menu, galaxy map, system map and every window) that works like other editors: click to select, drag with snap lines, resize, copy, paste, undo |

## What it does

- **Skeletons:** start a new event empty, or with the steps in place, such as two paths, a risk or a science ship, and write the texts yourself.
- **New game versions:** when ORION is updated, one button in **Mod details** marks your mod as working with the new version, checks your events and makes a backup first.
- **Examples:** eighteen finished mini-mods to open, play and take apart, sorted into events, empires, technologies, crises and the interface.
- **Templates:** every new event, empire, trait, building, technology, crisis, invader and interface can start from a template, or from nothing.
- **Change what the game has:** open a file of the game's own empires, technologies, crises, invaders or planet buildings and edit it in the same forms. Your mod gets a changed copy.
- **Tree:** every step and every answer is a box. Click one to edit it, press **+** to grow a branch. Chapters of a longer story are numbered in the event list. **Whole chain** shows them side by side, with dashed lines from an answer to the later event it unlocks, and **All events** shows the whole mod.
- **Play event:** click through the event as a player would, without start rules and waiting times. Your path lights up in the tree. When a chapter ends, it goes on to the chapters your answers unlocked.
- **Compare:** lists every way through an event with its total costs and gains.
- **Problems:** checks the rules in the public guide as you type.
- **Science ships and chance:** start an event when a science ship surveys a planet, let the ship work there for some months, and let chance or a condition decide what happens. Messages and endings can give rewards too.
- **Room to work:** fold the list on the left or the panel on the right, or drag the edge of the panel to make it wider.
- **Guided or Sandbox:** the guide shows what to do next, with six short levels for events and a short list for every other part. Each task says why it matters and shows where to do it. Any of it can be skipped, in any order. Or start right away. Both use the whole tool, and you can switch at the top at any time.
- **Select, copy and paste:** mark several steps, answers or events and copy, move or delete them together, also into another mod. Search the whole mod, and use the keyboard for most things: press `?` for the list.
- **Stories that split:** the **+** next to a chapter makes another event for the same chapter, so each answer can have its own sequel.
- **Linked chapters:** choose on an answer which chapter it starts, or on a chapter which answers start it. The tool writes the flags for you, and marks every ending in the tree: **Whole story ends**, or **Goes on to chapter 2**.
- **Ids you choose:** ids start with the mod's name. You can use your author name instead, or both, and add a short random code so mods by different people do not clash. Change it any time before you publish, in **Mod details**. The rest of an event's id follows its title until you export the mod. If you build your own mod from an example, rename it and change its ids there first.
- **Export to ORION:** a ZIP to unpack in the game's `Mods` folder, with the mod folder inside or only its files. The test version removes the chance and the earliest start time, so events start sooner. **Wait** steps and other conditions stay. Technologies are cheap in it, and an extra event starts your crisis early.
- **Combine with a teammate:** each of you works in your own copy and sends the other a project file (**Save file**). Under **Import**, the tool shows what is new, what they changed and what you both changed, and you choose what to take. The interface is compared piece by piece, so one can do the main menu while another does the windows. Nothing goes through a server.
- **Import:** JSON files, mod ZIPs, mod folders and project files. Files the tool has no form for stay in the mod as they are. You can also drop files on the page.

## Saving

| | Where | When |
|---|---|---|
| Autosave | This browser | After every change |
| Backups | This browser | On opening, before an update, every 10 minutes of work, on save and export, or by hand |
| Backup folder | Your disk | While you work, once you have chosen a folder under **Backups**. Chrome and Edge only |
| Save file (Ctrl+S) | Your disk | When you press it |

Clearing the browser's site data removes the first two, so choose a backup folder, or use **Save file** for anything you want to keep. The tool reminds you when a mod is only in the browser. To get a mod back from the folder, use **Import** and choose its file.

Each backup says what changed since the one before. **Look inside** brings back a single event, part or panel and leaves the rest of your work alone. Automatic backups are thinned out with age: the newest 40, then one a day for a month, then one a week for a year.

A deleted mod goes to the bin under **Mods**, and stays there for 30 days.

## Updates

The website shows an **Update available** button when there is a new version. It saves your work first, and does not update if saving fails. The new version then backs up every mod before it changes anything.

## Limits

- It follows the public guide for ORION 0.3.5 and mod API 1.0.0. Surveys, science ship work, chance and lasting bonuses are not explained there. The tool writes them the way the game's own events do, and there may be more options than it knows.
- Ships and stations have no form. Fields the tool does not know can be added under **Advanced**, **Key and extra fields** or in the **JSON** tab.
- The tool knows 419 technologies of the game by name. A newer one, or one from another mod, can still be written, with a warning that it cannot be checked. The same goes for ships.
- Interface mods from this tool have been tried in ORION: colors, fonts, styles, corners and panels in the main menu work. Of the moved bars, one layout has been tried in ORION: the menu on the right, the resources and the time at the top. The map and the panel of a ship look right. Large windows were under the time; they now make room for it, but that has not been tried yet. The other kinds of mods have not been tested in the game yet.

## How it was made

This tool was made entirely with [Claude](https://claude.com/claude-code), Anthropic's AI. The author just sat back and ate popcorn whilst prompting. 🍿

That covers the code, the example stories, the tests and this README.

## License

The tool is free to use, change and share under the [MIT license](LICENSE).

Mods you make with it are yours. You can copy the built-in examples into your own mods without credit.

## Development

New work goes to the `development` branch. `main` is the stable version, and the website shows it.

The page and `version.json` are built from `src/`. Commit both, or the site will not offer the update:

```bash
node build.js
```

The tests need Playwright:

```bash
node tests/run.js
node tests/select.js
node tests/tour.js
node tests/crisis.js
node tests/templates.js
node tests/parts.js
node tests/update.js
node tests/saving.js
```
