'use strict';

const StanCapitalSimulation = (() => {
  const MONEY_LIMIT = 110000;
  const FEE_BPS = 10;
  const scenarios = {
    steady: { label: '平穩行情', mids: [100, 101.5, 103, 102.5, 104, 104.6, 103.8, 104.2] },
    spike: { label: '價格跳升', mids: [100, 104, 120, 123, 120, 118, 119, 117] },
    limit: { label: '回落觸價', mids: [102, 103, 104, 101, 100, 98, 97.8, 99] },
  };

  function quoteAt(scenario, index) {
    const midpoint = Math.round(scenarios[scenario].mids[index] * 100);
    const seconds = String(index * 5).padStart(2, '0');
    return { time: `09:00:${seconds}`, midpoint, bid: midpoint - 10, ask: midpoint + 10 };
  }

  function initial(scenario = 'steady') {
    if (!Object.hasOwn(scenarios, scenario)) throw Error('無法辨識行情案例。');
    return { scenario, cursor: 0, phase: 'draft', order: null, audit: [] };
  }

  function validateOrder({ side, quantity, type, limit }) {
    if (!['buy', 'sell'].includes(side)) throw Error('請選擇買入或賣出。');
    if (!['market', 'limit'].includes(type)) throw Error('請選擇市價或限價。');
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
      throw Error('委託數量須為 1 至 100 的整數。');
    }
    if (type === 'limit' && (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000000)) {
      throw Error('限價須為 0.01 至 10,000.00，最多兩位小數。');
    }
    return { side, quantity, type, limit: type === 'limit' ? limit : null };
  }

  function executable(quote, side) {
    return side === 'buy' ? quote.ask : quote.bid;
  }

  function exceedsLimit(order, price) {
    return order.quantity * price > MONEY_LIMIT;
  }

  function crossesLimit(order, price) {
    return order.type === 'market' || (order.side === 'buy' ? price <= order.limit : price >= order.limit);
  }

  function appendAudit(state, quote, actor, action, result, order, message) {
    const price = executable(quote, order.side);
    const event = { time: quote.time, actor, action, result, price,
      notional: price * order.quantity, message };
    return { ...state, audit: [...state.audit, event] };
  }

  function send(state, quote, role, ticket) {
    if (state.phase !== 'draft' || role !== 'researcher') throw Error('只有交易員能提交草稿。');
    const order = validateOrder(ticket);
    if (exceedsLimit(order, executable(quote, order.side))) {
      return appendAudit(state, quote, role, 'submit', 'blocked', order, '送審金額已超過名目上限。');
    }
    return appendAudit({ ...state, phase: 'pending', order }, quote, role, 'submit', 'accepted', order,
      '委託條件已鎖定，等待風控審核。');
  }

  function review(state, quote, role, action) {
    if (state.phase !== 'pending' || role !== 'reviewer') throw Error('只有風控人員能處理待審委託。');
    const { order } = state;
    if (action === 'return') {
      return appendAudit({ ...state, phase: 'rejected' }, quote, role, action, 'blocked', order,
        '風控退回委託。');
    }
    if (exceedsLimit(order, executable(quote, order.side))) {
      return appendAudit({ ...state, phase: 'rejected' }, quote, role, 'approve', 'blocked', order,
        '審核時的最新行情使名目金額超過上限。');
    }
    return appendAudit({ ...state, phase: 'queued' }, quote, role, 'approve', 'accepted', order,
      '審核通過，從下一筆行情開始檢查能否模擬成交。');
  }

  function advance(state) {
    const last = scenarios[state.scenario].mids.length - 1;
    if (state.cursor >= last) throw Error('行情重播已結束。');
    const next = { ...state, cursor: state.cursor + 1 };
    const quote = quoteAt(next.scenario, next.cursor);
    const { order } = next;
    if (next.phase === 'queued') {
      const price = executable(quote, order.side);
      if (crossesLimit(order, price)) {
        if (exceedsLimit(order, price)) {
          return appendAudit({ ...next, phase: 'rejected' }, quote, 'system', 'fill', 'blocked', order,
            '成交前重檢超過名目上限，委託停止。');
        }
        const fee = Math.round(price * order.quantity * FEE_BPS / 10000);
        const filled = { ...order, fill: { price, fee, time: quote.time } };
        return appendAudit({ ...next, phase: 'filled', order: filled }, quote, 'system', 'fill', 'filled', filled,
          '依該筆接續行情的買一或賣一模擬成交。');
      }
    }
    if (next.cursor === last && ['queued', 'pending'].includes(next.phase)) {
      return appendAudit({ ...next, phase: 'expired' }, quote, 'system', 'expire', 'blocked', order,
        '本段行情結束，委託未成交。');
    }
    return next;
  }

  function step(state, event) {
    if (event.action === 'advance') return advance(state);
    const quote = quoteAt(state.scenario, state.cursor);
    if (state.cursor >= scenarios[state.scenario].mids.length - 1) throw Error('本段行情已結束，請重置情境。');
    if (event.action === 'submit') return send(state, quote, event.role, event.ticket);
    if (['approve', 'return'].includes(event.action)) return review(state, quote, event.role, event.action);
    if (event.action === 'cancel' && event.role === 'researcher' && ['pending', 'queued'].includes(state.phase)) {
      return appendAudit({ ...state, phase: 'cancelled' }, quote, event.role, 'cancel', 'blocked', state.order,
        '交易員取消未成交委託。');
    }
    throw Error('目前狀態無法執行這項操作。');
  }

  function markToMarket(order, quote) {
    const direction = order.side === 'buy' ? 1 : -1;
    return (quote.midpoint - order.fill.price) * order.quantity * direction - order.fill.fee;
  }

  return { MONEY_LIMIT, FEE_BPS, scenarios, quoteAt, initial, executable, validateOrder, step, markToMarket };
})();

if (typeof module === 'object') module.exports = StanCapitalSimulation;
