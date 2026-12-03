// Dependency-free GTFS static reader: zip (central directory + inflateRaw) and CSV parsing.
import { inflateRawSync } from 'node:zlib';

export function readZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Not a zip file');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = new Map();
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Bad zip directory');
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    files.set(name, { method, csize, local });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return {
    has: (name) => files.has(name),
    read(name) {
      const f = files.get(name);
      if (!f) return null;
      const l = f.local;
      const start = l + 30 + buf.readUInt16LE(l + 26) + buf.readUInt16LE(l + 28);
      const data = buf.subarray(start, start + f.csize);
      return f.method === 0 ? data : inflateRawSync(data);
    },
  };
}

function splitCsvLine(line) {
  const out = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

/** Calls onRow(rowObject) for each CSV row. */
export function eachRow(buf, onRow) {
  if (!buf) return;
  let text = buf.toString('utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  let pos = 0;
  let header = null;
  while (pos < text.length) {
    let end = text.indexOf('\n', pos);
    if (end < 0) end = text.length;
    const line = text.slice(pos, end).replace(/\r$/, '');
    pos = end + 1;
    if (!line) continue;
    const cells = splitCsvLine(line);
    if (!header) { header = cells.map((h) => h.trim()); continue; }
    const row = {};
    for (let i = 0; i < header.length; i++) row[header[i]] = cells[i] ?? '';
    onRow(row);
  }
}

const hex = (c, fallback) => (/^[0-9a-fA-F]{6}$/.test(c || '') ? `#${c}` : fallback);

/** Builds a compact network: one representative shape + stop sequence per route. */
export function buildNetwork(zipBuf, maxRoutes = 80) {
  const zip = readZip(zipBuf);
  const routes = new Map();
  eachRow(zip.read('routes.txt'), (r) => {
    const t = Number(r.route_type);
    routes.set(r.route_id, {
      id: r.route_id,
      shortName: r.route_short_name || r.route_long_name || r.route_id,
      name: r.route_long_name || r.route_short_name || r.route_id,
      color: hex(r.route_color, null),
      type: t === 0 || t === 1 || t === 2 ? 'train' : 'bus',
    });
  });

  // Representative trip per route: the shape used by the most trips (direction 0 preferred).
  const shapeCount = new Map();
  const tripInfo = [];
  eachRow(zip.read('trips.txt'), (t) => {
    if (!t.shape_id || !routes.has(t.route_id)) return;
    const key = `${t.route_id}|${t.shape_id}`;
    shapeCount.set(key, (shapeCount.get(key) ?? 0) + 1);
    tripInfo.push({ route: t.route_id, shape: t.shape_id, trip: t.trip_id, dir: t.direction_id });
  });
  const best = new Map();
  for (const t of tripInfo) {
    const score = shapeCount.get(`${t.route}|${t.shape}`) + (t.dir === '0' ? 0.5 : 0);
    const cur = best.get(t.route);
    if (!cur || score > cur.score) best.set(t.route, { ...t, score });
  }
  let chosen = [...best.values()];
  if (chosen.length > maxRoutes) chosen = chosen.slice(0, maxRoutes);
  const wantShapes = new Set(chosen.map((c) => c.shape));
  const wantTrips = new Map(chosen.map((c) => [c.trip, c.route]));

  const shapes = new Map();
  eachRow(zip.read('shapes.txt'), (s) => {
    if (!wantShapes.has(s.shape_id)) return;
    let arr = shapes.get(s.shape_id);
    if (!arr) shapes.set(s.shape_id, (arr = []));
    arr.push([Number(s.shape_pt_sequence), Number(s.shape_pt_lon), Number(s.shape_pt_lat)]);
  });

  const stopTimes = new Map();
  eachRow(zip.read('stop_times.txt'), (st) => {
    if (!wantTrips.has(st.trip_id)) return;
    let arr = stopTimes.get(st.trip_id);
    if (!arr) stopTimes.set(st.trip_id, (arr = []));
    arr.push([Number(st.stop_sequence), st.stop_id]);
  });

  const stops = new Map();
  eachRow(zip.read('stops.txt'), (s) => {
    stops.set(s.stop_id, { id: s.stop_id, name: s.stop_name, lng: Number(s.stop_lon), lat: Number(s.stop_lat) });
  });

  return chosen.map((c) => {
    const r = routes.get(c.route);
    const path = (shapes.get(c.shape) ?? []).sort((a, b) => a[0] - b[0]).map((p) => [p[1], p[2]]);
    const seq = (stopTimes.get(c.trip) ?? []).sort((a, b) => a[0] - b[0]);
    const routeStops = seq.map((s) => stops.get(s[1])).filter(Boolean).map((s) => ({ id: s.id, name: s.name, position: [s.lng, s.lat] }));
    return { ...r, path, stops: routeStops };
  }).filter((r) => r.path.length > 1);
}
