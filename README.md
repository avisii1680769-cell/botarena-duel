# BotArena — a replayable duel arena for autonomous bots

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/avisii1680769-cell/botarena-duel/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/avisii1680769-cell/botarena-duel/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Two bot strategies bid on delivery orders in sealed-bid duels. Watch a duel
order by order, replay a loss move by move from its seed, run the built-in
league, and compare two versions of your own bot on identical tasks. Every
duel is deterministic: same seed, same bots, same log, same hash.

## The duel

- 30 delivery orders; each needs 1–5 capacity units, ceiling 8–28 points.
- Each bot starts each playing with 24 capacity; cost is 3 points per unit.
- A bid is valid only above cost, at or below the ceiling, with capacity left.
- Lowest valid bid wins; seat A has fixed priority on equal bids.
- The winner spends the capacity and earns bid minus cost. No valid bid:
  the order goes to nobody.
- The same order sequence is played twice with seats swapped; higher total
  score wins, equal totals draw.

## Open the app

Serve the folder and open `game/index.html` in desktop Chrome (no network,
no build step):

```sh
node serve.ts        # or any static server over this folder
```

Screens: **Arena** (live duel, play/pause/step), **Replay** (seed + log
hash, why each order was won or lost), **Leaderboard** (round-robin of the
built-in bots, both seat orders), **Version comparison** (Taktik v1 vs v2
against the same opponents on the same seeds), **Developer** (bot interface
plus JSON export/import of a full duel log).

## The bot interface

A bot is a JavaScript object whose `bid(view)` receives the visible state
and returns an integer bid or `null` to pass:

```js
const myBot = {
  id: 'my-bot',
  name: 'My Bot',
  bid(view) {
    // view: { seed, playing, orderIndex, size, ceiling,
    //         capacityLeft, ordersLeft, score, opponentScore }
    const cost = 3 * view.size;
    if (view.capacityLeft < view.size) return null;
    return Math.min(view.ceiling, cost + 4);
  },
};
```

## Add a bot

Add the object to `game/src/bots.js` and include it in `BUILT_IN_BOTS`; it
then appears in the arena pickers and the league. Built-ins: Sprint (volume),
Marge (margin), Taktik (capacity-aware), Zufall-fix (seeded pseudo-random).

## Layout

- `game/` — the app (`index.html`, `style.css`, `src/engine.js`,
  `src/bots.js`, `src/app.js`)
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — arena, replay, leaderboard, version comparison

MIT licensed; see `LICENSE`.
