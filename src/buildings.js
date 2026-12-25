import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Soup, hex, rng, inRing } from './util.js';
import { K } from './materials.js';

const WALLS = ['#f0ebe0', '#ede6d8', '#f3efe6', '#e9e2d2', '#efe9dc', '#e6dcc4', '#ecdcae', '#e6c98d', '#e3b98a', '#dfa98c', '#e8c3ae', '#d99f73', '#f1ead2', '#dfd7c9'].map(hex);
const SHUT = ['#3e5a45', '#4a3626', '#5d4630', '#2f4a3b', '#6f7f78', '#7a5a3a', '#38505a'].map((h) => new THREE.Color(h));
const OLD = ['#e6d6b6', '#e9dcc2', '#eadfca', '#dfcba6', '#e3b3a0', '#ece5d6'].map(hex), GREENS = new THREE.Color('#1c5a47');
const ROOFC = hex('#b9b2a4'), VAULT = hex('#cfc9bc'), TILE = hex('#a8623f'), TERR = hex('#a77a5e');

const part = (g, col, x = 0, y = 0, z = 0, lit = 0) => { g = g.toNonIndexed(); g.translate(x, y, z); const n = g.attributes.position.count, c = new THREE.Color(col); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3)); g.setAttribute('aLit', new THREE.Float32BufferAttribute(new Float32Array(n).fill(lit), 1)); g.deleteAttribute('uv'); return g; };
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const merge = (a) => mergeGeometries(a);
// Units face +z, origin at the sill centre on the wall plane.
export const UNITS = {
  window: merge([part(B(1.3, .12, .14), '#ddd6c8', 0, 1.56, .02), part(B(1.36, .09, .2), '#d5cdbd', 0, -.05, .05), part(B(.13, 1.5, .12), '#ddd6c8', -.58, .75, .01), part(B(.13, 1.5, .12), '#ddd6c8', .58, .75, .01), part(B(1.04, 1.5, .02), '#39424a', 0, .75, .02, 1), part(B(.06, 1.5, .05), '#efeae0', 0, .75, .035), part(B(1.04, .05, .05), '#efeae0', 0, 1.02, .035)]),
  small: merge([part(B(.72, .07, .12), '#d5cdbd', 0, -.03, .03), part(B(.6, .8, .02), '#39424a', 0, .4, .015, 1), part(B(.05, .8, .05), '#e9e2d4', 0, .4, .02), part(B(.72, .06, .08), '#ddd6c8', 0, .83, .02)]),
  balcony: merge([part(B(1.9, .14, .95), '#cfc7b8', 0, -.1, .47), part(B(1.04, 2.25, .02), '#39424a', 0, 1.12, .02, 1), part(B(.07, 2.25, .05), '#efeae0', 0, 1.12, .035), part(B(.12, 2.3, .1), '#ddd6c8', -.58, 1.15, .01), part(B(.12, 2.3, .1), '#ddd6c8', .58, 1.15, .01), part(B(1.28, .12, .12), '#ddd6c8', 0, 2.33, .02),
    part(B(1.86, .04, .04), '#1d2223', 0, .98, .92), part(B(.04, .04, .9), '#1d2223', -.92, .98, .47), part(B(.04, .04, .9), '#1d2223', .92, .98, .47), ...Array.from({ length: 11 }, (_, i) => part(new THREE.PlaneGeometry(.03, 1), '#1d2223', -.92 + i * .184, .48, .92)), ...[-1, 1].flatMap((s) => [.2, .45, .7].map((z) => part(new THREE.PlaneGeometry(.03, 1).rotateY(1.57), '#1d2223', s * .92, .48, z)))]),
  shutters: merge([-1, 1].flatMap((s) => [part(B(.52, 1.5, .05), '#ffffff', s * .86, .75, .06), ...[.4, 1.1].map((y) => part(B(.4, .56, .03), '#bdbdbd', s * .86, y, .08))])),
  door: merge([part(B(1.3, 2.4, .05), '#ffffff', 0, 1.2, .01), part(B(.03, 2.3, .07), '#777777', 0, 1.18, .015), part(B(.45, .85, .07), '#d4d4d4', -.3, .6, .01), part(B(.45, .85, .07), '#d4d4d4', .3, .6, .01), part(B(.45, .85, .07), '#d4d4d4', -.3, 1.7, .01), part(B(.45, .85, .07), '#d4d4d4', .3, 1.7, .01)]),
  surround: merge([part(B(.2, 2.6, .12), '#b3aa9b', -.75, 1.3, .02), part(B(.2, 2.6, .12), '#b3aa9b', .75, 1.3, .02), part(B(1.75, .24, .16), '#b3aa9b', 0, 2.55, .03)]),
  shop: merge([part(B(2.2, 2.5, .02), '#3c4038', 0, 1.25, .015, 1.6), part(B(.09, 2.5, .08), '#5b4632', -1.08, 1.25, .02), part(B(.09, 2.5, .08), '#5b4632', 1.08, 1.25, .02), part(B(.09, 2.5, .08), '#5b4632', 0, 1.25, .02), part(B(2.3, .35, .1), '#5b4632', 0, 2.6, .03)]),
  chimney: merge([part(B(.55, 1.3, .55), '#e4ddcf', 0, .5, 0), part(B(.75, .1, .75), '#a8623f', 0, 1.3, 0)]),
};

export const newUnits = () => Object.fromEntries(Object.keys(UNITS).map((k) => [k, []]));
export function buildBuildings(W, T, vis, col, inst) {
    const grid = new Map(), cell = 12, key = (x, y) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
  for (const b of W.buildings) { const xs = b.r[0].map((p) => p[0]), ys = b.r[0].map((p) => p[1]); for (let x = Math.floor((Math.min(...xs) - 1) / cell); x <= (Math.max(...xs) + 1) / cell; x++) for (let y = Math.floor((Math.min(...ys) - 1) / cell); y <= (Math.max(...ys) + 1) / cell; y++) { const k = `${x},${y}`; grid.has(k) ? grid.get(k).push(b) : grid.set(k, [b]); } }
  const topAt = (x, y, self) => { let t = -1e9; for (const b of grid.get(key(x, y)) || []) if (b !== self && b.top > t && inRing(x, y, b.r[0])) t = b.top; return t; };
  const B = W.special.birecto, buried = (x, y, z) => { const ex = x - B.o[0], ey = y - B.o[1], c = Math.cos(B.a), s = Math.sin(B.a), u = ex * c + ey * s, d = ex * s - ey * c; return u > 5 && u < 11.8 && d > -3 && d < 12.2 && z < 5.7 + Math.min(1, (11.7 - d) / 10.8) * 4.8; }; // openings hidden by the church stairs
  const inPiazza = (x, y) => inRing(x, y, W.piazza);
  for (const b of W.buildings) {
    const r = rng(b.s + 3), c = b.pal ? hex(['#dfa08e', '#e2c078', '#eee8da'][b.r[0][0][0] > 74 ? 2 : b.r[0][0][0] < 50 ? 1 : 0]) : (b.old === 2 ? hex('#dcc9a4') : b.old ? OLD[Math.floor(r() * OLD.length)] : WALLS[Math.floor(Math.pow(r(), b.t ? 1.75 : 1.3) * WALLS.length)]), ring = b.r[0], holes = b.r.slice(1), area = Math.abs(ring.reduce((s, p, i) => { const q = ring[(i + 1) % ring.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
    const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length, cy = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    const hull = THREE.ShapeUtils ? ring.every((p, i) => { const q = ring[(i + 1) % ring.length]; return (q[0] - p[0]) * (cy - p[1]) - (q[1] - p[1]) * (cx - p[0]) > .4; }) : false; // star-shaped about its centre
    let style = r() < .55 ? 'flat' : r() < .72 ? 'vault' : 'tile'; if (!hull || holes.length || area > 170) style = area > 260 && hull && !b.pal ? 'tile' : 'flat';
    const base = b.zc ?? b.z0, wallTop = style === 'flat' ? b.top : b.top - .2;
    const draw = (rs, z0, z1) => rs.forEach((q, qi) => q.forEach((a, i) => { const e = q[(i + 1) % q.length]; for (const g of [vis, col]) g.wall(a, e, z0, z1, c, K.PLASTER); }));
    const band = b.old && b.top > 13 && Math.max(9.2, base); // whitewashed ground floor with a string course, as round the piazza
    if (band) { const c0 = hex('#eeeae0'), D = (rs, z0, z1) => { if (z1 > z0) rs.forEach((q) => q.forEach((a, i) => { for (const g of [vis, col]) g.wall(a, q[(i + 1) % q.length], z0, z1, c0, K.PLASTER); })); }; D(b.r, base, band); if (b.low) for (const lr of b.low) D(lr, b.z0, b.zc); draw(b.r, band, wallTop); ring.forEach((a, i) => { const e = ring[(i + 1) % ring.length], l = Math.hypot(e[0] - a[0], e[1] - a[1]); if (l > 1) vis.box((a[0] + e[0]) / 2, (a[1] + e[1]) / 2, band - .12, band + .1, l, .22, Math.atan2(e[1] - a[1], e[0] - a[0]), c0, K.PLASTER); }); } else draw(b.r, base, wallTop);
    if (b.low) { if (!band) for (const lr of b.low) draw(lr, b.z0, b.zc); for (const g of [vis, col]) g.poly(ring, holes, b.zc, c, K.PLASTER, false); }
    const col1 = style === 'tile' ? TILE : style === 'vault' ? VAULT : r() < .45 ? TERR : ROOFC;
    if (style === 'flat') { const z = b.top - .55; for (const g of [vis, col]) g.poly(ring, holes, z, col1, r() < .5 ? K.ROOF : K.ROOF); ring.forEach((a, i) => { const e = ring[(i + 1) % ring.length], dx = e[0] - a[0], dy = e[1] - a[1], l = Math.hypot(dx, dy); if (l < .4) return; const nx = -dy / l * .22, ny = dx / l * .22; vis.wall([e[0] + nx, e[1] + ny], [a[0] + nx, a[1] + ny], z, b.top, c, K.PLASTER); vis.quad([...a, b.top], [...e, b.top], [e[0] + nx, e[1] + ny, b.top], [a[0] + nx, a[1] + ny, b.top], c, K.PLASTER); });
      if (r() < .5) inst.chimney.push([cx, cy, z, r() * 6, null, 0]);
    } else { const h = style === 'vault' ? Math.min(1.7, Math.sqrt(area) * .16) : Math.min(2.4, Math.sqrt(area) * .17), N = style === 'vault' ? 5 : 1, o = style === 'tile' ? 1.04 : 1; const P = (p, t) => [cx + (p[0] - cx) * t * o, cy + (p[1] - cy) * t * o, wallTop + h * (style === 'vault' ? Math.sqrt(Math.max(0, 1 - t * t)) : 1 - t)];
      for (let k = 0; k < N; k++) { const t0 = 1 - k / N, t1 = 1 - (k + 1) / N; ring.forEach((a, i) => { const e = ring[(i + 1) % ring.length]; t1 > 0 ? vis.quad(P(a, t0), P(e, t0), P(e, t1), P(a, t1), col1, style === 'tile' ? K.TILE : K.ROOF) : vis.tri(P(a, t0), P(e, t0), [cx, cy, wallTop + h], col1, style === 'tile' ? K.TILE : K.ROOF); }); }
      col.poly(ring, holes, wallTop, c, 0); }
    if (b.pal) for (const z of [b.top - .7, b.top - 4.2]) ring.forEach((a, i) => { const e = ring[(i + 1) % ring.length], l = Math.hypot(e[0] - a[0], e[1] - a[1]); if (l > 1) vis.box((a[0] + e[0]) / 2, (a[1] + e[1]) / 2, z, z + .35, l, .5, Math.atan2(e[1] - a[1], e[0] - a[0]), hex('#efe6d6'), K.PLASTER); });
    // openings
    const sc = b.old ? GREENS : SHUT[Math.floor(r() * SHUT.length)], dens = b.t ? 1 : .8, grand = b.pal || r() < .3;
    ring.forEach((a, i) => {
      const e = ring[(i + 1) % ring.length], dx = e[0] - a[0], dy = e[1] - a[1], l = Math.hypot(dx, dy); if (l < 1.9) return; const ux = dx / l, uy = dy / l, nx = uy, ny = -ux, ang = Math.atan2(nx, -ny), n = Math.max(1, Math.floor(l / (2.7 + r() * .6)));
      for (let q = 0; q < n; q++) { const t = ((q + .5) / n) * l, x = a[0] + ux * t, y = a[1] + uy * t; const px = x + nx * .8, py = y + ny * .8, block = topAt(px, py, b); let gz = T.height(px, py); if (inPiazza(px, py)) gz = 4.62; let first = true; const solid = b.low && [-1.2, 1.2].every((o) => b.low.some((r0) => inRing(x + ux * o - nx * .3, y + uy * o - ny * .3, r0[0]))), zc = solid ? 0 : b.zc;
        for (let z = Math.max(gz, b.g) + .02; z < b.top - 2.3; z = band && z < band - .5 ? band + .05 : z + 3.15) { const ground = first && z - gz < .5; first = false; if (block > z + .6 || buried(px, py, z)) continue; if (zc && z < zc + .15) { if (z + 1.0 < zc || !ground) { continue; } }
          const u = r(), f = [x + nx * .02, y + ny * .02];
          if (ground && !(zc && z < zc)) { if (inPiazza(px, py) || (gz < 7 && b.t && u < .4 && l > 3)) { if (l / n > 2.5) { inst.shop.push([...f, z, ang, null, r()]); continue; } } if (u < .42) { inst.door.push([...f, z, ang, sc, 0]); inst.surround.push([...f, z, ang, null, 0]); } else if (u < .75) inst.small.push([...f, z + 1.4, ang, null, r()]); continue; }
          if (zc && z < zc) continue; if (u > dens * .93) continue;
          if (z - gz > 2.9 && u < (grand ? .42 : .2) && l / n > 2.1 && topAt(x + nx * 1.3, y + ny * 1.3, b) < z - 1) inst.balcony.push([...f, z + .12, ang, null, r()]);
          else if (u < .78) { inst.window.push([...f, z + .95, ang, null, r()]); if (l / n > 2.35 && r() < .75) inst.shutters.push([...f, z + .95, ang, sc, 0]); } else inst.small.push([...f, z + 1.3, ang, null, r()]);
        } }
    });
  }
}

export function instanceUnits(inst, mat) {
  const out = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(1, 1, 1), white = new THREE.Color(1, 1, 1);
  for (const [k, list] of Object.entries(inst)) { if (!list.length) continue; const g = UNITS[k].clone(); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from(list, (l) => l[5]), 1)); const m = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((l, i) => { M.compose(new THREE.Vector3(l[0], l[2], -l[1]), Q.setFromAxisAngle(Y, k === 'chimney' ? l[3] : l[3]), S); m.setMatrixAt(i, M); m.setColorAt(i, l[4] || white); }); m.castShadow = k !== 'window' && k !== 'small'; m.receiveShadow = true; m.frustumCulled = false; m.name = k; out.push(m); }
  return out;
}
