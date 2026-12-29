import { makeBeatGrid } from './chart.mjs';

const duration = 66;
const bpm = 144;
// The quarter-note pulse starts at 0.300 s in the source recording.
const beats = makeBeatGrid({ bpm, offset: 0.3, duration });

export const track = { url: '/assets/prism-break.mp3', duration, bpm, beats };
