// src/components/snowHavenHint.js
//
// «Τι να κάνω τώρα;»: the one thing most worth doing in the house right now, picked from what the
// server sent (and the rooms' live stock). Pure, so it is tested on its own. Returns
// { icon, text, at, room? } where `at` is a data-guide key to point at (or null) and `room` the
// id of the one room the hint names, when it names one. Room names go after
// «δωμάτιο» in quotes, so the Greek article never has to guess their gender.
const RES_NAME = { power: 'το ρεύμα', water: 'το νερό', food: 'το φαγητό', fuel: 'το καύσιμο', blood: 'το αίμα' };

export function nextMove(cat, house, rooms, balance) {
  const T = (r) => cat.types[r.type];
  // 1. something is on fire (or flooding, or sparking)
  const burning = rooms.find((r) => r.inc);
  if (burning) return { icon: 'local_fire_department', at: 'fire', room: burning.id, text: `Πρόβλημα στο δωμάτιο «${T(burning).name}»: πάτα το ξανά και ξανά για να το λύσεις.` };
  // 2. a supply that runs out within three hours (and is needed)
  const short = Object.keys(RES_NAME)
    .filter((k) => house.flow[k] < 0 && house.res[k] / -house.flow[k] < 3)
    .sort((a, b) => house.res[a] / -house.flow[a] - house.res[b] / -house.flow[b])[0];
  if (short) {
    const maker = cat.types[short];
    const have = rooms.find((r) => r.makes === short && r.ids.length < r.seats);
    const text = have
      ? `Τελειώνει ${RES_NAME[short]}: βάλε κι άλλον ένοικο στο δωμάτιο «${maker.name}».`
      : rooms.some((r) => r.makes === short)
        ? `Τελειώνει ${RES_NAME[short]}: χτίσε δεύτερο δωμάτιο «${maker.name}» ή αναβάθμισε το πρώτο.`
        : `Τελειώνει ${RES_NAME[short]}: χτίσε δωμάτιο «${maker.name}».`;
    return { icon: 'warning', at: have ? 'room' : 'build', room: have?.id, text };
  }
  // 3. snow waiting to be gathered
  const ready = rooms.filter((r) => r.makes === 'snow' && (r.live ?? r.stock) >= r.cap * 0.5);
  if (ready.length) return { icon: 'back_hand', at: 'collect', text: ready.length === 1 ? `Το δωμάτιο «${T(ready[0]).name}» έχει χιόνι: μάζεψέ το.` : `${ready.length} δωμάτια έχουν χιόνι: το μεγάλο χέρι τα μαζεύει όλα.` };
  // 4. someone resting while a working room has a free seat
  const idle = Object.keys(house.who).filter((id) => !house.who[id].r);
  const seat = rooms.find((r) => T(r).stat && r.ids.length < r.seats && !r.inc);
  if (idle.length && seat) return { icon: 'pan_tool', at: 'room', room: seat.id, text: `${cat.byId[idle[0]]?.name || 'Ένας ένοικος'} δεν δουλεύει: σύρε στο δωμάτιο «${T(seat).name}», έχει ελεύθερη θέση.` };
  // 5. beds to fill, and snow to pay for someone; or beds full and a dorm affordable
  const cheapest = Math.min(...Object.values(house.fees || {}));
  if (house.pop < house.beds && cheapest <= balance) return { icon: 'person_add', at: 'hire', text: `Έχεις ${house.beds - house.pop === 1 ? 'ένα άδειο κρεβάτι' : `${house.beds - house.pop} άδεια κρεβάτια`}: πάρε ένοικο (Ένοικοι, κάτω).` };
  if (house.pop >= house.beds && house.prices.dorm.build <= balance) return { icon: 'bed', at: 'build', text: 'Γέμισαν τα κρεβάτια: χτίσε έναν Κοιτώνα για να έρθουν κι άλλοι.' };
  // 6. the Haven can grow
  const next = house.haven.next;
  if (next && house.pop >= next.pop && next.cost <= balance) return { icon: 'trending_up', at: 'haven', text: `Ανέβασε το Haven (κουμπί Haven, κάτω): όλο το σπίτι βγάζει ×${next.scale} χιόνι.` };
  // 7. a room type ready to unlock
  const open = Object.entries(cat.types).find(([t, X]) => !house.unlocked.includes(t) && X.pop <= house.pop && house.prices[t].unlock <= balance && !X.merit);
  if (open) return { icon: 'lock_open', at: 'build', text: `Μπορείς να ξεκλειδώσεις το δωμάτιο «${open[1].name}» (Χτίσε, κάτω).` };
  // 8. otherwise: more snow from the snow rooms
  const up = rooms.filter((r) => r.makes === 'snow' && r.upgrade != null && r.upgrade <= balance).sort((a, b) => a.upgrade - b.upgrade)[0];
  if (up) return { icon: 'upgrade', at: 'room', room: up.id, text: `Αναβάθμισε το δωμάτιο «${T(up).name}»: βγάζει και κρατά περισσότερο χιόνι.` };
  return { icon: 'check_circle', at: null, text: 'Όλα δουλεύουν. Πέρνα αργότερα να μαζέψεις: το σπίτι δουλεύει κι όταν λείπεις.' };
}
