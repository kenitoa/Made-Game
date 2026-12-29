export const HIT_WINDOWS = Object.freeze({ perfect: 0.045, great: 0.090, good: 0.145 });
export const HOLD_RELEASE_WINDOW = 0.110;

const GRADE_VALUE = { perfect: 100, great: 75, good: 40, miss: 0 };
const MAX_SCORE = 1_000_000;
const TIME_EPSILON = 1e-7;

export function createEngine(chart, laneCount, onJudgment) {
  const notes = chart.map(note => ({ ...note, state: 'pending' }));
  notes.sort((first, second) => first.time - second.time);

  const lanes = Array.from({ length: laneCount }, () => ({
    notes: [],
    cursor: 0,
    down: false,
    hold: null,
    holdDelta: 0,
  }));
  for (const note of notes) lanes[note.lane].notes.push(note);

  const stats = {
    score: 0,
    combo: 0,
    maxCombo: 0,
    accuracy: 100,
    judged: 0,
    total: notes.length,
    perfect: 0,
    great: 0,
    good: 0,
    miss: 0,
  };
  let headCursor = 0;
  let latestTime = -Infinity;
  let earnedValue = 0;

  function judge(note, grade, time, delta) {
    const hit = grade !== 'miss';
    note.state = hit ? 'hit' : 'miss';
    stats[grade] += 1;
    stats.judged += 1;
    stats.combo = hit ? stats.combo + 1 : 0;
    stats.maxCombo = Math.max(stats.maxCombo, stats.combo);
    earnedValue += GRADE_VALUE[grade];
    stats.score = Math.round(earnedValue * MAX_SCORE / (notes.length * 100));
    stats.accuracy = earnedValue / stats.judged;
    onJudgment?.({ grade, lane: note.lane, time, delta });
  }

  function gradeFor(delta) {
    const distance = Math.abs(delta) - TIME_EPSILON;
    if (distance <= HIT_WINDOWS.perfect) return 'perfect';
    if (distance <= HIT_WINDOWS.great) return 'great';
    return 'good';
  }

  function completeHold(lane, time) {
    const note = lane.hold;
    lane.hold = null;
    judge(note, gradeFor(lane.holdDelta), time, lane.holdDelta);
  }

  function advance(time) {
    if (!Number.isFinite(time) || time < latestTime) return;
    latestTime = time;

    // Resolve chart events in song order, including after a dropped frame.
    while (stats.judged < stats.total) {
      while (notes[headCursor] && notes[headCursor].state !== 'pending') headCursor += 1;
      const pending = notes[headCursor];
      const expiry = pending ? pending.time + HIT_WINDOWS.good : Infinity;
      let completedLane = null;
      let completedAt = Infinity;

      for (const lane of lanes) {
        const tail = lane.hold?.endTime;
        if (tail <= time && tail < completedAt) {
          completedLane = lane;
          completedAt = tail;
        }
      }

      if (completedLane && (completedAt <= expiry || time <= expiry + TIME_EPSILON)) {
        completeHold(completedLane, completedAt);
      } else if (time > expiry + TIME_EPSILON) {
        judge(pending, 'miss', expiry, HIT_WINDOWS.good);
      } else {
        return;
      }
    }
  }

  function press(laneIndex, time) {
    const lane = lanes[laneIndex];
    if (!lane || !Number.isFinite(time)) return null;
    advance(time);
    if (lane.down) return null;
    lane.down = true;

    while (lane.notes[lane.cursor] && lane.notes[lane.cursor].state !== 'pending') {
      lane.cursor += 1;
    }
    let chosenIndex = lane.cursor;
    let note = lane.notes[chosenIndex];
    if (!note || Math.abs(time - note.time) > HIT_WINDOWS.good + TIME_EPSILON) return null;

    for (let index = chosenIndex + 1; index < lane.notes.length; index += 1) {
      const candidate = lane.notes[index];
      if (Math.abs(time - candidate.time) + TIME_EPSILON >= Math.abs(time - note.time)) break;
      if (candidate.state !== 'pending') continue;
      note = candidate;
      chosenIndex = index;
    }

    // A dense pattern can put several heads in range. Favor the closest one.
    for (let index = lane.cursor; index < chosenIndex; index += 1) {
      const skipped = lane.notes[index];
      if (skipped.state === 'pending') judge(skipped, 'miss', time, time - skipped.time);
    }
    lane.cursor = chosenIndex + 1;

    const delta = time - note.time;
    if (note.endTime !== undefined) {
      lane.hold = note;
      lane.holdDelta = delta;
      note.state = 'holding';
    } else {
      judge(note, gradeFor(delta), time, delta);
    }
    return note;
  }

  function release(laneIndex, time) {
    const lane = lanes[laneIndex];
    if (!lane || !Number.isFinite(time)) return;
    advance(time);
    lane.down = false;
    if (!lane.hold) return;

    const delta = time - lane.hold.endTime;
    if (delta >= -HOLD_RELEASE_WINDOW - TIME_EPSILON) {
      completeHold(lane, time);
    } else {
      const note = lane.hold;
      lane.hold = null;
      judge(note, 'miss', time, delta);
    }
  }

  function finish(time = Number.isFinite(latestTime) ? latestTime : 0) {
    advance(time);
    for (const note of notes) {
      if (note.state === 'pending' || note.state === 'holding') {
        judge(note, 'miss', time, time - (note.endTime ?? note.time));
      }
    }
    for (const lane of lanes) {
      lane.down = false;
      lane.hold = null;
    }
    return stats;
  }

  return { notes, stats, press, release, advance, finish };
}
