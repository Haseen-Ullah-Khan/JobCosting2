import test from 'node:test';
import assert from 'node:assert/strict';
import JobMath from './calculations.js';

test('totals only costs assigned to the selected job', () => {
  const costs = [
    { jobId: 'a', amount: 125.5 },
    { jobId: 'a', amount: 74.5 },
    { jobId: 'b', amount: 300 },
  ];
  assert.equal(JobMath.totalCosts(costs, 'a'), 200);
});

test('remaining budget can show an overrun as a negative amount', () => {
  assert.equal(JobMath.remainingBudget({ budget: 400 }, 450), -50);
});

test('estimated profit is price minus job costs', () => {
  assert.equal(JobMath.estimatedProfit({ price: 1000 }, 300), 700);
});

test('profit percentage is omitted when job price is zero', () => {
  assert.equal(JobMath.profitPercent({ price: 0 }, 25), null);
});

test('profit percentage includes a loss when costs exceed job price', () => {
  assert.equal(JobMath.profitPercent({ price: 100 }, 125), -25);
});
