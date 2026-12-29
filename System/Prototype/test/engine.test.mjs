import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEngine, HIT_WINDOWS, HOLD_RELEASE_WINDOW } from '../src/engine.mjs';

test('judges both sides of the timing windows and scores out of one million', () => {
  const engine = createEngine([
    { lane: 0, time: 1 },
    { lane: 1, time: 2 },
    { lane: 2, time: 3 },
    { lane: 3, time: 4 },
  ], 4);

  engine.press(0, 1 - HIT_WINDOWS.perfect);
  engine.press(1, 2 + HIT_WINDOWS.great);
  engine.press(2, 3 + HIT_WINDOWS.good);
  assert.equal(engine.press(3, 4 - HIT_WINDOWS.good - 0.001), null);
  engine.advance(4 + HIT_WINDOWS.good + 0.001);

  assert.deepEqual(engine.stats, {
    score: 537_500,
    combo: 0,
    maxCombo: 3,
    accuracy: 53.75,
    total: 4,
    judged: 4,
    perfect: 1,
    great: 1,
    good: 1,
    miss: 1,
  });
});

test('supports chords, ignores repeated keydown, and favors the closest head in a dense lane', () => {
  const engine = createEngine([
    { lane: 0, time: 1 },
    { lane: 5, time: 1 },
    { lane: 0, time: 1.25 },
    { lane: 0, time: 1.35 },
    { lane: 0, time: 1.45 },
  ], 6);

  engine.press(0, 1);
  engine.press(5, 1);
  assert.equal(engine.press(0, 1.25), null);
  engine.release(0, 1.26);
  assert.equal(engine.press(0, 1.35).time, 1.35);
  engine.release(0, 1.36);
  engine.press(0, 1.45);

  assert.deepEqual(engine.notes.map(note => note.state), ['hit', 'hit', 'miss', 'hit', 'hit']);
  assert.equal(engine.stats.maxCombo, 2);
  assert.equal(engine.stats.score, 800_000);
});

test('completes holds once, allowing a near-tail release and penalizing early release', () => {
  const engine = createEngine([
    { lane: 0, time: 1, endTime: 2 },
    { lane: 1, time: 2.5, endTime: 3.5 },
    { lane: 0, time: 4, endTime: 5 },
  ], 4);

  assert.equal(engine.press(0, 1 + HIT_WINDOWS.great).state, 'holding');
  assert.equal(engine.stats.judged, 0);
  engine.release(0, 2 - HOLD_RELEASE_WINDOW);
  engine.press(1, 2.5);
  engine.release(1, 3.5 - HOLD_RELEASE_WINDOW - 0.001);
  engine.press(0, 4);
  engine.advance(5);
  engine.release(0, 5.1);

  assert.equal(engine.stats.great, 1);
  assert.equal(engine.stats.perfect, 1);
  assert.equal(engine.stats.miss, 1);
  assert.equal(engine.stats.judged, 3);
});

test('a skipped frame resolves expired heads and completed hold tails chronologically', () => {
  const events = [];
  const engine = createEngine([
    { lane: 4, time: 1, endTime: 3 },
    { lane: 0, time: 2 },
    { lane: 3, time: 3.3 },
  ], 6, event => events.push(event));

  engine.press(4, 1);
  engine.advance(4);

  assert.deepEqual(events.map(({ grade, lane }) => [grade, lane]), [
    ['miss', 0],
    ['perfect', 4],
    ['miss', 3],
  ]);
  assert.equal(engine.stats.combo, 0);
  assert.equal(engine.stats.maxCombo, 1);
});

test('finishes outstanding notes once and leaves the input chart available for replay', () => {
  const chart = [{ lane: 0, time: 1, endTime: 3 }, { lane: 1, time: 4 }];
  const engine = createEngine(chart, 4);
  engine.press(0, 1);
  const stats = engine.finish(2);
  engine.finish(5);

  assert.equal(stats.miss, 2);
  assert.equal(stats.score, 0);
  assert.equal(stats.accuracy, 0);
  assert.ok(chart.every(note => note.state === undefined));
  assert.ok(createEngine(chart, 4).notes.every(note => note.state === 'pending'));
  assert.equal(createEngine([], 4).finish().accuracy, 100);
});
