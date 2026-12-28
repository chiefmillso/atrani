/** Which street lamps are kept. Mapped lanes give one every 15 m or so, which lights everything alike; real dusk is a few warm pools with dark between them. */
const MARKS = [[3.4, -10.7, 1.5], [16, -7.9, 1.5], [29.4, -4.8, 1.5], [58.3, -.85, 1.5], [24, -25, 1.5], ...[3, 14, 26, 39].map((t) => [-29.8 + .92 * t, -62.26 + .392 * t, 1.2]), [106.1, 23, 9], [84, -31, 13], [-14, -30, 4], [20, 6, 6], [5, 14, 4]]; // the church steps, the quay, the car park, the square, the four along the belvedere: always lit
const gap = ([x, y, z, , , k]) => (Math.hypot(x, y - 20) > 215 || z > 75 ? 95 : k === 0 ? 20 : x < -60 || x > 128 ? 46 : 27);
export function thinLamps(W) {
  const rank = (l) => (MARKS.some(([x, y, r]) => Math.hypot(l[0] - x, l[1] - y) < r) ? 0 : l[5] === 1 ? 1 : 2), kept = []; let arch = 0; const loose = W.lamps.filter((l) => [0, 1, 3].includes(l[5])), fixed = W.lamps.filter((l) => ![0, 1, 3].includes(l[5]) && !(l[5] === 4 && arch++ % 2)); // every other arch is lit
  for (const l of loose.sort((a, b) => rank(a) - rank(b))) { const g = rank(l) ? gap(l) : 7; if (kept.every((o) => Math.hypot(l[0] - o[0], l[1] - o[1], (l[2] - o[2]) * 1.6) > g)) kept.push(l); }
  W.lamps = [...kept, ...fixed];
}
