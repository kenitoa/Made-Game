const BEATS_PER_MEASURE = 4;
const STEPS_PER_BEAT = 4;
const END_BUFFER = 0.35;

// Each row gives the starting sixteenth note, the lane or chord, and an optional hold end.
const fourKey = {
  intro: [
    [[8, 0], [12, 2]],
    [[0, 1], [4, 2], [8, 3], [12, 2]],
  ],
  build: [
    [[0, 0], [4, 1], [8, 2], [12, 3], [14, 1]],
    [[0, 2, 8], [4, 0], [8, 1], [12, 3], [14, 2]],
    [[0, 3], [4, 1], [6, 2], [8, 0], [12, 1], [14, 3]],
    [[0, [0, 3]], [6, 2], [8, 1], [10, 2], [12, 3], [14, 0]],
  ],
  refrain: [
    [[0, [0, 2]], [4, 1], [6, 3], [8, 2], [10, 1], [12, 0], [14, 3]],
    [[0, 3, 8], [2, 0], [4, 1], [6, 2], [8, 0], [12, [1, 3]]],
    [[0, 1], [2, 2], [4, 3], [6, 0], [8, [1, 3]], [10, 2], [12, 0], [14, 1]],
    [[0, 2], [4, 0], [8, 1, 14], [10, 3], [12, 2], [14, 0]],
    [[0, [0, 3]], [4, 1], [6, 3], [8, 0], [10, 2], [12, 1], [14, 2]],
    [[0, 2], [2, 0], [4, 3], [6, 1], [8, 2], [12, [0, 3]]],
  ],
  outro: [
    [[0, 0, 8], [4, 2], [8, 1], [12, 3]],
    [[0, [0, 3]], [4, 2], [8, 1]],
  ],
};

const sixKey = {
  intro: [
    [[8, 1], [12, 4], [14, 2]],
    [[0, 3], [4, 0], [6, 2], [8, 5], [12, 1], [14, 4]],
  ],
  build: [
    [[0, [0, 4]], [4, 1], [6, 5], [8, 2], [10, 3], [12, 1], [14, 4]],
    [[0, 4, 8], [2, 0], [4, 2], [6, 3], [8, [1, 5]], [10, 4], [12, 0], [14, 2]],
    [[0, 5], [2, 3], [4, [0, 2]], [6, 4], [8, 1], [10, 5], [12, 2], [14, 3]],
    [[0, 1, 6], [2, 5], [4, 3], [6, 0], [8, [2, 4]], [10, 0], [12, 5], [14, 1]],
  ],
  refrain: [
    [[0, [0, 5]], [2, 1], [4, 3], [6, 2], [7, 4], [8, [1, 5]], [10, 0], [12, 3], [14, 2]],
    [[0, 4, 8], [1, 2], [2, 1], [4, 0], [6, 5], [8, [2, 3]], [10, 4], [12, 1], [14, 5]],
    [[0, 0], [2, 3], [4, [1, 4]], [6, 2], [7, 3], [8, 5], [10, 1], [12, [0, 4]], [14, 2]],
    [[0, 5, 10], [2, 3], [4, 1], [6, 4], [8, 2], [10, 0], [12, 3], [13, 4], [14, 5], [15, 1]],
    [[0, [0, 3]], [2, 2], [4, 4], [6, 1], [8, [2, 5]], [10, 0], [12, 4], [13, 3], [14, 1]],
    [[0, [0, 5]], [2, 1], [4, 4], [6, 2], [8, [1, 3]], [10, 0], [12, 4], [13, 2], [14, 5]],
  ],
  outro: [
    [[0, 0, 8], [2, 4], [4, 1], [6, 5], [8, [2, 3]], [12, 1]],
    [[0, [0, 5]], [4, 2], [8, [1, 4]]],
  ],
};

function measurePattern(patterns, measure, measureCount) {
  const introEnd = Math.min(patterns.intro.length, Math.ceil(measureCount / 3));
  const outroStart = Math.max(introEnd, measureCount - patterns.outro.length);
  const refrainStart = Math.min(outroStart, Math.max(introEnd + 1, Math.round(measureCount * 0.38)));
  if (measure < introEnd) return [patterns.intro, measure];
  if (measure < refrainStart) return [patterns.build, measure - introEnd];
  if (measure < outroStart) return [patterns.refrain, measure - refrainStart];
  return [patterns.outro, measure - outroStart];
}

function timeAtStep(beats, measure, step) {
  const beat = measure * BEATS_PER_MEASURE + step / STEPS_PER_BEAT;
  const wholeBeat = Math.floor(beat);
  const start = beats[wholeBeat];
  const fraction = beat - wholeBeat;
  return fraction ? start + (beats[wholeBeat + 1] - start) * fraction : start;
}

export function makeBeatGrid({ bpm, offset = 0, duration }) {
  if (!Number.isFinite(bpm) || bpm <= 0 || !Number.isFinite(offset)
    || !Number.isFinite(duration) || duration <= 0) {
    throw new RangeError('Beat grid requires a positive BPM and duration, and a finite offset.');
  }
  const secondsPerBeat = 60 / bpm;
  const count = Math.max(0, Math.floor((duration - offset) / secondsPerBeat) + 1);
  return Array.from({ length: count }, (_, index) => offset + index * secondsPerBeat);
}

export function createChart({ lanes, beats, duration }) {
  if (lanes !== 4 && lanes !== 6) throw new RangeError('Charts support 4 or 6 lanes.');
  if (!Number.isFinite(duration) || duration <= 0) throw new RangeError('Chart requires a positive duration.');
  const latestNote = duration - END_BUFFER;
  let usableBeats = 0;
  for (let beat = 0; beat < beats.length; beat += 1) {
    if (!Number.isFinite(beats[beat]) || (beat > 0 && beats[beat] <= beats[beat - 1])) {
      throw new RangeError('Beat times must be finite and strictly increasing.');
    }
    if (beats[beat] <= latestNote) usableBeats = beat + 1;
  }

  const patterns = lanes === 4 ? fourKey : sixKey;
  const measureCount = Math.ceil(usableBeats / BEATS_PER_MEASURE);
  const notes = [];

  for (let measure = 0; measure < measureCount; measure += 1) {
    const [section, sectionMeasure] = measurePattern(patterns, measure, measureCount);
    const rows = section[sectionMeasure % section.length];
    const mirror = Math.floor(sectionMeasure / section.length) % 2 === 1;

    for (const [step, rowLanes, holdEnd] of rows) {
      const time = timeAtStep(beats, measure, step);
      const endTime = holdEnd === undefined ? time : timeAtStep(beats, measure, holdEnd);
      if (!(time >= 0 && endTime <= latestNote)) continue;

      if (typeof rowLanes === 'number') {
        const lane = mirror ? lanes - 1 - rowLanes : rowLanes;
        notes.push(holdEnd === undefined ? { time, lane } : { time, lane, endTime });
      } else {
        for (const lane of rowLanes) notes.push({ time, lane: mirror ? lanes - 1 - lane : lane });
      }
    }
  }

  return notes;
}
