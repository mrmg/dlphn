import test from 'node:test';
import assert from 'node:assert/strict';
import { multiplier, addScore, accuracy, rank, readBest, writeBest } from '../../paintball/src/scoring.js';

test('multiplier: every 3rd chained hit raises it, capped at x5', () => {
  assert.equal(multiplier(0), 1);
  assert.equal(multiplier(2), 1);
  assert.equal(multiplier(3), 2);
  assert.equal(multiplier(5), 2);
  assert.equal(multiplier(6), 3);
  assert.equal(multiplier(14), 5);
  assert.equal(multiplier(1000), 5);
  assert.equal(multiplier(-3), 1); // defensive: never below 1
});

test('addScore: 10 points per hit at the current multiplier', () => {
  assert.equal(addScore(0, 0), 10);
  assert.equal(addScore(10, 2), 20);
  // A 6-hit chain scores 10+10+10+20+20+20
  let score = 0;
  for (let combo = 0; combo < 6; combo++) score = addScore(score, combo);
  assert.equal(score, 90);
});

test('accuracy: rounded percentage, safe on zero shots', () => {
  assert.equal(accuracy(0, 0), 0);
  assert.equal(accuracy(1, 3), 33);
  assert.equal(accuracy(2, 2), 100);
  assert.equal(accuracy(5, 6), 83);
});

test('rank: tiers on score and accuracy', () => {
  assert.equal(rank(400, 85), 'SPLAT MASTER');
  assert.equal(rank(399, 99), 'PAINT STORM');
  assert.equal(rank(250, 10), 'PAINT STORM');
  assert.equal(rank(120, 100), 'SPLAT ARTIST');
  assert.equal(rank(119, 100), 'ROOKIE');
  assert.equal(rank(0, 0), 'ROOKIE');
});

test('best score: persists the max and tolerates broken storage', () => {
  const fake = new Map();
  const storage = {
    getItem: k => (fake.has(k) ? fake.get(k) : null),
    setItem: (k, v) => fake.set(k, v)
  };
  assert.equal(readBest(storage), 0);
  assert.equal(writeBest(storage, 150), 150);
  assert.equal(writeBest(storage, 90), 150); // a worse round never lowers the best
  assert.equal(writeBest(storage, 300), 300);
  assert.equal(readBest(storage), 300);

  const broken = {
    getItem() { throw new Error('nope'); },
    setItem() { throw new Error('nope'); }
  };
  assert.equal(readBest(broken), 0);
  assert.equal(writeBest(broken, 120), 120); // returns max even when persisting fails
});
