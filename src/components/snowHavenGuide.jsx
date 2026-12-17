// The Haven teaches itself (SnowElysium.jsx): a starter checklist done in any order, a tip the
// first time something happens, a "while you were away" card, little celebrations, and the full
// how-to-play sheet. Everything is read from the house and the catalog the server sends, so the
// texts never drift from the rules. Front only: nothing here changes the economy.
import React, { useEffect, useRef, useState } from 'react';
import css from '../styles/SnowElysium.module.css';

const Icon = ({ name }) => <span className="material-symbols-outlined" aria-hidden="true">{name}</span>;
const STATS = { phys: 'Physical', soc: 'Social', men: 'Mental' };
const RES_ICON = { power: 'bolt', water: 'water_drop', food: 'restaurant', fuel: 'oil_barrel', blood: 'bloodtype', snow: 'ac_unit' };

// remembered per browser: which tips were seen, whether the checklist was put away
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};

// Point at a part of the screen: scroll to it and pulse it for a moment.
// key: a data-guide key; room: a room id, which wins when given (several rooms share "room")
export function point(key, cls, room) {
  const el = (room && document.querySelector(`[data-room="${room}"]`)) || document.querySelector(`[data-guide="${key}"]`);
  if (!el) return;
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), 3200);
}

// ---- the starter checklist: any order, each with a "show me" ----
const STEPS = [
  { id: 'hire', icon: 'person_add', at: 'hire', text: 'Πάρε τον πρώτο σου ένοικο (Ένοικοι, κάτω). Οι φθηνοί (Tier D) είναι μια χαρά για αρχή.',
    done: (h) => (h.st?.hired || 0) > 0 },
  { id: 'work', icon: 'pan_tool', at: 'room', text: 'Βάλε τον στην Καταπακτή: σύρε τον εκεί, ή πάτα το δωμάτιο και «Βάλε κάποιον». Αρχίζει να φτυαρίζει το χιόνι του δρόμου.',
    done: (h) => Object.values(h.who).some((w) => w.r) },
  { id: 'collect', icon: 'back_hand', at: 'collect', text: 'Μάζεψε το χιόνι: το κίτρινο κουμπί πάνω στο δωμάτιο, ή το μεγάλο χέρι κάτω για όλα μαζί.',
    done: (h) => (h.st?.collects || 0) > 0 },
  { id: 'build', icon: 'add_home', at: 'slot', text: 'Χτίσε ΕΥΔΑΠ ή Ταβέρνα, δίπλα στο ασανσέρ ή σε άλλο δωμάτιο: οι ένοικοι θέλουν νερό και φαγητό.',
    done: (h) => (h.st?.built || 0) > 0 },
  { id: 'match', icon: 'fitness_center', at: 'room', text: 'Ταίριαξε: κάθε δωμάτιο θέλει Physical, Social ή Mental. Βάλε εκεί κάποιον με 3 τελείες και πάνω.',
    done: (h, cat) => h.rooms.some((r) => cat.types[r.type]?.stat && r.ids.some((id) => (h.who[id]?.dots[cat.types[r.type].stat] || 0) >= 3)) },
  { id: 'supply', icon: 'water_drop', at: 'hud', text: 'Με τρεις ένοικους και πάνω, κράτα νερό και φαγητό στο πράσινο (πάνω μπάρα). Αν λείψουν για ώρες, φεύγει κόσμος.',
    done: (h) => Object.keys(h.who).length >= 3 && h.flow.water >= 0 && h.flow.food >= 0 },
  { id: 'upgrade', icon: 'upgrade', at: 'room', text: 'Αναβάθμισε ένα δωμάτιο: πάτα το και «Επίπεδο 2». Βγάζει περισσότερα και κρατά περισσότερα.',
    done: (h) => (h.st?.upgrades || 0) > 0 },
  { id: 'family', icon: 'diversity_3', at: 'stats', text: 'Ξεκίνα μια οικογένεια: δύο ένοικοι από την ίδια. Όταν γεμίσει, όλο το Haven παίρνει μπόνους (Stats › Συλλογή).',
    done: (h) => (h.sets || []).some((s) => s.have.length >= 2) },
  { id: 'glenti', icon: 'celebration', at: 'room', text: 'Κάνε γλέντι σε ένα δωμάτιο: δύο ώρες με πιο πολύ κέφι, άρα πιο πολλή δουλειά.',
    done: (h) => (h.st?.glenti || 0) > 0 },
  { id: 'goal', icon: 'redeem', at: 'goals', text: 'Πάρε την ανταμοιβή ενός από τους στόχους της μέρας (κάτω από το Haven).',
    done: (h) => (h.st?.goals || 0) > 0 },
];

export function Starter({ cat, house }) {
  const [hidden, setHidden] = useState(() => store.get('haven-starter-hidden', false));
  const [all, setAll] = useState(false);
  const steps = STEPS.map((s) => ({ ...s, ok: s.done(house, cat) }));
  const n = steps.filter((s) => s.ok).length;
  if (hidden || n === steps.length) return null;
  const next = steps.find((s) => !s.ok);
  const hide = () => { store.set('haven-starter-hidden', true); setHidden(true); };
  const row = (s) => (
    <li key={s.id} className={s.ok ? css.stepOk : ''}>
      <Icon name={s.ok ? 'check_circle' : s.icon} />
      <span>{s.text}</span>
      {!s.ok && <button type="button" onClick={() => point(s.at, css.spot)}>Δείξε μου</button>}
    </li>
  );
  return (
    <section className={css.starter} aria-label="Ξεκίνημα">
      <header>
        <b>Ξεκίνημα</b>
        <span className={css.starterBar} aria-label={`${n} από ${steps.length}`}><i style={{ width: `${(n / steps.length) * 100}%` }} /></span>
        <small>{n}/{steps.length}</small>
        <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all}>{all ? 'Λιγότερα' : 'Όλα'}</button>
        <button type="button" onClick={hide} aria-label="Κρύψε το Ξεκίνημα"><Icon name="close" /></button>
      </header>
      <ul className={css.steps}>{all ? steps.map(row) : row(next)}</ul>
    </section>
  );
}

// ---- a tip the first time something happens ----
const TIPS = [
  { id: 'inc', icon: 'local_fire_department', title: 'Περιστατικό!', at: 'fire', when: (h) => h.rooms.some((r) => r.inc),
    text: 'Πάτα γρήγορα πάνω στο δωμάτιο που καίγεται. Όσο καίει δεν βγάζει τίποτα. Όσοι έχουν πολλά Physical σβήνουν πιο γρήγορα.' },
  { id: 'short', icon: 'no_food', title: 'Λείπει φαγητό ή νερό', at: 'hud', when: (h) => h.short > 0.5,
    text: 'Βάλε κόσμο στην Ταβέρνα (Social) και στην ΕΥΔΑΠ (Mental), ή χτίσε κι άλλες. Αν η έλλειψη κρατήσει, ο πιο δυστυχισμένος φεύγει.' },
  { id: 'power', icon: 'bolt', title: 'Το ρεύμα πέφτει', at: 'hud', when: (h) => h.flow.power < 0 && Object.keys(h.who).length > 1,
    text: 'Κάθε δωμάτιο τραβάει ρεύμα από τη ΔΕΗ. Αν τελειώσει, όλα δουλεύουν πιο αργά. Βάλε δυνατούς (Physical) στη ΔΕΗ.' },
  { id: 'full', icon: 'inventory', title: 'Ένα δωμάτιο γέμισε', at: 'collect', when: (h) => h.rooms.some((r) => r.makes && r.cap > 0 && r.stock >= r.cap * 0.98),
    text: 'Γεμάτο δωμάτιο σταματά να βγάζει. Μάζευε συχνά (το μεγάλο χέρι τα παίρνει όλα), ή ανέβασέ το επίπεδο να χωράει περισσότερα.' },
  { id: 'beef', icon: 'sports_mma', title: 'Καβγάς', at: 'room', when: (h) => h.rooms.some((r) => r.beefs?.length),
    text: 'Δύο που δεν χωνεύονται δουλεύουν μαζί (η κόκκινη γροθιά). Έχουν λιγότερο κέφι και βγάζουν περισσότερα περιστατικά. Χώρισέ τους.' },
  { id: 'still', icon: 'block', title: 'Κάποιος δεν δουλεύει', at: 'room', when: (h) => h.rooms.some((r) => r.still?.length),
    text: 'Ένας ένοικος έγινε γκρίζος: κάτι τον σταματά (π.χ. θέλει να είναι μόνος). Πάτα το δωμάτιο για να δεις γιατί.' },
  { id: 'sad', icon: 'sentiment_dissatisfied', title: 'Κάποιος είναι δυστυχισμένος', at: 'hud', when: (h) => Object.values(h.who).some((w) => w.r && w.happy < 30),
    text: 'Το κέφι ανεβαίνει με το δωμάτιο που αγαπά, φίλους, καλές τελείες για τη δουλειά και γλέντι. Χαμηλό κέφι, λιγότερη δουλειά.' },
  { id: 'gate', icon: 'door_front', title: 'Χτυπάει η πόρτα', at: 'gate', when: (h) => !!h.gate?.id,
    text: 'Όποιος περιμένει στην πόρτα κοστίζει λιγότερο από τη λίστα των ενοίκων, αλλά δεν περιμένει για πάντα.' },
  { id: 'merge', icon: 'join', title: 'Ενώθηκαν!', at: 'room', when: (h) => h.rooms.some((r) => r.w > 1),
    text: 'Δύο ίδια δωμάτια δίπλα δίπλα έγιναν ένα μεγάλο: περισσότερες θέσεις και λίγο καλύτερη απόδοση. Χωράει ως τρία.' },
  { id: 'kiosk', icon: 'storefront', title: 'Το περίπτερο', at: 'kiosk', when: (h) => !!h.kiosk,
    text: 'Πάνω στον δρόμο, το περίπτερο έχει κάτι για σένα μία φορά τη μέρα. Πέρνα κάθε μέρα. Η ανακοίνωση στην είσοδο δείχνει τους στόχους της ημέρας.' },
  { id: 'family', icon: 'diversity_3', title: 'Οικογένεια!', at: 'stats', when: (h) => (h.sets || []).some((s) => s.on),
    text: 'Μια οικογένεια μένει όλη μαζί: όλο το Haven παίρνει το μπόνους της, όσο μένουν. Δες τις υπόλοιπες στα Stats › Συλλογή.' },
];

export function Coach({ house }) {
  const [seen, setSeen] = useState(() => store.get('haven-tips-seen', []));
  const tip = TIPS.find((t) => !seen.includes(t.id) && t.when(house));
  if (!tip) return null;
  const ok = () => { const next = [...seen, tip.id]; store.set('haven-tips-seen', next); setSeen(next); };
  return (
    <aside className={css.coach} role="status">
      <Icon name={tip.icon} />
      <div>
        <b>{tip.title}</b>
        <p>{tip.text}</p>
      </div>
      <div className={css.coachBtns}>
        <button type="button" onClick={() => point(tip.at, css.spot)}>Πού;</button>
        <button type="button" onClick={ok}>Κατάλαβα</button>
      </div>
    </aside>
  );
}

// ---- "while you were away": what happened, and one tap to collect ----
const AWAY_MS = 20 * 60e3;
// hold: mounted but hidden while the intro pans (unmounting would lose `since` and re-stamp last-seen)
export function WelcomeBack({ house, ready, onCollectAll, hold = false }) {
  const [since, setSince] = useState(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      const last = store.get('haven-last-seen', 0);
      if (last && Date.now() - last > AWAY_MS) setSince(last);
    }
    store.set('haven-last-seen', Date.now());
  });
  if (!since || hold) return null;
  const news = house.news.filter((n) => n.t > since).slice(0, 5);
  const gone = Date.now() - since;
  const away = gone >= 3600e3 ? `${Math.floor(gone / 3600e3)} ώ ${Math.floor((gone % 3600e3) / 60e3)} λ` : `${Math.floor(gone / 60e3)} λεπτά`;
  return (
    <div className={css.scrim} onClick={() => setSince(null)}>
      <section className={css.sheet} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Όσο έλειπες">
        <h2 className={css.sheetTitle}>Όσο έλειπες · {away}</h2>
        {news.length > 0
          ? <ul className={css.statList}>{news.map((n, i) => <li key={`${n.t}${i}`}><Icon name={n.k === 'inc' ? 'local_fire_department' : n.k === 'leave' ? 'logout' : 'info'} />{n.text}</li>)}</ul>
          : <p className={css.small}>Ήσυχα. Οι ένοικοι δούλευαν.</p>}
        {ready > 0 && <button type="button" className={css.go} onClick={() => { onCollectAll(); setSince(null); }}><Icon name="back_hand" /> Μάζεψε από {ready} {ready === 1 ? 'δωμάτιο' : 'δωμάτια'}</button>}
        <button type="button" className={css.close} onClick={() => setSince(null)}>Συνέχισε</button>
      </section>
    </div>
  );
}

// ---- celebrations: a family completes, a resident trains up a dot ----
export function useCheers(house, cat) {
  const [cheer, setCheer] = useState(null);
  const prev = useRef(null);
  useEffect(() => {
    if (!house || !cat) return;
    const p = prev.current;
    prev.current = house;
    if (!p) return;
    const won = (house.sets || []).find((s) => s.on && !(p.sets || []).find((o) => o.id === s.id)?.on);
    if (won) {
      const x = cat.sets.find((o) => o.id === won.id);
      setCheer({ icon: 'diversity_3', text: `Οικογένεια: ${x?.name}! Όλο το Haven παίρνει το μπόνους της.` });
      return;
    }
    for (const [id, w] of Object.entries(house.who)) {
      const before = p.who[id]?.dots;
      if (!before) continue;
      const k = Object.keys(STATS).find((s) => w.dots[s] > before[s]);
      if (k) { setCheer({ icon: 'school', text: `${cat.byId[id]?.name}: ${STATS[k]} ${'●'.repeat(w.dots[k])}` }); return; }
    }
  }, [house, cat]);
  useEffect(() => {
    if (!cheer) return undefined;
    const t = setTimeout(() => setCheer(null), 3800);
    return () => clearTimeout(t);
  }, [cheer]);
  return cheer;
}

// ---- where a resident fits best: the rooms it may work in, by its dots there (and what it loves) ----
export function bestRooms(cat, c, dots) {
  return (c.rooms || [])
    .map((t) => ({ t, T: cat.types[t] }))
    .filter(({ T }) => T && T.stat && !T.cell)
    .map(({ t, T }) => ({ t, name: T.name, stat: T.stat, n: dots[T.stat] || 0, loves: c.likes === t }))
    .sort((a, b) => b.n + (b.loves ? 1.5 : 0) - (a.n + (a.loves ? 1.5 : 0)))
    .slice(0, 3);
}

// every icon the house shows, once each: an icon means one thing only
const LEGEND = [
  ['ac_unit', 'Χιόνι: το νόμισμα του Haven και ό,τι μετράει στον πίνακα'],
  ['bolt', 'Ρεύμα (ΔΕΗ): το τραβάει κάθε δωμάτιο'],
  ['water_drop', 'Νερό (ΕΥΔΑΠ): το πίνουν όλοι'],
  ['restaurant', 'Φαγητό (Ταβέρνα): για όσους δεν είναι βρικόλακες'],
  ['oil_barrel', 'Καύσιμο: για τη Χιονομηχανή'],
  ['bloodtype', 'Αίμα: για τους βρικόλακες'],
  ['back_hand', 'Μάζεψε: ένα δωμάτιο ή όλα μαζί'],
  ['person', 'Πόσοι δουλεύουν, από πόσες θέσεις'],
  ['fitness_center', 'Θέλει Physical'],
  ['forum', 'Θέλει Social'],
  ['psychology', 'Θέλει Mental'],
  ['sports_mma', 'Καβγάς: δύο που δεν χωνεύονται στο ίδιο δωμάτιο'],
  ['block', 'Δεν δουλεύει: πάτα τον για να δεις γιατί'],
  ['celebration', 'Γλέντι: πιο πολύ κέφι για δύο ώρες'],
  ['local_fire_department', 'Περιστατικό: πάτα γρήγορα το δωμάτιο'],
  ['sentiment_satisfied', 'Κέφι: όσο πιο ψηλά, τόσο πιο πολλή δουλειά'],
  ['door_front', 'Κάποιος χτυπάει την πόρτα'],
  ['newspaper', 'Τα νέα της πόλης, κάτω από τον δρόμο'],
];

// ---- how to play: the whole game on one sheet, from the catalog ----
export function Guide({ cat }) {
  const types = Object.entries(cat.types);
  const makers = types.filter(([, T]) => T.makes);
  const merits = types.filter(([, T]) => T.merit);
  return (
    <>
      <h2 className={css.sheetTitle}>Πώς παίζεται</h2>
      <p className={css.lore}>Οι Helpers απεργούν για το Ηλύσιο του Κίωνα Φραγκαή, και η Αθήνα χιονίζει χωρίς κανέναν να το μαζέψει. Το Haven σου είναι κάτω από τον δρόμο: η Καταπακτή τραβάει μέσα το χιόνι της πόλης, κι αργότερα οι Χιονομηχανές βγάζουν πολύ περισσότερο. Οι ένοικοι δουλεύουν στα δωμάτια, κι εσύ με το χιόνι παίρνεις ένοικους, χτίζεις και αναβαθμίζεις. Ό,τι μαζεύεις μετράει στο χιόνι σου. Το σπίτι δουλεύει κι όταν λείπεις: τα δωμάτια χιονιού κρατούν ως οκτώ ώρες.</p>

      <details className={css.rel} open>
        <summary>Ο κύκλος, σε τέσσερα βήματα</summary>
        <ol className={css.howList}>
          <li><b>Μάζευε.</b> Τα δωμάτια γεμίζουν (η κίτρινη μπάρα στο πάτωμά τους). Το μεγάλο χέρι κάτω μαζεύει όλα μαζί. Γεμάτο δωμάτιο σταματά.</li>
          <li><b>Ταίριαζε.</b> Κάθε δωμάτιο θέλει ένα χαρακτηριστικό: Physical, Social ή Mental. Οι τελείες του ένοικου εκεί λένε πόσο βγάζει.</li>
          <li><b>Χτίζε.</b> Από το ασανσέρ προς τα έξω, χωρίς κενά. Δύο ίδια δωμάτια δίπλα δίπλα, στο ίδιο επίπεδο, ενώνονται (ως τρία).</li>
          <li><b>Μεγάλωνε.</b> Πάρε ένοικους (από Tier D ως S), μάζεψε οικογένειες, ανέβασε το Haven: περισσότεροι όροφοι, και όλο το σπίτι βγάζει (και κοστίζει) περισσότερο.</li>
        </ol>
      </details>

      <details className={css.rel}>
        <summary>Τι σημαίνουν τα εικονίδια</summary>
        <ul className={css.legend}>
          {LEGEND.map(([icon, text]) => <li key={icon}><Icon name={icon} /><span>{text}</span></li>)}
        </ul>
      </details>

      <details className={css.rel}>
        <summary>Τα αγαθά και τα δωμάτια που τα βγάζουν</summary>
        <p className={css.small}>Το ρεύμα το τραβάνε όλα τα δωμάτια. Νερό πίνουν όλοι. Φαγητό τρώνε όσοι δεν είναι βρικόλακες, αίμα οι βρικόλακες (χωρίς αίμα τρώνε διπλό φαγητό). Οι Χιονομηχανές καίνε καύσιμο.</p>
        <ul className={css.statList}>
          {makers.map(([t, T]) => (
            <li key={t}>
              <span className={`${css.typeIcon} ${css[`t_${t}`] || ''}`}><Icon name={RES_ICON[T.makes] || 'build'} /></span>
              <div className={css.who}>
                <b>{T.name}</b>
                <span className={css.small}>{T.desc}</span>
                <span className={css.statLine}>
                  {T.stat && <span>Θέλει {STATS[T.stat]}</span>}
                  {T.burns && Object.keys(T.burns).map((k) => <span key={k}>καίει <Icon name={RES_ICON[k]} /></span>)}
                  {T.pop > 0 && <span>ανοίγει με {T.pop} ένοικους</span>}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </details>

      <details className={css.rel}>
        <summary>Οι ένοικοι: τελείες, Tier, ικανότητες</summary>
        <ul className={css.howList}>
          <li>Ο καθένας έχει <b>Physical, Social, Mental</b> από 1 ως 5 τελείες, και μια ικανότητα (γραμμένη στην καρτέλα του).</li>
          <li>Η τιμή πάει με το <b>Tier</b>: D φθηνοί, S ακριβοί και δυνατοί. Όποιος χτυπάει την πόρτα κοστίζει λιγότερο.</li>
          <li>Όσο δουλεύουν, <b>εκπαιδεύονται</b>: αργά αργά ανεβαίνει η τελεία του δωματίου τους. Η Library, το Machine Shop και το Luxury εκπαιδεύουν πιο γρήγορα.</li>
          <li>Κάποιοι <b>δεν χωνεύονται</b>: άλλοι δεν μπαίνουν καν στο ίδιο σπίτι, άλλοι μαλώνουν στο ίδιο δωμάτιο. Κάποιοι είναι φίλοι και δουλεύουν καλύτερα μαζί. Δες «Ποιος δεν χωνεύει ποιον» κάτω.</li>
          <li><b>Οικογένειες</b>: όταν αρκετοί από μια οικογένεια μένουν στο Haven, όλο το σπίτι παίρνει μπόνους (Stats › Συλλογή).</li>
        </ul>
      </details>

      <details className={css.rel}>
        <summary>Κέφι και γλέντι</summary>
        <ul className={css.howList}>
          <li>Το κέφι (0 ως 100%) ανεβαίνει με το δωμάτιο που αγαπά κάποιος, με φίλους, με καλές τελείες για τη δουλειά και με τα merits. Πέφτει με καβγάδες.</li>
          <li>Με πολύ κέφι δουλεύουν ως 15% περισσότερο και κάνουν λιγότερα περιστατικά. Με λίγο, το αντίθετο.</li>
          <li><b>Γλέντι</b>: πάτα ένα δωμάτιο. Για {cat.rules.glenti_h || 2} ώρες +{cat.rules.glenti_happy || 25} κέφι σε όλους εκεί.</li>
          <li>Αν λείψει φαγητό ή νερό για {cat.rules.leave_h} ώρες, φεύγει ο πιο δυστυχισμένος.</li>
        </ul>
      </details>

      <details className={css.rel}>
        <summary>Περιστατικά και Rush</summary>
        <ul className={css.howList}>
          <li>Κάθε ώρα ένα δωμάτιο μπορεί να πάρει φωτιά: περισσότερο με χαοτικούς ένοικους, καβγάδες και λίγο κέφι. Πάτα γρήγορα για να το σβήσεις.</li>
          <li><b>Rush</b>: το δωμάτιο γεμίζει αμέσως, αλλά με ρίσκο να πάρει φωτιά (γράφεται πάνω στο κουμπί). Κάθε Rush στη σειρά ανεβάζει το ρίσκο.</li>
        </ul>
      </details>

      <details className={css.rel}>
        <summary>Haven, Merits και Flaws</summary>
        <ul className={css.howList}>
          <li>Το Haven έχει τελείες (•, ••, •••): κάθε τελεία ανοίγει περισσότερους ορόφους και μερικά merits.</li>
          <li>Τα <b>Merits</b> του V5 είναι δωμάτια: {merits.map(([, T]) => T.name).join(', ')}.</li>
          <li>Τα <b>Flaws</b> σε πληρώνουν χιόνι τώρα, με κόστος μετά. Ξεπληρώνονται αργότερα, πιο ακριβά.</li>
        </ul>
      </details>

      <details className={css.rel}>
        <summary>Η απεργία</summary>
        <p className={css.small}>Στην απεργία οι ένοικοι γιορτάζουν: δουλεύουν λιγότερο και κάνουν ×{cat.rules.party} περιστατικά. Τα μέλη του σωματείου πληρώνουν λιγότερο τους ένοικους.</p>
      </details>
    </>
  );
}

// The first open of the day (Athens time): a quick look down the shaft, from the street to the
// deepest floor and back up, 2.8 s in all, before the «Όσο έλειπες» card. Never under reduced
// motion; a touch, the wheel or a key hands the page back at once. Returns true while it runs.
export function useIntro(go) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!go) return undefined;
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Athens' }).format(new Date());
    if (store.get('haven-intro', '') === day) return undefined;
    store.set('haven-intro', day);
    const box = document.querySelector(`.${css.night}`);
    const floors = box?.querySelector(`.${css.floors}`);
    if (!floors || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const depth = Math.min(box.scrollHeight - box.clientHeight,
      box.scrollTop + floors.getBoundingClientRect().bottom - box.getBoundingClientRect().top - box.clientHeight);
    if (depth < 160) return undefined; // a house that fits the screen has nothing to show
    const DOWN = 1300; const HOLD = 400; const UP = 1100;
    const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - ((2 - 2 * x) ** 2) / 2);
    const evs = ['pointerdown', 'wheel', 'keydown', 'touchstart'];
    let raf = 0;
    const off = () => { cancelAnimationFrame(raf); evs.forEach((ev) => window.removeEventListener(ev, stop, true)); };
    function stop() { off(); setOn(false); }
    const t0 = performance.now();
    const step = (t) => {
      const e = t - t0;
      const y = e < DOWN ? ease(e / DOWN) : e < DOWN + HOLD ? 1 : 1 - ease(Math.min(1, (e - DOWN - HOLD) / UP));
      box.scrollTop = y * depth;
      if (e < DOWN + HOLD + UP) raf = requestAnimationFrame(step); else stop();
    };
    evs.forEach((ev) => window.addEventListener(ev, stop, { capture: true, passive: true }));
    setOn(true);
    raf = requestAnimationFrame(step);
    return off;
  }, [go]);
  return on;
}
