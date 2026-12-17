// src/components/snowElysiumDay.js
//
// the day, by the Athens clock (cosmetic: the server never hears of it). By day (07:00-16:00) the
// house sleeps and nobody calls on anyone; at dinner (20:30-22:30) off-shift residents drift to the
// Ταβέρνα; the rest of the night they drop in on rooms where someone is. Only residents who are not
// working and are free to leave go; never out of a room on fire, never into a cell, an incident or
// a room with someone who must be alone; at most a third of the house is out at once.
const VISIT_CHANCE = { dinner: 0.03, night: 0.008 };
export function visitDay(cat, rooms, inDorm, party, v, spots, now, h) {
  const when = h >= 7 && h < 16 ? null : h >= 20.5 && h < 22.5 ? 'dinner' : 'night';
  const byId = Object.fromEntries(rooms.map((r) => [r.id, r]));
  const open = (r) => r && r.type !== 'dorm' && !cat.types[r.type]?.cell && !r.inc && !r.ids.some((id) => cat.byId[id]?.alone);
  const homeOf = {};
  for (const r of rooms) for (const id of r.type === 'dorm' ? inDorm[r.id] || [] : r.ids) homeOf[id] = r;
  // home back when the time is up, the room turns unsafe, or the server moved them meanwhile
  for (const [id, x] of Object.entries(v)) if (party || !when || now > x.until || !open(byId[x.to]) || homeOf[id]?.id !== x.from || homeOf[id].inc) delete v[id];
  if (party || !when || Math.random() > VISIT_CHANCE[when]) return v;
  const all = Object.keys(homeOf);
  if (Object.keys(v).length >= Math.floor(all.length / 3)) return v;
  const free = all.filter((id) => {
    const r = homeOf[id]; const c = cat.byId[id]; const s = spots[id];
    return !v[id] && c && !c.bound && !c.alone && !r.inc && !cat.types[r.type]?.cell && !(r.work?.[id] > 0)
      && !r.still?.some((o) => o?.id === id) && (!s || (now > s.walk && now > s.fight && now > s.chat));
  });
  const id = free[Math.floor(Math.random() * free.length)];
  if (!id) return v;
  const guests = (r) => Object.values(v).filter((x) => x.to === r.id).length;
  const to = rooms.filter((r) => r !== homeOf[id] && open(r) && (when === 'dinner' ? r.type === 'food' : r.ids.length > 0) && guests(r) < 2 * r.w);
  const r = to[Math.floor(Math.random() * to.length)];
  if (r) v[id] = { from: homeOf[id].id, to: r.id, until: now + 25000 + Math.random() * 20000 };
  return v;
}
