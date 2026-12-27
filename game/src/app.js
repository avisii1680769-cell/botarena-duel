// BotArena screens: arena, replay, leaderboard, version comparison and
// the developer page. Everything renders from the real duel engine in
// engine.js; the same seed and bots always produce the same log.

import { runDuel, exportDuelLog, importDuelLog, START_CAPACITY } from './engine.js';
import { BUILT_IN_BOTS, botById, taktikV1Bot, taktikV2Bot } from './bots.js';

// Single mount point; each screen re-renders from engine state.
const app = document.getElementById('app');
const params = new URLSearchParams(location.search);

const state = {
  screen: 'arena',
  botA: 'taktik',
  botB: 'sprint',
  seed: 20261228,
  step: 17, // orders revealed in playing 1 (0..30), then playing 2
  playing: false,
  timer: null,
  replaySeed: 20261228,
  replayStep: 11,
  imported: null,
};

function esc(text) {
  return String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

function botOptions(selected) {
  return BUILT_IN_BOTS.map(
    (bot) => `<option value="${bot.id}" ${bot.id === selected ? 'selected' : ''}>${bot.name}</option>`,
  ).join('');
}

function currentDuel() {
  return runDuel(botById(state.botA), botById(state.botB), state.seed);
}

function seatCard(name, seatLabel, record, seat) {
  const bid = record ? record.bids[seat] : null;
  const won = record && record.winner === seat;
  const capacity = record ? record.capacityAfter[seat] : START_CAPACITY;
  const score = record ? record.scoreAfter[seat] : 0;
  return `<div class="card">
    <div class="seat"><h2>${esc(name)}</h2><span class="pill ${won ? 'gold' : ''}">seat ${seatLabel}${seatLabel === 'A' ? ' · tie priority' : ''}</span></div>
    <div class="mut">sealed bid</div>
    <div class="bid ${won ? 'win' : 'lose'}">${bid === null ? 'pass' : bid}${won ? ' ✓' : ''}</div>
    <div class="mut">capacity left ${capacity} / ${START_CAPACITY}</div>
    <div class="bar"><i style="width:${(capacity / START_CAPACITY) * 100}%"></i></div>
    <div>score <span class="score">${score}</span>${won ? ` <span class="pill gold">+${record.profit} profit</span>` : ''}</div>
  </div>`;
}

function orderTable(records, upto, names) {
  const rows = records
    .map((r, i) => {
      if (i >= upto) return `<tr class="mut"><td>${r.index + 1}</td><td colspan="6">sealed…</td></tr>`;
      const winner = r.winner < 0 ? 'nobody' : names[r.winner];
      return `<tr class="${i === upto - 1 ? 'cur' : ''} ${r.winner >= 0 ? 'winrow' : ''}">
        <td>${r.index + 1}</td><td>${r.size} units</td><td>≤ ${r.ceiling}</td>
        <td>${r.bids[0] ?? 'pass'}</td><td>${r.bids[1] ?? 'pass'}</td>
        <td>${esc(winner)}</td><td>${r.scoreAfter[0]} : ${r.scoreAfter[1]}</td></tr>`;
    })
    .join('');
  return `<table><tr><th>#</th><th>order</th><th>ceiling</th><th>${esc(names[0])} bid</th><th>${esc(names[1])} bid</th><th>winner</th><th>score</th></tr>${rows}</table>`;
}

function renderArena() {
  const log = currentDuel();
  const inFirst = state.step <= 30;
  const records = log.playings[inFirst ? 0 : 1];
  const upto = inFirst ? state.step : state.step - 30;
  const names = inFirst ? [botById(state.botA).name, botById(state.botB).name] : [botById(state.botB).name, botById(state.botA).name];
  const record = upto > 0 ? records[upto - 1] : null;
  const done = state.step >= 60;
  app.innerHTML = `
    <div class="controls">
      <label>Bot A<select id="botA">${botOptions(state.botA)}</select></label>
      <label>Bot B<select id="botB">${botOptions(state.botB)}</select></label>
      <label>Seed<input id="seed" type="number" value="${state.seed}"></label>
      <button class="act primary" id="play">${state.playing ? 'Pause' : 'Play'}</button>
      <button class="act" id="back">◀ Step back</button>
      <button class="act" id="fwd">Step forward ▶</button>
      <button class="act" id="reset">Restart duel</button>
      <span class="pill">playing ${inFirst ? '1 of 2' : '2 of 2 (seats swapped)'} · order ${Math.min(upto, 30)} / 30</span>
    </div>
    <div class="bigseed"><small>seed</small> ${state.seed} <small>log hash</small> <span class="hash">${log.hash}</span></div>
    <div class="grid">${seatCard(names[0], 'A', record, 0)}${seatCard(names[1], 'B', record, 1)}</div>
    <div class="reason">${record ? `Order ${record.index + 1}: ${record.size} units, ceiling ${record.ceiling}, cost ${3 * record.size}. ${esc(record.reason)}` : 'Press play or step forward to reveal the first sealed bids.'}
    ${done ? `<br><strong>Duel over: ${esc(botById(state.botA).name)} ${log.totalA} — ${log.totalB} ${esc(botById(state.botB).name)} · ${log.winner === 'draw' ? 'draw' : `${esc(botById(log.winner).name)} wins`}</strong>` : ''}</div>
    <div class="card"><h3>Orders ${inFirst ? '(playing 1)' : '(playing 2, seats swapped)'}</h3>${orderTable(records, upto, names)}</div>`;
  document.getElementById('botA').onchange = (e) => { state.botA = e.target.value; state.step = 0; render(); };
  document.getElementById('botB').onchange = (e) => { state.botB = e.target.value; state.step = 0; render(); };
  document.getElementById('seed').onchange = (e) => { state.seed = Number(e.target.value) || 1; state.step = 0; render(); };
  document.getElementById('back').onclick = () => { state.step = Math.max(0, state.step - 1); render(); };
  document.getElementById('fwd').onclick = () => { state.step = Math.min(60, state.step + 1); render(); };
  document.getElementById('reset').onclick = () => { state.step = 0; stopPlay(); render(); };
  document.getElementById('play').onclick = () => (state.playing ? (stopPlay(), render()) : startPlay());
}

function startPlay() {
  state.playing = true;
  state.timer = setInterval(() => {
    state.step = Math.min(60, state.step + 1);
    if (state.step >= 60) stopPlay();
    render();
  }, 650);
  render();
}

function stopPlay() {
  state.playing = false;
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
}

function renderReplay() {
  const log = state.imported ?? runDuel(botById(state.botA), botById(state.botB), state.replaySeed);
  const records = log.playings[0];
  const upto = Math.max(1, Math.min(30, state.replayStep));
  const record = records[upto - 1];
  const names = [botById(log.botA).name, botById(log.botB).name];
  app.innerHTML = `
    <div class="controls">
      <label>Replay seed<input id="rseed" type="number" value="${state.replaySeed}"></label>
      <button class="act" id="ropen">Open replay</button>
      <button class="act" id="rback">◀ Prev order</button>
      <button class="act" id="rfwd">Next order ▶</button>
      <span class="pill">${esc(names[0])} vs ${esc(names[1])} · order ${upto} / 30</span>
    </div>
    <div class="bigseed"><small>seed</small> ${log.seed} <small>log hash</small> <span class="hash">${log.hash}</span></div>
    <p class="mut">Same seed, same bots, same log — every time. Step through and read why each order was won or lost.</p>
    <div class="grid">${seatCard(names[0], 'A', record, 0)}${seatCard(names[1], 'B', record, 1)}</div>
    <div class="reason">Order ${record.index + 1}: ${record.size} units, ceiling ${record.ceiling}, cost ${3 * record.size}.
      Bids ${record.bids[0] ?? 'pass'} vs ${record.bids[1] ?? 'pass'}. <strong>${esc(record.reason)}</strong></div>
    <div class="card">${orderTable(records, upto, names)}</div>`;
  document.getElementById('ropen').onclick = () => {
    state.replaySeed = Number(document.getElementById('rseed').value) || 1;
    state.imported = null;
    render();
  };
  document.getElementById('rback').onclick = () => { state.replayStep = Math.max(1, state.replayStep - 1); render(); };
  document.getElementById('rfwd').onclick = () => { state.replayStep = Math.min(30, state.replayStep + 1); render(); };
}

export function runLeague(seeds = [11, 222, 3333]) {
  const table = new Map(BUILT_IN_BOTS.map((bot) => [bot.id, { bot, w: 0, d: 0, l: 0, pts: 0, score: 0, duels: 0 }]));
  for (const a of BUILT_IN_BOTS) {
    for (const b of BUILT_IN_BOTS) {
      if (a.id >= b.id) continue;
      for (const seed of seeds) {
        const log = runDuel(a, b, seed);
        const ra = table.get(a.id);
        const rb = table.get(b.id);
        ra.duels += 1; rb.duels += 1;
        ra.score += log.totalA; rb.score += log.totalB;
        if (log.winner === 'draw') { ra.d += 1; rb.d += 1; ra.pts += 1; rb.pts += 1; }
        else if (log.winner === a.id) { ra.w += 1; rb.l += 1; ra.pts += 3; }
        else { rb.w += 1; ra.l += 1; rb.pts += 3; }
      }
    }
  }
  return [...table.values()].sort((x, y) => y.pts - x.pts || y.score - x.score);
}

function renderLeague() {
  const rows = runLeague()
    .map((r, i) => `<tr><td>${i + 1}</td><td><strong>${esc(r.bot.name)}</strong><br><span class="mut">${esc(r.bot.blurb)}</span></td>
      <td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td><strong>${r.pts}</strong></td><td>${(r.score / r.duels).toFixed(1)}</td></tr>`)
    .join('');
  app.innerHTML = `<div class="card"><h2>Leaderboard — round-robin, both seat orders</h2>
    <p class="mut">Every pair duels on seeds 11, 222, 3333 (each duel already plays both seat orders). League points: 3 per win, 1 per draw.</p>
    <table><tr><th>#</th><th>bot</th><th>W</th><th>D</th><th>L</th><th>points</th><th>avg score</th></tr>${rows}</table></div>`;
}

function renderCompare() {
  const opponents = BUILT_IN_BOTS.filter((bot) => bot.id !== 'taktik');
  const seeds = [7, 77, 777];
  let rows = '';
  let changed = [];
  let sumV1 = 0;
  let sumV2 = 0;
  for (const opp of opponents) {
    for (const seed of seeds) {
      const v1 = runDuel(taktikV1Bot, opp, seed);
      const v2 = runDuel(taktikV2Bot, opp, seed);
      sumV1 += v1.totalA;
      sumV2 += v2.totalA;
      rows += `<tr><td>${esc(opp.name)}</td><td>${seed}</td><td>${v1.totalA} : ${v1.totalB}</td><td>${v2.totalA} : ${v2.totalB}</td>
        <td>${v2.totalA - v1.totalA >= 0 ? '+' : ''}${v2.totalA - v1.totalA}</td></tr>`;
      v1.playings[0].forEach((r, i) => {
        const r2 = v2.playings[0][i];
        if (r.winner !== r2.winner && changed.length < 8) {
          changed.push(`seed ${seed} vs ${opp.name}, order ${i + 1}: v1 bid ${r.bids[0] ?? 'pass'} (${r.winner === 0 ? 'won' : 'lost'}), v2 bid ${r2.bids[0] ?? 'pass'} (${r2.winner === 0 ? 'won' : 'lost'})`);
        }
      });
    }
  }
  app.innerHTML = `<div class="card"><h2>Version comparison — Taktik v1 vs v2</h2>
    <p class="mut">Same three opponents, same seeds, identical orders. Only the bidding function changed.</p>
    <div class="grid">
      <div class="card"><h3>Taktik v1 (flat)</h3><div class="score">${sumV1}</div><div class="mut">total score over 9 duels</div></div>
      <div class="card"><h3>Taktik v2 (capacity-aware)</h3><div class="score">${sumV2}</div><div class="mut">total score · difference ${sumV2 - sumV1 >= 0 ? '+' : ''}${sumV2 - sumV1}</div></div>
    </div>
    <table><tr><th>opponent</th><th>seed</th><th>v1 duel</th><th>v2 duel</th><th>Δ own score</th></tr>${rows}</table>
    <h3 style="margin-top:16px">Orders where the result changed</h3>
    <ul>${changed.map((line) => `<li>${esc(line)}</li>`).join('') || '<li>None in playing 1.</li>'}</ul></div>`;
}

function renderDev() {
  const log = currentDuel();
  app.innerHTML = `<div class="grid">
    <div class="card"><h2>Developer — the bot interface</h2>
      <p>A bot is a JavaScript function that receives the visible state and returns an integer bid, or <code>null</code> to pass. It never sees the opponent's bid.</p>
      <pre>const myBot = {
  id: 'my-bot',
  name: 'My Bot',
  bid(view) {
    // view: { seed, playing, orderIndex, size,
    //         ceiling, capacityLeft, ordersLeft,
    //         score, opponentScore }
    const cost = 3 * view.size;
    if (view.capacityLeft &lt; view.size) return null;
    return Math.min(view.ceiling, cost + 4);
  },
};</pre>
      <p class="mut">Valid bids are integers above cost (${'3 × size'}), at or below the ceiling, with enough capacity left. Lowest valid bid wins; seat A has fixed tie priority. Add your bot to <code>game/src/bots.js</code> and it joins the arena and the league.</p>
    </div>
    <div class="card"><h2>Duel log export / import</h2>
      <p class="mut">Full JSON log of the current arena duel (seed ${log.seed}, hash <span class="hash">${log.hash}</span>). Paste a log and import it into the replay screen; altered logs fail the hash check.</p>
      <textarea id="logbox">${esc(exportDuelLog(log))}</textarea>
      <div class="controls" style="margin-top:12px">
        <button class="act primary" id="import">Import into replay</button>
        <span class="pill" id="importmsg">hash verified on import</span>
      </div>
    </div></div>`;
  document.getElementById('import').onclick = () => {
    try {
      state.imported = importDuelLog(document.getElementById('logbox').value);
      state.screen = 'replay';
      syncTabs();
      render();
    } catch (error) {
      document.getElementById('importmsg').textContent = error.message;
    }
  };
}

function render() {
  ({ arena: renderArena, replay: renderReplay, league: renderLeague, compare: renderCompare, dev: renderDev })[state.screen]();
}

function syncTabs() {
  document.querySelectorAll('#tabs button').forEach((button) => {
    button.classList.toggle('on', button.dataset.screen === state.screen);
  });
}

document.querySelectorAll('#tabs button').forEach((button) => {
  button.onclick = () => { stopPlay(); state.screen = button.dataset.screen; syncTabs(); render(); };
});

// Screenshot states: ?shot=arena|replay|league|compare
const shot = params.get('shot');
if (shot === 'replay') { state.screen = 'replay'; state.replayStep = 14; }
if (shot === 'league') state.screen = 'league';
if (shot === 'compare') state.screen = 'compare';
if (shot === 'arena') { state.screen = 'arena'; state.step = 19; }
syncTabs();
render();
