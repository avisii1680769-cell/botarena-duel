// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// A duel is 30 orders played twice with seats swapped. Every order needs
// 1-5 capacity units and pays at most 8-28 points. Each bot starts each
// playing with 24 capacity; cost is 3 points per unit. A bid is valid only
// when it is an integer above cost, at or below the ceiling, and the bot
// still has the capacity. Lowest valid bid wins; on equal bids seat A has
// priority (fixed, and shown in the app). The winner spends the capacity
// and earns bid minus cost. No valid bid: the order goes to nobody.

// The sponsor's fixed numbers; the app footer repeats them for players.
export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;

// mulberry32: tiny seeded PRNG, same stream in every browser and Node.
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function ordersForSeed(seed) {
  const rand = seededRandom(seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i += 1) {
    orders.push({
      index: i,
      size: 1 + Math.floor(rand() * 5),
      ceiling: 8 + Math.floor(rand() * 21),
    });
  }
  return orders;
}

export function isValidBid(bid, order, capacityLeft) {
  return (
    Number.isInteger(bid) &&
    bid > COST_PER_UNIT * order.size &&
    bid <= order.ceiling &&
    capacityLeft >= order.size
  );
}

function askBot(bot, view) {
  const bid = bot.bid(view);
  return bid === null || bid === undefined ? null : bid;
}

// One playing of the order sequence. seatBots[0] sits in seat A (tie
// priority), seatBots[1] in seat B. Returns per-order records.
export function playSequence(orders, seatBots, seed, playing) {
  const capacity = [START_CAPACITY, START_CAPACITY];
  const score = [0, 0];
  const records = [];
  for (const order of orders) {
    const bids = seatBots.map((bot, seat) =>
      askBot(bot, {
        seed,
        playing,
        orderIndex: order.index,
        size: order.size,
        ceiling: order.ceiling,
        capacityLeft: capacity[seat],
        ordersLeft: ORDERS_PER_DUEL - order.index,
        score: score[seat],
        opponentScore: score[1 - seat],
      }),
    );
    const valid = bids.map((bid, seat) => isValidBid(bid, order, capacity[seat]));
    let winner = -1;
    if (valid[0] && valid[1]) winner = bids[0] <= bids[1] ? 0 : 1;
    else if (valid[0]) winner = 0;
    else if (valid[1]) winner = 1;
    let profit = 0;
    if (winner >= 0) {
      profit = bids[winner] - COST_PER_UNIT * order.size;
      capacity[winner] -= order.size;
      score[winner] += profit;
    }
    records.push({
      playing,
      index: order.index,
      size: order.size,
      ceiling: order.ceiling,
      bids,
      valid,
      winner,
      profit,
      capacityAfter: [...capacity],
      scoreAfter: [...score],
      reason: explain(order, bids, valid, winner),
    });
  }
  return { records, score, capacity };
}

export function explain(order, bids, valid, winner) {
  const cost = COST_PER_UNIT * order.size;
  if (winner < 0) {
    if (order.ceiling <= cost) return `Ceiling ${order.ceiling} never beats cost ${cost}: nobody can profit.`;
    return 'No valid bid: both passed or bid outside the rules.';
  }
  const loser = 1 - winner;
  if (!valid[loser]) {
    return bids[loser] === null
      ? `Seat ${'AB'[loser]} passed, seat ${'AB'[winner]} takes it alone.`
      : `Seat ${'AB'[loser]} bid ${bids[loser]} was invalid, seat ${'AB'[winner]} wins.`;
  }
  if (bids[0] === bids[1]) return `Equal bids ${bids[0]}: seat A has fixed priority.`;
  return `Seat ${'AB'[winner]} underbid ${bids[loser]} with ${bids[winner]}.`;
}

// Full duel: same orders twice, seats swapped, totals decide.
export function runDuel(botA, botB, seed) {
  const orders = ordersForSeed(seed);
  const first = playSequence(orders, [botA, botB], seed, 1);
  const second = playSequence(orders, [botB, botA], seed, 2);
  const totalA = first.score[0] + second.score[1];
  const totalB = first.score[1] + second.score[0];
  const log = {
    game: 'botarena-duel-log',
    version: 1,
    seed,
    botA: botA.id,
    botB: botB.id,
    tiePriority: 'seat A',
    orders,
    playings: [first.records, second.records],
    totalA,
    totalB,
    winner: totalA === totalB ? 'draw' : totalA > totalB ? botA.id : botB.id,
  };
  log.hash = hashLog(log);
  return log;
}

// FNV-1a over the canonical JSON (hash field excluded): short, stable.
export function hashLog(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function exportDuelLog(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLog(text) {
  const log = JSON.parse(text);
  if (log.game !== 'botarena-duel-log') throw new Error('Not a BotArena duel log.');
  if (hashLog(log) !== log.hash) throw new Error('Log hash mismatch: file was altered.');
  return log;
}
