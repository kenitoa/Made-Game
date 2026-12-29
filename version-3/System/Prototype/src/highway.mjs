const laneColors = ['#a99bff', '#66dcfa', '#a99bff', '#a99bff', '#66dcfa', '#a99bff'];

export function createHighway(canvas) {
  const context = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let background;
  let first = 0;
  let firstBeat = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    background = context.createLinearGradient(0, 0, 0, height);
    background.addColorStop(0, '#0b0d20');
    background.addColorStop(0.65, '#100e23');
    background.addColorStop(1, '#21143c');
    return true;
  }

  function draw({ notes, lanes, time, speed, held, judgment, combo, beats }) {
    if (!width || !height) return;
    const target = height * 0.86;
    const travel = 1.72 / speed;
    const pixelsPerSecond = target / travel;
    const boardWidth = width * 0.93;
    const laneWidth = boardWidth / lanes;
    const left = (width - boardWidth) / 2;

    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
    for (let lane = 0; lane < lanes; lane++) {
      const x = left + lane * laneWidth;
      context.fillStyle = held(lane) ? '#55448a' : lane % 2 ? '#1b1632' : '#151327';
      context.fillRect(x + 1, 0, laneWidth - 2, height);
      if (held(lane)) {
        context.fillStyle = laneColors[lane];
        context.fillRect(x + 1, target + 5, laneWidth - 2, 3);
      }
    }

    context.fillStyle = '#ffffff0d';
    while (firstBeat < beats.length && beats[firstBeat] < time) firstBeat++;
    let beatIndex = firstBeat;
    while (beatIndex < beats.length && beats[beatIndex] <= time + travel) {
      const y = target - (beats[beatIndex++] - time) * pixelsPerSecond;
      if (y >= 0 && y <= target) context.fillRect(left, y, boardWidth, 1);
    }

    while (first < notes.length && (notes[first].state === 'hit' || notes[first].state === 'miss')) first++;
    for (let index = first; index < notes.length; index++) {
      const note = notes[index];
      if (note.time > time + travel + 0.06) break;
      if (note.state === 'hit' || note.state === 'miss') continue;
      const inset = Math.max(3, laneWidth * 0.09);
      const x = left + laneWidth * note.lane + inset;
      const w = laneWidth - 2 * inset;
      const headY = note.state === 'holding' ? target : target - (note.time - time) * pixelsPerSecond;
      const color = laneColors[note.lane];
      if (note.endTime !== undefined) {
        const tailY = target - (note.endTime - time) * pixelsPerSecond;
        context.fillStyle = note.state === 'holding' ? color : '#7365ae';
        context.globalAlpha = note.state === 'holding' ? 0.7 : 0.62;
        context.fillRect(x + w * 0.16, tailY, w * 0.68, Math.max(0, headY - tailY));
        context.globalAlpha = 1;
        context.fillStyle = color;
        context.fillRect(x, tailY - 2, w, 4);
      }
      if (headY >= -12 && headY <= height + 12) {
        context.fillStyle = color;
        context.fillRect(x, headY - 4, w, 8);
        context.fillStyle = '#fff';
        context.fillRect(x, headY - 4, w, 1);
      }
    }

    context.fillStyle = '#b591ff33';
    context.fillRect(left, target - 4, boardWidth, 8);
    context.fillStyle = '#e2d2ff';
    context.fillRect(left, target - 1, boardWidth, 2);

    if (judgment && time - judgment.time < 0.52) {
      context.textAlign = 'center';
      context.globalAlpha = Math.min(1, Math.max(0, (0.52 - time + judgment.time) * 5));
      context.fillStyle = judgment.grade === 'miss' ? '#ff829f' : '#f0eaff';
      context.font = '700 19px system-ui, sans-serif';
      context.fillText(judgment.grade.toUpperCase(), width / 2, target - 76);
      if (combo > 1) {
        context.font = '800 32px system-ui, sans-serif';
        context.fillText(combo, width / 2, target - 43);
      }
      context.globalAlpha = 1;
    }
  }

  function reset() {
    first = 0;
    firstBeat = 0;
  }

  return { draw, resize, reset };
}
