import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createChart, makeBeatGrid } from '../src/chart.mjs';

test('each chart offers taps, chords and holds without overlapping notes in one lane', () => {
  const duration = 49;
  const beats = makeBeatGrid({ bpm: 136, offset: 0.11, duration });
  const charts = [4, 6].map((lanes) => createChart({ lanes, beats, duration }));

  for (const [chartIndex, notes] of charts.entries()) {
    const lanes = chartIndex === 0 ? 4 : 6;
    const busyUntil = [];
    let previousTime = -1;

    assert.ok(notes.length > 100);
    assert.ok(notes.some((note) => note.endTime !== undefined));
    assert.ok(notes.some((note, index) => note.time === notes[index + 1]?.time));
    for (const note of notes) {
      const endTime = note.endTime ?? note.time;
      assert.ok(Number.isFinite(note.time) && note.time >= 0 && note.time >= previousTime);
      assert.ok(note.lane >= 0 && note.lane < lanes);
      assert.ok(endTime >= note.time);
      assert.ok(endTime <= duration - 0.35);
      assert.ok(note.time > (busyUntil[note.lane] ?? -1));
      busyUntil[note.lane] = endTime;
      previousTime = note.time;
    }
  }

  assert.ok(charts[1].length > charts[0].length);
});

test('offbeat notes follow the spacing of a measured beat grid', () => {
  const beats = [0.1, 0.6, 1.05, 1.63, 2.17];
  const notes = createChart({ lanes: 6, beats, duration: 2.2 });
  assert.deepEqual(notes.slice(0, 2), [{ lane: 1, time: 1.05 }, { lane: 4, time: 1.63 }]);
  assert.ok(notes.every(({ time }) => time <= 1.85));

  const longerNotes = createChart({ lanes: 6, beats, duration: 2.5 });
  assert.ok(Math.abs(longerNotes[2].time - 1.9) < Number.EPSILON * 2);
});

test('the chart skips incomplete measures beyond the audio and validates its beat grid', () => {
  const beats = makeBeatGrid({ bpm: 120, offset: 0, duration: 15 });
  assert.deepEqual(createChart({ lanes: 4, beats, duration: 1.48 }), [{ lane: 0, time: 1 }]);
  assert.deepEqual(createChart({ lanes: 4, beats: [], duration: 1 }), []);
  assert.throws(() => createChart({ lanes: 4, beats: [0, 0], duration: 2 }), RangeError);
  assert.throws(() => createChart({ lanes: 5, beats, duration: 2 }), RangeError);
});
