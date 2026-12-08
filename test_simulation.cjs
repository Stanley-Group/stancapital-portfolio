const assert = require('node:assert/strict');
const test = require('node:test');
const sim = require('./simulation.js');

const market = { side: 'buy', quantity: 10, type: 'market' };
const apply = (state, action, role, ticket) => sim.step(state, { action, role, ticket });
const send = (scenario, order = market) => apply(sim.initial(scenario), 'submit', 'researcher', order);
const advance = state => apply(state, 'advance');

test('market buy fills only after separate review and the next quote', () => {
  const submitted = send('steady');
  assert.equal(submitted.phase, 'pending');
  assert.throws(() => apply(submitted, 'approve', 'researcher'), /風控人員/);
  const reviewed = apply(submitted, 'approve', 'reviewer');
  assert.equal(reviewed.phase, 'queued');
  assert.equal(reviewed.order.fill, undefined);
  const filled = advance(reviewed);
  assert.equal(filled.phase, 'filled');
  assert.deepEqual(filled.order.fill, { price: 10160, time: '09:00:05', fee: 102 });
  assert.equal(sim.markToMarket(filled.order, sim.quoteAt('steady', 1)), -202);
  assert.deepEqual(filled.audit.map(event => event.notional), [100100, 100100, 101600]);
  assert.equal(submitted.cursor, 0);
});

test('jump in quote can fail review or a second check just before execution', () => {
  const submitted = send('spike');
  const beforeJump = advance(submitted);
  const afterJump = advance(beforeJump);
  const rejected = apply(afterJump, 'approve', 'reviewer');
  assert.equal(rejected.phase, 'rejected');
  assert.equal(rejected.audit.at(-1).notional, 120100);

  const reviewed = apply(beforeJump, 'approve', 'reviewer');
  const blocked = advance(reviewed);
  assert.equal(blocked.phase, 'rejected');
  assert.match(blocked.audit.at(-1).message, /成交前重檢/);
  assert.equal(blocked.order.fill, undefined);
});

test('buy limit waits until asking price crosses the limit', () => {
  const submitted = send('limit', { ...market, type: 'limit', limit: 9900 });
  let state = apply(submitted, 'approve', 'reviewer');
  for (let i = 1; i <= 4; i++) {
    state = advance(state);
    assert.equal(state.phase, 'queued');
  }
  state = advance(state);
  assert.equal(state.order.fill.price, 9810);
  assert.equal(state.order.fill.time, '09:00:25');
});

test('sell limit uses the bid, and unfilled orders expire at the end', () => {
  const sell = { ...market, side: 'sell', type: 'limit', limit: 10300 };
  let state = apply(send('steady', sell), 'approve', 'reviewer');
  for (let i = 0; i < 3; i++) {
    state = advance(state);
    assert.equal(state.phase, 'queued');
  }
  state = advance(state);
  assert.equal(state.order.fill.price, 10390);
  assert.equal(sim.markToMarket(state.order, sim.quoteAt('steady', 4)), -204);

  state = apply(send('steady', { ...market, type: 'limit', limit: 9000 }), 'approve', 'reviewer');
  for (let i = 0; i < 7; i++) state = advance(state);
  assert.equal(state.phase, 'expired');
  assert.equal(state.order.fill, undefined);
});

test('rejects invalid input, records excess size, and cancellation cannot fill', () => {
  assert.throws(() => send('steady', { ...market, quantity: 1.25 }), /整數/);
  assert.throws(() => send('steady', { ...market, type: 'limit', limit: 10.1 }), /限價/);
  const tooLarge = send('steady', { ...market, quantity: 20 });
  assert.equal(tooLarge.phase, 'draft');
  assert.equal(tooLarge.audit.at(-1).result, 'blocked');
  const queued = apply(send('steady'), 'approve', 'reviewer');
  const cancelled = apply(queued, 'cancel', 'researcher');
  assert.equal(advance(cancelled).phase, 'cancelled');
  assert.throws(() => apply(cancelled, 'approve', 'reviewer'), /待審委託/);
});
