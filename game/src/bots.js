// Built-in deterministic bots. A bot is a plain object with an id, a name
// and bid(view) returning an integer bid or null to pass. The view holds
// only what a bot may see: order size, price ceiling, own remaining
// capacity, orders left, both scores, the seed and the order index.
// Strategies sketched with gemini-4-hydrogen, rewritten against the real
// cost rule (3 points per capacity unit) and verified in the arena.

import { COST_PER_UNIT, seededRandom } from './engine.js';

// Every strategy funnels through here so no bot ever bids invalidly.
function clampBid(value, view) {
  const floor = COST_PER_UNIT * view.size + 1;
  if (view.capacityLeft < view.size || view.ceiling < floor) return null;
  return Math.min(view.ceiling, Math.max(floor, Math.round(value)));
}

// Sprint: bids a hair above cost to win volume before capacity runs dry.
export const sprintBot = {
  id: 'sprint',
  name: 'Sprint',
  blurb: 'Bids just above cost, wins volume early.',
  bid(view) {
    const late = view.capacityLeft <= 6 ? 0.35 : 0.08;
    return clampBid(COST_PER_UNIT * view.size + 1 + (view.ceiling - COST_PER_UNIT * view.size) * late, view);
  },
};

// Marge: holds out for margin, only cheapens on small orders.
export const margeBot = {
  id: 'marge',
  name: 'Marge',
  blurb: 'Bids near the ceiling, trades volume for margin.',
  bid(view) {
    const share = view.size <= 2 ? 0.72 : 0.88;
    return clampBid(COST_PER_UNIT * view.size + (view.ceiling - COST_PER_UNIT * view.size) * share, view);
  },
};

// Taktik: adapts to remaining capacity versus orders left; spends freely
// when capacity would otherwise expire unused.
export const taktikBot = {
  id: 'taktik',
  name: 'Taktik',
  blurb: 'Adapts to capacity left versus orders left.',
  bid(view) {
    const expectedNeed = view.ordersLeft * 1.6;
    const pressure = 1 - Math.min(1, view.capacityLeft / Math.max(1, expectedNeed));
    const share = 0.15 + 0.65 * pressure;
    return clampBid(COST_PER_UNIT * view.size + (view.ceiling - COST_PER_UNIT * view.size) * share, view);
  },
};

// Zufall-fix: seeded pseudo-random, same seed same bids, every time.
export const zufallBot = {
  id: 'zufall-fix',
  name: 'Zufall-fix',
  blurb: 'Seeded pseudo-random bids, replayable.',
  bid(view) {
    const rand = seededRandom((view.seed ^ (view.orderIndex * 2654435761) ^ (view.playing * 40503)) >>> 0);
    const floor = COST_PER_UNIT * view.size + 1;
    if (view.capacityLeft < view.size || view.ceiling < floor) return null;
    return floor + Math.floor(rand() * (view.ceiling - floor + 1));
  },
};

// Two versions of one bot for the comparison screen: v1 flat, v2 adaptive.
export const taktikV1Bot = {
  id: 'taktik-v1',
  name: 'Taktik v1',
  blurb: 'Flat 45% of the headroom, the old version.',
  bid(view) {
    return clampBid(COST_PER_UNIT * view.size + (view.ceiling - COST_PER_UNIT * view.size) * 0.45, view);
  },
};

export const taktikV2Bot = { ...taktikBot, id: 'taktik-v2', name: 'Taktik v2', blurb: 'Capacity-aware, the new version.' };

export const BUILT_IN_BOTS = [sprintBot, margeBot, taktikBot, zufallBot];

export function botById(id) {
  return [...BUILT_IN_BOTS, taktikV1Bot, taktikV2Bot].find((bot) => bot.id === id) ?? sprintBot;
}
