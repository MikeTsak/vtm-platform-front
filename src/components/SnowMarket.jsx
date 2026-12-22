// src/components/SnowMarket.jsx
//
// Το Χρηματιστήριο του Αγίου Κάιν: the snow game's Christmas stock market,
// from its opening (Admin > Snow) to Christmas, when Santa Caine delivers the
// Touchstone gifts and every position is cashed out; after that the screen
// shows the results until the season ends. Takes over the whole screen like
// the casino and the carols, with its own look (user 12-21: "a full 2000 stock
// exchange website"): a Greek financial portal of the dot-com years, an 800px
// page on a tiled backdrop, WordArt masthead with the general index, a marquee,
// Win98 bevel buttons, portal box headers, a Java-applet chart and an e-shop for
// the gifts. Every clan is a gift company, and so is the city (city-wide
// pulses); players found their own, buy their Touchstones a gift, and follow a
// richer player's portfolio.
// The server runs everything (back/services/snowMarket.js, routes/snow.js
// /api/snow/market); quotes here are estimates from the same formula.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import api, { formatApiError } from '../core/api';
import { fmtSnow } from './snowArt';
import { sfx } from './snowSynth';
import css from '../styles/SnowMarket.module.css';

const POLL_MS = 5000;
const PANES = [['board', 'Ταμπλό'], ['mine', 'Χαρτοφυλάκιο'], ['gifts', 'Δώρα'], ['players', 'Παίκτες']];
const DATE = new Intl.DateTimeFormat('el-GR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

// big prices and moves drop their decimals, so a column never overflows on a phone
const price = (p) => { const d = p >= 1000 ? 0 : 2; return p.toLocaleString('el-GR', { minimumFractionDigits: d, maximumFractionDigits: d }); };
const pct = (x) => { const d = Math.abs(x) >= 10 ? 0 : 1; return `${x >= 0 ? '+' : ''}${(x * 100).toLocaleString('el-GR', { minimumFractionDigits: d, maximumFractionDigits: d })}%`; };
const tone = (x) => (x > 0.0005 ? css.up : x < -0.0005 ? css.down : css.flat);
const left = (ms) => {
  if (ms <= 0) return 'τώρα';
  const m = Math.floor(ms / 60000);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  return d ? `${d}μ ${h}ω` : h ? `${h}ω ${m % 60}λ` : `${m % 60}λ`;
};
// every trade fills at the board price, the ΑΑΔΕ's cut off (services/snowMarket.js quoteBuy)
const quoteBuy = (mk, st, snow) => (snow * (1 - mk.spread)) / st.p;
const rate = (x) => `${(x * 100).toLocaleString('el-GR', { maximumFractionDigits: 1 })}%`;

function Spark({ pts, up, w = 96, h = 28, className = css.spark }) {
  if (!pts || pts.length < 2) return <svg className={className} width={w} height={h} aria-hidden="true" />;
  const lo = Math.min(...pts);
  const hi = Math.max(...pts);
  const k = hi - lo || 1;
  const d = pts.map((p, i) => `${((i / (pts.length - 1)) * w).toFixed(1)},${(h - 2 - ((p - lo) / k) * (h - 4)).toFixed(1)}`).join(' ');
  return (
    <svg className={`${className} ${up ? css.up : css.down}`} width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <polyline points={d} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

const feedLine = (f) => {
  switch (f.kind) {
    case 'buy': return `${f.name} αγόρασε ${f.t} για ${fmtSnow(f.snow)}`;
    case 'sell': return `${f.name} πούλησε ${f.t} για ${fmtSnow(f.snow)}`;
    case 'found': return `${f.name} έβγαλε στο ταμπλό: ${f.co} (${f.t})`;
    case 'gift': return `${f.name} αγόρασε δώρο: ${f.product} (${f.t})`;
    case 'follow': return `${f.name} ακολουθεί το χαρτοφυλάκιο: ${f.lead}`;
    case 'unfollow': return `${f.name} σταμάτησε να ακολουθεί: ${f.lead}`;
    case 'bond': return `${f.name} αγόρασε ομόλογο ${f.t} για ${fmtSnow(f.snow)}`;
    case 'bust': return `ΠΤΩΧΕΥΣΗ: ${f.co} (${f.t})`;
    default: return '';
  }
};

export default function SnowMarket({ gs, setGs, run, sound, onLeave }) {
  const [mk, setMk] = useState(null);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [pane, setPane] = useState('board');
  const [sel, setSel] = useState(null); // the ticker open on the board
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(() => api.get('/snow/market')
    .then(({ data }) => { setMk(data.market); setErr(''); })
    .catch((e) => setErr(formatApiError(e, 'Το χρηματιστήριο δεν είναι ανοιχτό.'))), []);
  useEffect(() => {
    load();
    const id = setInterval(() => { if (!document.hidden) load(); setNow(Date.now()); }, POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      if (sel) setSel(null); else onLeave();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [sel, onLeave]);

  const act = useCallback((body, ok) => new Promise((resolve) => {
    if (busy) return resolve(false);
    setBusy(true);
    setErr('');
    setNote('');
    run(async () => {
      try {
        const { data } = await api.post('/snow/market', body);
        setGs(data);
        setMk(data.market);
        const msg = typeof ok === 'function' ? ok(data) : ok;
        if (msg) setNote(msg);
        if (data.owed) setNote((n) => `${n ? `${n} ` : ''}Μέρισμα: +${fmtSnow(data.owed)}.`);
        if (data.pend) setNote((n) => `${n ? `${n} ` : ''}Εκκαθάριση πτωχεύσεων: +${fmtSnow(data.pend.snow)} χιόνι, ${data.pend.net >= 0 ? '+' : '-'}${fmtSnow(Math.abs(data.pend.net))} στον πίνακα.`);
        sfx(body.action === 'gift' ? 'jingle' : 'thunk', sound); // sleigh bells for a gift, a ticker's knock for a trade
        resolve(true);
      } catch (e) {
        setErr(formatApiError(e, 'Η εντολή δεν πέρασε.'));
        if (e?.response?.data?.balance != null) setGs(e.response.data);
        resolve(false);
      }
      setBusy(false);
    });
  }), [busy, run, setGs, sound]);

  const stocks = mk?.stocks || [];
  const bySym = useMemo(() => Object.fromEntries(stocks.map((s) => [s.t, s])), [stocks]);
  const balance = gs?.balance ?? mk?.balance ?? 0;
  const myValue = (mk?.mine?.h || []).reduce((a, x) => a + x.v, 0) + (mk?.mine?.follow?.value || 0);
  const closed = mk?.closed;
  // ΕΣΠΑ (the admin's seat): its own box on the side, and the last hour's move in the tape and the flash (the badge says the name)
  const espa = (mk?.feed || []).filter((f) => f.name === 'ΕΣΠΑ').slice(0, 5);
  const espaNow = !closed && espa[0] && mk.now - espa[0].ms < 3600e3 ? feedLine({ ...espa[0], name: '' }).trim() : null;
  // Γενικός Δείκτης: 1000 x the geometric mean of the clan and city companies against their opening
  const idx = useMemo(() => {
    const base = stocks.filter((s) => s.kind !== 'co');
    if (!base.length) return null;
    const g = Math.exp(base.reduce((a, s) => a + Math.log(s.p / s.open), 0) / base.length);
    return { v: 1000 * g, chg: base.reduce((a, s) => a + s.chg, 0) / base.length };
  }, [stocks]);
  const hits = 1999 + stocks.reduce((a, s) => a + s.gifts + s.holders, 0) + (mk?.board?.length || 0);

  return createPortal(
    <div className={css.floor} lang="el" role="dialog" aria-modal="true" aria-label="Το Χρηματιστήριο του Αγίου Κάιν">
      <div className={css.page}>
        <header className={css.mast}>
          <button type="button" className={`${css.bevel} ${css.back}`} onClick={sel ? () => setSel(null) : onLeave} aria-label={sel ? 'Πίσω στο ταμπλό' : 'Πίσω στο χιόνι'}>
            <span className="material-symbols-outlined" aria-hidden="true">arrow_back</span>Έξοδος
          </button>
          <div className={css.logo}>
            <h1 className={css.word}>Χρηματιστήριο του Αγίου Κάιν</h1>
            <p className={css.slogan}>Το πρώτο ηλεκτρονικό χρηματιστήριο δώρων της Αθήνας</p>
          </div>
          {idx && (
            <div className={css.index} aria-label="Γενικός Δείκτης">
              <span>Γενικός Δείκτης</span>
              <b>{price(idx.v)}</b>
              <i className={tone(idx.chg)}>{idx.chg >= 0 ? '▲' : '▼'} {pct(idx.chg)}</i>
            </div>
          )}
        </header>
        <div className={css.datebar}>
          <span>{DATE.format(now)}</span>
          <span>{!mk ? '' : closed ? 'Η αγορά έκλεισε. Τα δώρα μοιράστηκαν.' : <>Ο Άγιος Κάιν μοιράζει τα δώρα σε <b>{left(mk.close_ms - now)}</b></>}</span>
        </div>
        {stocks.length > 0 && <Tape stocks={stocks} espa={espaNow} />}

        {!mk ? <p className={css.loading}>{err || 'Φόρτωση σελίδας… Παρακαλούμε περιμένετε.'}</p> : (
          <>
            <nav className={css.menu} role="tablist">
              {PANES.map(([id, label]) => (
                <button key={id} type="button" role="tab" aria-selected={pane === id} className={`${css.bevel} ${pane === id ? css.on : ''}`} onClick={() => { setPane(id); setSel(null); }}>
                  {label}{id === 'gifts' && !mk.delivered && <em className={css.isNew}>ΝΕΟ!</em>}
                </button>
              ))}
            </nav>
            {mk.news?.[0] && <p className={css.flash}><b className={css.blink}>ΕΚΤΑΚΤΟ</b>{mk.news[0].text}</p>}
            {espaNow && <p className={css.flash}><b className={css.espa}>ΕΣΠΑ</b>{espaNow}</p>}
            {(err || note) && <p className={err ? css.err : css.note} role="status">{err || note}</p>}
            <div className={css.cols}>
              <main className={css.main}>
                {pane === 'board' && <Board mk={mk} sel={sel} setSel={setSel} act={act} busy={busy} balance={balance} bySym={bySym} />}
                {pane === 'mine' && <Mine mk={mk} act={act} busy={busy} balance={balance} />}
                {pane === 'gifts' && <Gifts mk={mk} act={act} busy={busy} balance={balance} bySym={bySym} />}
                {pane === 'players' && <Players mk={mk} act={act} busy={busy} balance={balance} />}
              </main>
              <aside className={css.side}>
                <Box title="Ο λογαριασμός μου">
                  <dl className={css.acct}>
                    <div><dt>Χιόνι</dt><dd>{fmtSnow(balance)}</dd></div>
                    <div><dt>Μετοχές</dt><dd>{fmtSnow(myValue)}</dd></div>
                    <div><dt>Κέρδη/Ζημιές</dt><dd className={tone(mk.mine.net)}>{fmtSnow(mk.mine.net)}</dd></div>
                  </dl>
                </Box>
                <Feed title="Κινήσεις ΕΣΠΑ" feed={espa} times />
                <Feed title="Τελευταίες κινήσεις" feed={mk.feed} />
              </aside>
            </div>
          </>
        )}
        <footer className={css.foot}>
          <p>Χρηματιστήριο του Αγίου Κάιν. Βέλτιστη προβολή σε 800x600.</p>
          <p className={css.counter}>Επισκέψεις <span>{String(hits).padStart(6, '0')}</span></p>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

// a portal box with its blue header strip
function Box({ title, children, className = '' }) {
  return (
    <section className={`${css.box} ${className}`}>
      <h2 className={css.boxHead}>{title}</h2>
      <div className={css.boxBody}>{children}</div>
    </section>
  );
}

function Tape({ stocks, espa }) {
  const items = stocks.map((s) => (
    <span key={s.t} className={css.tapeItem}>
      <b>{s.t}</b> {price(s.p)} <i className={tone(s.chg)}>{s.chg >= 0 ? '▲' : '▼'} {pct(s.chg)}</i>
    </span>
  ));
  if (espa) items.unshift(<span key="espa" className={css.tapeItem}><em className={css.espa}>ΕΣΠΑ</em> {espa}</span>);
  return (
    <div className={css.tape} aria-hidden="true">
      <div className={css.tapeRun} style={{ '--n': stocks.length }}>{items}{items}</div>
    </div>
  );
}

// ── Ταμπλό: the LED board; a row opens its trading ticket ──
function Board({ mk, sel, setSel, act, busy, balance, bySym }) {
  const st = sel ? bySym[sel] : null;
  const groups = [['clan', 'Εταιρείες των φατριών'], ['gen', 'Εταιρείες της πόλης'], ['co', 'Εταιρείες παικτών']]
    .map(([k, title]) => [title, mk.stocks.filter((s) => s.kind === k)]).filter(([, list]) => list.length);
  const rows = (list) => list.map((s) => (
    <li key={s.t}>
      <button type="button" className={`${css.row} ${sel === s.t ? css.rowOn : ''}`} onClick={() => setSel(sel === s.t ? null : s.t)} aria-expanded={sel === s.t}>
        <span className={css.sym}>{s.t}</span>
        <span className={css.coName}>
          {s.risk > 0.5 && <em className={css.danger}>ΚΙΝΔΥΝΟΣ</em>}{s.espa && <em className={css.espa} title="Χρηματοδοτείται από το ΕΣΠΑ">ΕΣΠΑ</em>}{s.name}
          {(s.kind === 'co' || s.busts > 0) && <small>{s.kind === 'co' ? `από ${s.founder_name}` : ''}{s.kind === 'co' && s.busts ? ', ' : ''}{s.busts ? `πτώχευσε ${s.busts === 1 ? 'μία φορά' : `${s.busts} φορές`}` : ''}</small>}
        </span>
        <Spark pts={s.m} up={s.chg >= 0} />
        <span className={css.px}>{price(s.p)}</span>
        <span className={`${css.chg} ${tone(s.chg)}`}>{pct(s.chg)}</span>
      </button>
      {sel === s.t && <Ticket mk={mk} st={st} act={act} busy={busy} balance={balance} />}
    </li>
  ));
  return (
    <>
      {groups.map(([title, list]) => (
        <Box key={title} title={title}>
          <div className={css.thead} aria-hidden="true"><span>Σύμβ.</span><span>Εταιρεία</span><span className={css.thSpark}>Ημέρα</span><span>Τιμή</span><span>Μεταβ.</span></div>
          <ul className={css.rows}>{rows(list)}</ul>
        </Box>
      ))}
      <p className={css.small}>Πάτησε μια μετοχή για γράφημα, συναλλαγή, ομόλογα και ασφάλεια. Τιμές σε χιόνι ανά μετοχή, με καθυστέρηση έως 1 λεπτό. Κάθε αγορά και πώληση γίνεται στην τιμή του ταμπλό, όσο μεγάλη κι αν είναι. Η ΑΑΔΕ κρατάει {Math.round(mk.spread * 100)}% από κάθε συναλλαγή. Στα {mk.bust_p} μια εταιρεία πτωχεύει.</p>
    </>
  );
}

function Ticket({ mk, st, act, busy, balance }) {
  const own = mk.mine.h.find((x) => x.t === st.t);
  const [amt, setAmt] = useState(() => Math.max(mk.min_trade, Math.floor(balance * 0.1)));
  const qty = quoteBuy(mk, st, amt);
  const trading = mk.open;
  const day = st.h.map(([, p]) => p);
  return (
    <div className={css.ticket}>
      <div className={css.applet}>
        <span className={css.appletLabel}>{st.t} ενδοσυνεδρίαση</span>
        <Spark pts={st.m} up={st.chg >= 0} w={320} h={90} className={css.appletLine} />
        {day.length > 2 && <><span className={css.appletLabel}>{st.t} από το άνοιγμα</span><Spark pts={day} up={st.all >= 0} w={320} h={44} className={css.appletLine} /></>}
      </div>
        <dl className={css.range}><div><dt>24 ώρες</dt><dd className={tone(st.chg)}>{pct(st.chg)}</dd></div><div><dt>Από το άνοιγμα</dt><dd className={tone(st.all)}>{pct(st.all)}</dd></div><div><dt>Υψηλό</dt><dd>{price(st.hi)}</dd></div><div><dt>Χαμηλό</dt><dd>{price(st.lo)}</dd></div></dl>
      {st.why.length > 0 && (
        <ul className={css.why} aria-label="Τι κινεί τη μετοχή">
          <li className={css.whyHead}>Τι την κινεί:</li>
          {st.why.map((w) => <li key={w.k} className={w.up ? css.up : css.down}>{w.up ? '▲' : '▼'} {w.label}</li>)}
        </ul>
      )}
      <p className={css.products}>Πουλάει: {st.products.join(', ')}. {st.gifts} δώρα πουλήθηκαν, {st.holders} μέτοχοι.</p>
      {trading ? (
        <div className={css.trade}>
          <label className={css.amt}>
            Ποσό σε χιόνι
            <input type="number" min={mk.min_trade} max={Math.floor(balance)} value={amt} onChange={(e) => setAmt(Math.floor(Number(e.target.value) || 0))} />
            <small className={css.amtWords}>{fmtSnow(amt)} χιόνι</small>
          </label>
          <div className={css.presets}>
            {[[0.01, '1%'], [0.1, '10%'], [0.25, '25%'], [0.5, '50%'], [1, 'Όλο']].map(([k, l]) => (
              <button key={l} type="button" className={css.bevel} onClick={() => setAmt(Math.max(mk.min_trade, Math.floor(balance * k)))}>{l}</button>
            ))}
          </div>
          <p className={css.quote}>Περίπου {fmtSnow(qty)} μετοχές, αφού η ΑΑΔΕ κρατήσει {Math.round(mk.spread * 100)}%.</p>
          <div className={css.actions}>
            <button type="button" className={`${css.bevel} ${css.buy}`} disabled={busy || amt < mk.min_trade || amt > balance}
              onClick={() => act({ action: 'buy', t: st.t, snow: amt }, (d) => `Αγόρασες ${fmtSnow(d.fill.qty)} ${st.t} για ${fmtSnow(d.fill.snow)}.`)}>
              Αγορά
            </button>
            {own && (
              <>
                <button type="button" className={`${css.bevel} ${css.sell}`} disabled={busy} onClick={() => act({ action: 'sell', t: st.t, qty: own.q / 2 }, (d) => saleNote(d.fill))}>Πούλα τα μισά</button>
                <button type="button" className={`${css.bevel} ${css.sell}`} disabled={busy} onClick={() => act({ action: 'sell', t: st.t, qty: 'all' }, (d) => saleNote(d.fill))}>Πούλα όλα</button>
              </>
            )}
          </div>
          {own && <p className={css.quote}>Έχεις {fmtSnow(own.q)} μετοχές, αξίας {fmtSnow(own.v)} (αγορά {fmtSnow(own.basis)})</p>}
          <BondInsure mk={mk} st={st} act={act} busy={busy} balance={balance} amt={amt} />
        </div>
      ) : <p className={css.quote}>Η αγορά έκλεισε.</p>}
    </div>
  );
}
// Ομόλογο and Ασφάλεια for one company, under its trading ticket.
function BondInsure({ mk, st, act, busy, balance, amt }) {
  const mine = mk.mine;
  const insured = mine.ins.find((x) => x.t === st.t);
  const cover = (mine.h.find((x) => x.t === st.t)?.v || 0) + mine.bonds.filter((b) => b.t === st.t).reduce((a, b) => a + b.amt, 0);
  const premium = cover * st.ins_rate;
  return (
    <div className={css.extras}>
      <div className={css.extra}>
        <h3>Ομόλογο {st.t}</h3>
        <p>Δανείζεις την εταιρεία με <b>{rate(st.bond_rate)} τη μέρα</b> ως τα Χριστούγεννα (η ΑΑΔΕ κρατάει {Math.round(mk.spread * 100)}% όταν το αγοράζεις και {Math.round(mk.spread * 100)}% όταν πληρώνεται). Αν πτωχεύσει, παίρνεις πίσω το {Math.round(mk.recovery * 100)}%.{st.risk > 0 ? ' Όσο πιο κοντά στην πτώχευση, τόσο πιο ψηλός ο τόκος.' : ''}</p>
        <button type="button" className={css.bevel} disabled={busy || amt < mk.min_trade || amt > balance}
          onClick={() => act({ action: 'bond', t: st.t, snow: amt }, (d) => `Αγόρασες ομόλογο ${st.t}: ${fmtSnow(d.bond.amt)} με ${rate(d.bond.rate)} τη μέρα.`)}>
          Ομόλογο για {fmtSnow(amt)}
        </button>
      </div>
      <div className={css.extra}>
        <h3>Ασφάλεια πτώχευσης</h3>
        {insured ? <p>Η ασφάλειά σου καλύπτει {fmtSnow(insured.cover)} ως τα Χριστούγεννα.</p> : cover > 0 ? (
          <>
            <p>Ασφαλίζεις ό,τι έχεις στην {st.t} ({fmtSnow(cover)}): αν πτωχεύσει, σου το πληρώνουν. Ασφάλιστρο <b>{fmtSnow(premium)}</b> ({rate(st.ins_rate)}, μαζί με την ΑΑΔΕ).</p>
            <button type="button" className={css.bevel} disabled={busy || premium > balance}
              onClick={() => act({ action: 'insure', t: st.t }, (d) => `Ασφαλίστηκες για ${fmtSnow(d.insure.cover)}. Ασφάλιστρο ${fmtSnow(d.insure.premium)}.`)}>
              Ασφάλισε
            </button>
          </>
        ) : <p>Αγόρασε μετοχές ή ομόλογο της {st.t} για να ασφαλίσεις τη θέση σου.</p>}
      </div>
    </div>
  );
}

const saleNote = (f) => `Πούλησες για ${fmtSnow(f.snow)}: ${f.net >= 0 ? 'κέρδος' : 'ζημιά'} ${fmtSnow(Math.abs(f.net))}, στον πίνακα.`;

const HM = new Intl.DateTimeFormat('el-GR', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
function Feed({ title, feed, times }) {
  if (!feed?.length) return null;
  return (
    <Box title={title} className={css.feed}>
      <ul>{feed.slice(0, 12).map((f, i) => <li key={`${f.ms}-${i}`}>{feedLine(f)}{times && <small> ({HM.format(f.ms)})</small>}</li>)}</ul>
    </Box>
  );
}

// ── Χαρτοφυλάκιο: what you hold, your follow account, founding a company ──
function Mine({ mk, act, busy, balance }) {
  const m = mk.mine;
  return (
    <>
      {(m.owed > 0 || m.pend.n > 0) && (
        <button type="button" className={`${css.bevel} ${css.claim}`} disabled={busy} onClick={() => act({ action: 'claim' })}>
          {m.pend.n > 0 ? `Εκκαθάριση: ${fmtSnow(m.owed + m.pend.snow)} χιόνι, ${m.pend.net >= 0 ? '+' : '-'}${fmtSnow(Math.abs(m.pend.net))} στον πίνακα` : `Πάρε τα μερίσματά σου: ${fmtSnow(m.owed)}`}
        </button>
      )}
      {m.pend.n > 0 && <p className={css.flash}><b className={css.blink}>ΠΤΩΧΕΥΣΗ</b>Μια εταιρεία σου πτώχευσε. Πάτα την εκκαθάριση για να δεις τι σώθηκε.</p>}
      <Box title="Οι μετοχές σου">
      {m.h.length ? (
        <table className={css.table}>
          <thead><tr><th>Μετοχή</th><th>Αξία</th><th>Κέρδος</th><th /></tr></thead>
          <tbody>
            {m.h.map((x) => (
              <tr key={x.t}>
                <td><b>{x.t}</b></td>
                <td>{fmtSnow(x.v)}</td>
                <td className={tone(x.sell - x.basis)}>{fmtSnow(x.sell - x.basis)}</td>
                <td>{mk.open && <button type="button" className={`${css.bevel} ${css.mini}`} disabled={busy} onClick={() => act({ action: 'sell', t: x.t, qty: 'all' }, (d) => saleNote(d.fill))}>Πούλα</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className={css.empty}>Δεν έχεις μετοχές ακόμα. Διάλεξε μια εταιρεία στο Ταμπλό.</p>}
      <p className={css.small}>Το «Κέρδος» είναι ό,τι θα έπαιρνες αν πουλούσες τώρα, μείον ό,τι πλήρωσες. Κέρδη και ζημιές από πωλήσεις μετράνε στον πίνακα του χιονιού. Ό,τι έχεις στις 25/12 πουλιέται αυτόματα.</p>
      <p className={css.small}>Σύνολο κερδών και ζημιών στην αγορά: <b className={tone(m.net)}>{fmtSnow(m.net)}</b></p>
      </Box>
      {(m.bonds.length > 0 || m.ins.length > 0) && (
        <Box title="Ομόλογα και ασφάλειες">
          {m.bonds.length > 0 && (
            <table className={css.table}>
              <thead><tr><th>Ομόλογο</th><th>Ποσό</th><th>Τόκος</th><th /></tr></thead>
              <tbody>
                {m.bonds.map((b) => (
                  <tr key={b.id}>
                    <td><b>{b.t}</b><small className={css.tops}>{rate(b.rate)} τη μέρα</small></td>
                    <td>{fmtSnow(b.amt)}</td>
                    <td className={css.up}>+{fmtSnow(b.interest)}</td>
                    <td>{mk.open && <button type="button" className={`${css.bevel} ${css.mini}`} disabled={busy} onClick={() => act({ action: 'redeem', id: b.id }, (d) => `Πήρες ${fmtSnow(d.redeem.snow)} (η ΑΑΔΕ κράτησε το ${Math.round(mk.spread * 100)}%).`)}>Εξόφληση τώρα</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {m.ins.map((x) => <p key={x.t} className={css.small}>Ασφάλεια πτώχευσης {x.t}: κάλυψη {fmtSnow(x.cover)} ως τα Χριστούγεννα.</p>)}
          <p className={css.small}>Τα ομόλογα πληρώνονται με τους τόκους στις 25/12, ή όποτε τα εξοφλήσεις. Η ΑΑΔΕ κρατάει {Math.round(mk.spread * 100)}% από ό,τι πληρώνεται.</p>
        </Box>
      )}
      {m.follow && (
        <Box title={`Ακολουθείς: ${m.follow.lead_name}`}>
          <p>Έβαλες {fmtSnow(m.follow.in)}, αξία τώρα <b className={tone(m.follow.value - m.follow.in)}>{fmtSnow(m.follow.value)}</b>.</p>
          {mk.open && <button type="button" className={`${css.bevel} ${css.mini}`} disabled={busy} onClick={() => act({ action: 'unfollow' }, (d) => `Πήρες πίσω ${fmtSnow(d.unfollow.snow)}.`)}>Σταμάτα και πάρε τα πίσω</button>}
        </Box>
      )}
      {mk.open && !mk.has_company && <Found mk={mk} act={act} busy={busy} balance={balance} />}
    </>
  );
}

function Found({ mk, act, busy, balance }) {
  const [f, setF] = useState({ name: '', ticker: '', product: '', stake: mk.found_min });
  const fee = Math.floor(f.stake * mk.found_fee);
  return (
    <Box title="Βγάλε τη δική σου εταιρεία δώρων">
    <form className={css.found} onSubmit={(e) => { e.preventDefault(); act({ action: 'found', ...f, stake: Number(f.stake) }, (d) => `Η εταιρεία σου μπήκε στο ταμπλό ως ${d.founded}.`); }}>
      <p className={css.small}>Βάζεις το αρχικό κεφάλαιο και παίρνεις τις πρώτες μετοχές. Η τιμή ανεβαίνει όταν παίζεις περισσότερο από πριν και πέφτει όταν σταματάς. Κάθε δώρο που πουλάει πληρώνει μέρισμα στους μετόχους (το μισό της τιμής του, έως 5% της αξίας των μετοχών τους).</p>
      <label>Όνομα<input value={f.name} maxLength={28} required onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Τα Ξωτικά της Πλάκας" /></label>
      <label>Σύμβολο<input value={f.ticker} maxLength={5} required pattern="[A-Za-z]{3,5}" onChange={(e) => setF({ ...f, ticker: e.target.value.toUpperCase() })} placeholder="ELF" /></label>
      <label>Τι δώρο φτιάχνει<input value={f.product} maxLength={40} required onChange={(e) => setF({ ...f, product: e.target.value })} placeholder="Ξύλινο καραβάκι" /></label>
      <label>Κεφάλαιο (τουλάχιστον {fmtSnow(mk.found_min)})<input type="number" min={mk.found_min} max={Math.floor(balance)} value={f.stake} onChange={(e) => setF({ ...f, stake: e.target.value })} /></label>
      <p className={css.small}>Η ΑΑΔΕ κρατάει {fmtSnow(fee)} ({Math.round(mk.found_fee * 100)}%) από το κεφάλαιο, όπως από κάθε συναλλαγή.</p>
      <button type="submit" className={`${css.bevel} ${css.buy}`} disabled={busy}>Εισαγωγή στο χρηματιστήριο</button>
    </form>
    </Box>
  );
}

// ── Δώρα: one gift per Touchstone, from any company; Santa Caine brings them at Christmas ──
function Gifts({ mk, act, busy, balance, bySym }) {
  const [open, setOpen] = useState(null);
  const catalog = mk.stocks.flatMap((s) => s.products.map((product) => ({ t: s.t, name: s.name, product })));
  return (
    <section className={css.shop}>
      <h2 className={css.shopHead}>e-shop του Αγίου Κάιν<small>Τι θα πάρεις στους δικούς σου ανθρώπους;</small></h2>
      <p className={css.catSub}>
        {mk.delivered
          ? `Ο Άγιος Κάιν τα έφερε. Το χιόνι σου τρέχει +${Math.round(mk.gift_bonus * 100)}% μέχρι το τέλος της χρονιάς.`
          : `Κάθε δώρο κοστίζει ${fmtSnow(mk.gift_cost)} (4 ώρες από το χιόνι σου και το 5% της ΑΑΔΕ). Τα Χριστούγεννα ανεβάζει το χιόνι σου +${Math.round(mk.gift_pct * 100)}%, ή +${Math.round(mk.wish_pct * 100)}% αν είναι αυτό που ήθελαν.`}
      </p>
      <ul className={css.tags}>
        {mk.touchstones.map((ts) => (
          <li key={ts.i} className={`${css.tag} ${ts.gift ? css.wrapped : ''}`}>
            {!ts.gift && <span className={css.burst} aria-hidden="true">ΕΥΧΗ!</span>}
            <h3>{ts.name}</h3>
            {ts.gift ? (
              <p>
                <span className="material-symbols-outlined" aria-hidden="true">featured_seasonal_and_gifts</span>
                {ts.gift.product} <small>({ts.gift.t})</small>
                <br /><small>{ts.gift.wished ? 'Αυτό ακριβώς ήθελε!' : 'Δεν ήταν στη λίστα, αλλά θα το εκτιμήσει.'} {mk.delivered ? 'Παραδόθηκε.' : 'Περιμένει τα Χριστούγεννα.'}</small>
              </p>
            ) : (
              <>
                <p>Θέλει: <b>{ts.wish.product}</b> <small>από {bySym[ts.wish.t]?.name || ts.wish.t}</small></p>
                <p className={css.price}>Τιμή: {fmtSnow(mk.gift_cost)} χιόνι</p>
                {mk.open && (
                  <div className={css.tagActions}>
                    <button type="button" className={`${css.bevel} ${css.wish}`} disabled={busy || balance < mk.gift_cost}
                      onClick={() => act({ action: 'gift', i: ts.i, t: ts.wish.t, product: ts.wish.product }, 'Τυλίχτηκε. Ο Άγιος Κάιν θα το φέρει.')}>
                      Αγόρασέ το
                    </button>
                    <button type="button" className={`${css.bevel} ${css.mini}`} onClick={() => setOpen(open === ts.i ? null : ts.i)} aria-expanded={open === ts.i}>Κάτι άλλο</button>
                  </div>
                )}
                {open === ts.i && (
                  <ul className={css.shelf}>
                    {catalog.map((c) => (
                      <li key={`${c.t}-${c.product}`}>
                        <button type="button" disabled={busy || balance < mk.gift_cost}
                          onClick={() => act({ action: 'gift', i: ts.i, t: c.t, product: c.product }, 'Τυλίχτηκε. Ο Άγιος Κάιν θα το φέρει.').then((ok) => ok && setOpen(null))}>
                          {c.product} <small>{c.name}</small>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      <p className={css.catSub}>Κάθε δώρο είναι πώληση για την εταιρεία: η μετοχή της ανεβαίνει και οι μέτοχοι παίρνουν μέρισμα (έως 5% της αξίας των μετοχών τους).</p>
    </section>
  );
}

// ── Παίκτες: everybody's portfolio; follow one with some of your snow ──
function Players({ mk, act, busy, balance }) {
  const [amt, setAmt] = useState(() => Math.max(mk.min_trade, Math.floor(balance * 0.1)));
  const following = mk.mine.follow;
  return (
    <Box title="Ακολούθησε ένα χαρτοφυλάκιο">
      <p className={css.small}>Βάζεις χιόνι σε έναν λογαριασμό που αντιγράφει το χαρτοφυλάκιο ενός παίκτη: κάθε φορά που αγοράζει ή πουλάει, ο λογαριασμός σου κάνει το ίδιο, στο δικό σου μέγεθος. Τον κλείνεις όποτε θες.</p>
      {mk.open && !following && (
        <div className={css.trade}>
          <label className={css.amt}>Πόσο χιόνι βάζεις<input type="number" min={mk.min_trade} max={Math.floor(balance)} value={amt} onChange={(e) => setAmt(Math.floor(Number(e.target.value) || 0))} />
            <small className={css.amtWords}>{fmtSnow(amt)} χιόνι</small></label>
          <div className={css.presets}>
            {[[0.05, '5%'], [0.1, '10%'], [0.25, '25%'], [0.5, '50%']].map(([k, l]) => <button key={l} type="button" className={css.bevel} onClick={() => setAmt(Math.max(mk.min_trade, Math.floor(balance * k)))}>{l}</button>)}
          </div>
        </div>
      )}
      <table className={css.table}>
        <thead><tr><th>Παίκτης</th><th>Χαρτοφυλάκιο</th><th>Απόδοση</th><th /></tr></thead>
        <tbody>
          {mk.board.map((p) => (
            <tr key={p.id} className={p.me ? css.meRow : ''}>
              <td>
                <b>{p.name || 'Εσύ'}</b>
                <small className={css.tops}>{p.top.map((x) => x.t).join(' ')}{p.followers ? `, ${p.followers} ακόλουθοι` : ''}</small>
              </td>
              <td>{fmtSnow(p.value)}</td>
              <td className={tone(p.ret)}>{pct(p.ret)}</td>
              <td>
                {mk.open && !p.me && !following && p.value > 0 && (
                  <button type="button" className={`${css.bevel} ${css.mini}`} disabled={busy || amt < mk.min_trade || amt > balance}
                    onClick={() => act({ action: 'follow', lead: p.id, snow: amt }, `Ακολουθείς το χαρτοφυλάκιο: ${p.name}.`)}>
                    Ακολούθα
                  </button>
                )}
                {following && following.lead === p.id && <small>ακολουθείς</small>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!mk.board.length && <p className={css.empty}>Κανείς δεν έχει αγοράσει ακόμα. Κάνε την πρώτη αγορά στο Ταμπλό.</p>}
    </Box>
  );
}
