'use strict';

const sim = StanCapitalSimulation;
const $ = id => document.getElementById(id);
const labels = {
  phase: { draft: '草稿', pending: '待審', queued: '待成交', filled: '已成交', rejected: '未通過',
    expired: '已到期', cancelled: '已取消' },
  role: { researcher: '交易員', reviewer: '風控', system: '模擬撮合' },
  action: { submit: '送審', approve: '審核', return: '退回', fill: '成交檢查', expire: '到期', cancel: '取消' },
};
const guides = {
  steady: '順序體驗送審、核准與下一筆成交。',
  spike: '在價格跳升前送審，跳升後再核准，比對風控結果。',
  limit: '預設買入限價 99.00，核准後重播到賣一觸價。',
};
const phaseGuides = {
  draft: '確認方向、數量和委託類型後送審。',
  pending: '可先重播行情，再切換到風控角色審核。',
  queued: '繼續重播。限價單在達到指定價格前維持待成交。',
  filled: '繼續重播，查看成交後的模擬損益變化。',
  rejected: '可在下方查看未通過的價格和原因。',
  expired: '可以重置情境後再試一次。',
  cancelled: '可以重置情境後提交新的模擬單。',
};
const format = new Intl.NumberFormat('zh-TW', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = cents => format.format(cents / 100);
const scenarioButtons = [...document.querySelectorAll('[data-scenario]')];
let state = sim.initial();
let error = '';

function ticket() {
  const rawLimit = $('limit-price').value;
  const limit = /^\d+(?:\.\d{1,2})?$/.test(rawLimit) ? Math.round(Number(rawLimit) * 100) : NaN;
  return { side: $('side').value, quantity: Number($('quantity').value), type: $('order-type').value, limit };
}

function displayChart() {
  const pane = $('market-chart');
  const width = pane.clientWidth;
  const height = pane.clientHeight;
  if (!width || !height) return;
  const scale = Math.max(1, window.devicePixelRatio || 1);
  pane.width = Math.round(width * scale);
  pane.height = Math.round(height * scale);
  const ctx = pane.getContext('2d');
  if (!ctx) return;
  ctx.scale(scale, scale);
  const margin = { left: 52, right: 18, top: 14, bottom: 25 };
  const actualCount = state.cursor + 1;
  const total = sim.scenarios[state.scenario].mids.length;
  const quotes = Array.from({ length: actualCount }, (_, index) => sim.quoteAt(state.scenario, index));
  const values = quotes.map(quote => quote.midpoint);
  const min = Math.floor((Math.min(...values) - 100) / 100) * 100;
  const max = Math.ceil((Math.max(...values) + 100) / 100) * 100;
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const x = index => margin.left + index * plotWidth / (total - 1);
  const y = price => margin.top + (max - price) * plotHeight / (max - min);
  const baseline = height - margin.bottom;
  ctx.font = '11px Menlo, monospace';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#a6b8bb';
  ctx.strokeStyle = '#33464e';
  for (let i = 0; i <= 4; i++) {
    const value = min + (max - min) * i / 4;
    const py = y(value);
    ctx.textAlign = 'right';
    ctx.fillText(money(value), margin.left - 8, py + 4);
    ctx.beginPath(); ctx.moveTo(margin.left, py); ctx.lineTo(width - margin.right, py); ctx.stroke();
  }
  ctx.textAlign = 'center';
  const tickIndices = width < 470 ? [0, 2, 5, 7] : [0, 1, 2, 3, 4, 5, 6, 7];
  for (const i of tickIndices) {
    ctx.fillText(sim.quoteAt(state.scenario, i).time, x(i), height - 5);
  }
  const gradient = ctx.createLinearGradient(0, margin.top, 0, baseline);
  gradient.addColorStop(0, 'rgba(167, 223, 189, .28)');
  gradient.addColorStop(1, 'rgba(167, 223, 189, .02)');
  ctx.beginPath();
  ctx.moveTo(x(0), baseline);
  values.forEach((value, i) => ctx.lineTo(x(i), y(value)));
  ctx.lineTo(x(actualCount - 1), baseline);
  ctx.closePath();
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.beginPath();
  values.forEach((value, i) => i === 0 ? ctx.moveTo(x(i), y(value)) : ctx.lineTo(x(i), y(value)));
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#a7dfbd';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x(actualCount - 1), y(values[actualCount - 1]), 4, 0, 2 * Math.PI);
  ctx.fillStyle = '#a7dfbd';
  ctx.fill();
}

function renderAudit() {
  $('audit-log').replaceChildren();
  $('empty-log').hidden = state.audit.length > 0;
  $('audit-table').hidden = state.audit.length === 0;
  for (const event of state.audit.slice().reverse()) {
    const row = document.createElement('tr');
    row.dataset.result = event.result;
    const fields = [event.time, `${labels.role[event.actor]} · ${labels.action[event.action]}`,
      money(event.price), money(event.notional), event.message];
    for (const value of fields) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    }
    $('audit-log').append(row);
  }
}

function render() {
  const quote = sim.quoteAt(state.scenario, state.cursor);
  const total = sim.scenarios[state.scenario].mids.length;
  const closed = state.cursor === total - 1;
  const role = $('role').value;
  const activeTicket = state.order || ticket();
  const price = sim.executable(quote, activeTicket.side);
  const notional = price * activeTicket.quantity;
  $('risk-limit').textContent = money(sim.MONEY_LIMIT);
  $('calculation').textContent = Number.isInteger(activeTicket.quantity) && activeTicket.quantity > 0
    ? money(notional) : '—';
  $('calculation').dataset.over = String(notional > sim.MONEY_LIMIT);
  $('market-price').textContent = money(quote.midpoint);
  $('market-bid').textContent = money(quote.bid);
  $('market-ask').textContent = money(quote.ask);
  $('market-time').textContent = quote.time;
  $('replay-status').textContent = `${state.cursor + 1} / ${total} 筆`;
  $('chart-summary').textContent = `重播至 ${quote.time}，中間價 ${money(quote.midpoint)}。圖線僅顯示已播放行情。`;
  $('market-chart').setAttribute('aria-label', '已播放行情的中間價折線圖');
  $('scenario-description').textContent = guides[state.scenario];
  $('advance').disabled = closed;
  $('state-label').textContent = labels.phase[state.phase];
  $('state-label').dataset.phase = state.phase;
  $('ticket-fields').disabled = state.phase !== 'draft' || closed;
  $('limit-field').hidden = activeTicket.type !== 'limit';
  $('submit').hidden = state.phase !== 'draft' || role !== 'researcher';
  $('submit').disabled = closed;
  $('review').hidden = state.phase !== 'pending' || role !== 'reviewer';
  $('return').hidden = $('review').hidden;
  $('cancel').hidden = role !== 'researcher' || !['pending', 'queued'].includes(state.phase);
  const last = state.audit.at(-1);
  let guidance = phaseGuides[state.phase];
  if (state.phase === 'draft' && role === 'reviewer') guidance = '切換到交易員角色後可送審。';
  if (closed && state.phase === 'draft') guidance = '本段行情已結束。請重置情境後送審。';
  $('feedback').textContent = error || (last?.result === 'blocked' ? last.message : guidance);
  $('feedback').dataset.alert = String(Boolean(error) || last?.result === 'blocked');
  scenarioButtons.forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.scenario === state.scenario));
  });

  const fill = state.order?.fill;
  $('fill-summary').hidden = !fill;
  if (fill) {
    $('fill-price').textContent = `${state.order.quantity} × ${money(fill.price)}`;
    $('fill-fee').textContent = money(fill.fee);
    const pnl = sim.markToMarket(state.order, quote);
    $('pnl').textContent = `${pnl > 0 ? '+' : ''}${money(pnl)}`;
    $('pnl').dataset.alert = String(pnl < 0);
  }
  renderAudit();
  displayChart();
}

function act(action) {
  try {
    state = sim.step(state, { action, role: $('role').value, ticket: ticket() });
    error = '';
  } catch (failure) {
    error = failure.message;
  }
  render();
}

function reset(scenario) {
  state = sim.initial(scenario);
  error = '';
  $('role').value = 'researcher';
  $('quantity').value = '10';
  $('side').value = 'buy';
  $('order-type').value = scenario === 'limit' ? 'limit' : 'market';
  $('limit-price').value = '99.00';
  render();
}

scenarioButtons.forEach(button => {
  button.addEventListener('click', () => {
    if (state.scenario !== button.dataset.scenario) reset(button.dataset.scenario);
  });
});
$('reset').addEventListener('click', () => reset(state.scenario));
$('ticket-form').addEventListener('submit', event => { event.preventDefault(); act('submit'); });
for (const [id, action] of [['advance', 'advance'], ['review', 'approve'], ['return', 'return'], ['cancel', 'cancel']]) {
  $(id).addEventListener('click', () => act(action));
}
for (const id of ['role', 'side', 'quantity', 'order-type', 'limit-price']) {
  $(id).addEventListener('input', () => { error = ''; render(); });
}
$('interactive').hidden = false;
render();
if (typeof ResizeObserver === 'function') new ResizeObserver(displayChart).observe($('market-chart'));
