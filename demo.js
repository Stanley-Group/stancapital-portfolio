'use strict';

const $ = (id) => document.getElementById(id);
const quantity = 10;
const limit = 1100;
const times = ['09:00', '09:01', '09:02'];
const scenarios = {
  within: { description: '價格小幅變動，10 單位的名目金額保持在上限以內。', prices: [100, 103, 105] },
  over: { description: '送審時試算可在上限內。播放下一筆後價格跳升，再試著核准。', prices: [100, 120, 125] },
};
const roles = { researcher: '交易研究員', reviewer: '風控審核人' };
const labels = { draft: '草稿', review: '待審閱', returned: '已退回', approved: '已核准' };
const actions = { submit: '送審', approve: '核准', return: '退回' };
const caseButtons = document.querySelectorAll('[data-case]');
const format = new Intl.NumberFormat('zh-TW');
let scenario = 'within';
let cursor = 0;
let phase = 'draft';

function decide(state, role, action, price) {
  if (action === 'submit') {
    if (role !== 'researcher') return { reason: '交易研究員才能送審。' };
    if (state !== 'draft' && state !== 'returned') return { reason: '目前狀態無法再次送審。' };
    return { next: 'review', reason: '已記錄送審時的試算結果。' };
  }
  if (role !== 'reviewer') return { reason: '風控審核人才有審閱權限。' };
  if (state !== 'review') return { reason: '目前沒有待審閱的意向。' };
  if (action === 'return') return { next: 'returned', reason: '已退回給交易研究員。' };
  if (action !== 'approve') return { reason: '無法辨識此操作。' };

  const amount = price * quantity;
  if (amount > limit) return { reason: `最新名目金額 ${format.format(amount)} 超過上限 ${format.format(limit)}。` };
  return { next: 'approved', reason: `最新名目金額 ${format.format(amount)} 在上限以內，模擬意向已核准。` };
}

function render() {
  const data = scenarios[scenario];
  const current = data.prices[cursor];
  $('state-label').textContent = labels[phase];
  $('scenario-description').textContent = data.description;
  $('calculation').textContent = `最新試算：${current} × ${quantity} = ${format.format(current * quantity)}`;
  $('replay-status').textContent = `已播放 ${cursor + 1}／${times.length} 筆。`;
  $('advance').disabled = cursor === times.length - 1;
  caseButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.case === scenario)));
  $('quotes').replaceChildren();
  data.prices.slice(0, cursor + 1).forEach((price, index) => {
    const row = document.createElement('tr');
    for (const value of [times[index], price]) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    }
    $('quotes').append(row);
  });
}

function record(action) {
  const role = $('role').value;
  const price = scenarios[scenario].prices[cursor];
  const result = decide(phase, role, action, price);
  if (result.next) phase = result.next;
  const row = document.createElement('li');
  const heading = document.createElement('strong');
  const detail = document.createElement('p');
  heading.textContent = `${times[cursor]} · ${roles[role]} · ${actions[action]} · ${result.next ? '已執行' : '已攔截'}`;
  detail.textContent = `行情價格 ${price}，名目金額 ${format.format(price * quantity)}。 ${result.reason}`;
  row.className = result.next ? 'record-ok' : 'record-stop';
  row.append(heading, detail);
  $('audit-log').append(row);
  $('empty-log').hidden = true;
  $('feedback').textContent = result.reason;
  render();
}

function reset(message) {
  phase = 'draft';
  cursor = 0;
  $('role').value = 'researcher';
  $('audit-log').replaceChildren();
  $('empty-log').hidden = false;
  $('feedback').textContent = message;
  render();
}

caseButtons.forEach((button) => button.addEventListener('click', () => {
  if (scenario === button.dataset.case) return;
  scenario = button.dataset.case;
  reset('行情情境已切換，操作紀錄已重置。');
}));
document.querySelectorAll('[data-action]').forEach((button) => button.addEventListener('click', () => record(button.dataset.action)));
$('advance').addEventListener('click', () => {
  if (cursor < times.length - 1) cursor += 1;
  render();
});
$('reset').addEventListener('click', () => reset('已重置案例。'));

render();
$('interactive').hidden = false;
