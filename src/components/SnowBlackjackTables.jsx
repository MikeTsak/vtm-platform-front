// Mike's Casino: blackjack at shared tables (back/services/snowBlackjack.js,
// routes/snow.js /api/snow/bj). Up to five players, each with their own hand,
// against one dealer hand. The table lives on the server; this polls it while
// open and sends your moves, as SnowPoker.jsx does. Handro deals and reacts
// through the casino's act(clip, line).
import React, { useEffect, useRef, useState } from 'react';
import api, { formatApiError } from '../core/api';
import { fmtSnow } from './snowArt';
import { sfx } from './snowSynth';
import css from '../styles/SnowCasino.module.css';

const POLL_MS = 1200;
const SAY = {
  deal: ['Μοιράζω. Όλοι παίζετε με τη μπάνκα, όχι μεταξύ σας.', 'Νέος γύρος. Τα στοιχήματα κλείσανε.', 'Ένα για σένα, ένα για σένα, ένα για μένα.'],
  turn: ['Σειρά σου.', 'Κάρτα ή μένεις; Το τραπέζι περιμένει.', 'Σκέψου γρήγορα. Το ρολόι δεν σκέφτεται.'],
  insure: ['Άσος. Θέλει κανείς ασφάλεια;'],
  won: ['Η μπάνκα πληρώνει. Αυτή τη φορά.', 'Ωραίο χέρι. Μην το συνηθίσεις.'],
  lost: ['Η μπάνκα τα παίρνει. Έτσι είναι το παιχνίδι.', 'Την επόμενη φορά. Ίσως.'],
  bet: ['Ποντάρετε. Η μοιρασιά δεν περιμένει για πάντα.'],
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const SLIDER = 1000;
const logTo = (t, lo, hi) => (hi <= lo ? hi : Math.floor(lo * (hi / lo) ** (t / SLIDER)));
const logFrom = (v, lo, hi) => (hi <= lo ? SLIDER : Math.round((Math.log(v / lo) / Math.log(hi / lo)) * SLIDER));

export default function SnowBlackjackTables({ setGs, live, act, sound, Card, onSolo }) {
  const [lobby, setLobby] = useState(null);
  const [tableId, setTableId] = useState(null);
  const [t, setT] = useState(null);
  const [buy, setBuy] = useState(0);
  const [bet, setBet] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [clock, setClock] = useState(Date.now());
  const seen = useRef({ round: 0, result: 0, turn: false, insure: 0 });
  const skew = useRef(0);

  const loadLobby = () => api.get('/snow/bj').then(({ data }) => {
    setLobby(data);
    if (data.at) setTableId(data.at);
  }).catch((e) => setErr(formatApiError(e, 'Τα τραπέζια είναι κλειστά.')));
  useEffect(() => { loadLobby(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once

  // Handro follows the table: the deal, insurance, your turn, the result
  const follow = (v) => {
    skew.current = v.now - Date.now();
    const h = v.hand;
    const s = seen.current;
    const mine = v.me >= 0 ? v.seats[v.me] : null;
    if (h && h.no !== s.round) {
      const joined = s.round === 0;
      s.round = h.no;
      if (!joined && !h.result) act('deal', mine?.in_hand ? pick(SAY.deal) : undefined);
    }
    if (h && !h.result && h.phase === 'insure' && s.insure !== h.no && mine?.in_hand) { s.insure = h.no; act(null, pick(SAY.insure)); }
    if (h?.result && s.result !== h.no) {
      s.result = h.no;
      if (mine?.net > 0) { act('pay', pick(SAY.won)); sfx('chime', sound); } else if (mine?.net < 0) act('rake', pick(SAY.lost));
    }
    const myTurn = !!(h && !h.result && h.turn === v.me && v.me >= 0);
    if (myTurn && !s.turn) { act(null, pick(SAY.turn)); sfx('chip', sound); }
    s.turn = myTurn;
  };

  useEffect(() => {
    if (!tableId) return undefined;
    let alive = true;
    let timer;
    const poll = async () => {
      try {
        const { data } = await api.get(`/snow/bj/${tableId}`);
        if (!alive) return;
        setT(data);
        follow(data);
      } catch (e) {
        if (!alive) return;
        if (e?.response?.status === 404) { setTableId(null); setT(null); loadLobby(); return; }
      }
      timer = setTimeout(poll, POLL_MS);
    };
    poll();
    const tick = setInterval(() => setClock(Date.now()), 250);
    return () => { alive = false; clearTimeout(timer); clearInterval(tick); };
  }, [tableId]); // eslint-disable-line react-hooks/exhaustive-deps -- follow/act are stable enough per table

  const send = async (body) => {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      const { data } = await api.post(`/snow/bj/${tableId}`, body);
      if (data.helpers) setGs(data);
      if (data.table) { setT(data.table); follow(data.table); }
      if (data.left) {
        act(data.left.net >= 0 ? 'tip' : 'talk', data.left.net >= 0 ? 'Φεύγεις με κέρδος. Σπάνιο θέαμα.' : 'Θα σε ξαναδούμε. Όλοι ξαναγυρνούν.');
        setTableId(null); setT(null); loadLobby();
      }
    } catch (e) {
      const d = e?.response?.data;
      if (d?.table) setT(d.table);
      if (d?.helpers) setGs(d);
      setErr(formatApiError(e, 'Το τραπέζι δεν απάντησε.'));
    } finally { setBusy(false); }
  };

  const have = Math.floor(live);
  const modes = (
    <div className={css.machines}>
      <button type="button" onClick={onSolo}>Μόνος με τη μπάνκα</button>
      <button type="button" className={css.on}>Τραπέζια</button>
    </div>
  );

  // ── the lobby
  if (!t) {
    return (
      <div className={css.pokerLobby}>
        {modes}
        <p className={css.note}>Κάθεσαι με άλλους παίκτες. Ο καθένας παίζει το δικό του χέρι με τη μπάνκα, με μάρκες που αγοράζεις όταν κάθεσαι και γυρίζουν στο χιόνι σου όταν σηκωθείς.</p>
        {lobby?.elsewhere && <small className={css.warn}>Κάθεσαι ήδη σε άλλο τραπέζι. Σήκω από εκεί πρώτα.</small>}
        {!lobby ? <p className={css.note}>{err || 'Ο Handro στρώνει τα τραπέζια...'}</p> : lobby.tables.map((x) => {
          const min = x.min * lobby.min_buyin;
          const can = have >= min;
          return (
            <div key={x.id} className={css.pokerRoom}>
              <b>{x.name}</b>
              <small>Ελάχιστο ποντάρισμα {fmtSnow(x.min)} · {x.players}/{lobby.seats} παίκτες</small>
              <span className={css.roomGo}>
                <button type="button" className={css.watchBtn} disabled={busy} onClick={() => { setTableId(x.id); setBuy(Math.max(min, Math.min(have, x.min * 50))); }}>
                  <span className="material-symbols-outlined">visibility</span>Δες
                </button>
                <button type="button" disabled={!can || busy} onClick={() => { setTableId(x.id); setBuy(Math.max(min, Math.min(have, x.min * 50))); }}>
                  {can ? 'Κάθισε' : `Χρειάζεσαι ${fmtSnow(min)}`}
                </button>
              </span>
            </div>
          );
        })}
        {err && lobby && <small className={css.warn}>{err}</small>}
      </div>
    );
  }

  const h = t.hand;
  const me = t.me;
  const seated = me >= 0;
  const o = t.options;
  const left = h && !h.result && h.deadline_ms ? Math.max(0, h.deadline_ms - (clock + skew.current)) : 0;
  const betLeft = !h && t.bet_until ? Math.max(0, t.bet_until - (clock + skew.current)) : 0;
  const minBuy = t.min_buyin;
  const myStack = seated ? t.seats[me].stack : 0;
  const betNow = o?.bet ? Math.min(o.bet.max, Math.max(o.bet.min, bet || o.bet.min)) : 0;
  const inRound = seated && h && !h.result && t.seats[me].in_hand;

  return (
    <div className={`${css.poker} ${css.bjm}`}>
      <div className={css.pokerHead}>
        <b>{t.name}</b>
        <small>Ελάχιστο ποντάρισμα {fmtSnow(t.min)}{h ? ` · Γύρος #${h.no}` : ''}</small>
        {seated
          ? <button type="button" disabled={busy || inRound} onClick={() => send({ action: 'leave' })}><span className="material-symbols-outlined">logout</span>Σήκω</button>
          : <button type="button" onClick={() => { setTableId(null); setT(null); loadLobby(); }}><span className="material-symbols-outlined">arrow_back</span>Τραπέζια</button>}
      </div>

      <div className={css.bjmFelt}>
        <div className={css.hand}>
          <b>Η μπάνκα{h?.result ? ` · ${h.dbj ? 'Blackjack' : h.dv}` : ''}</b>
          <div className={css.cards}>
            {h ? <>{h.d.map((c, i) => <Card key={`d${h.no}${i}`} c={c} i={i} />)}{!h.result && <Card c={0} hidden i={1} />}</> : <span className={css.empty}>{betLeft ? `Η μοιρασιά σε ${Math.ceil(betLeft / 1000)}″` : 'Ποντάρετε για να ξεκινήσει ο γύρος'}</span>}
          </div>
        </div>
        <div className={css.feltText}><span>BLACKJACK ΠΛΗΡΩΝΕΙ 3 ΠΡΟΣ 2</span><small>Η μπάνκα σταματά στο 17 · Η ασφάλεια πληρώνει 2 προς 1</small></div>
        <div className={css.bjmSeats}>
          {t.seats.map((s, i) => {
            if (!s) {
              return (
                <div key={i} className={`${css.bjmSeat} ${css.bjmEmpty}`}>
                  {!seated && have >= minBuy && <button type="button" disabled={busy} onClick={() => send({ action: 'sit', seat: i, buy_in: Math.min(have, Math.max(minBuy, buy)) })}>Κάθισε εδώ</button>}
                </div>
              );
            }
            const turn = h && !h.result && h.turn === i;
            return (
              <div key={i} className={`${css.bjmSeat} ${turn ? css.seatTurn : ''} ${s.me ? css.seatMe : ''} ${s.net > 0 ? css.seatWon : ''} ${s.out ? css.seatFold : ''}`}>
                {s.hands && s.hands.map((x, k) => (
                  <div key={k} className={`${css.bjmHand} ${turn && s.at === k && s.hands.length > 1 ? css.handOn : ''}`}>
                    <div className={css.cards}>{x.c.map((c, j) => <Card key={`${h?.no}${i}${k}${j}`} c={c} i={j} />)}</div>
                    <small>{x.pv}{x.dbl ? ' · διπλό' : ''}{x.x != null ? (x.x > 1 ? ' · κερδίζει' : x.x === 1 ? ' · ισοπαλία' : ' · χάνει') : ''}</small>
                  </div>
                ))}
                <b className={css.seatName}>{s.name}</b>
                <small>{fmtSnow(s.stack)}{s.out ? ' · έξω' : ''}</small>
                {s.bet > 0 && <span className={css.seatBet}>{fmtSnow(s.bet)}</span>}
                {s.ins > 0 && <small className={css.insNote}>ασφάλεια {fmtSnow(s.ins)}</small>}
                {s.net != null && h?.result && <small className={s.net > 0 ? css.winText : s.net < 0 ? css.loseText : ''}>{s.net > 0 ? '+' : s.net < 0 ? '-' : ''}{fmtSnow(Math.abs(s.net))}</small>}
                {turn && <span className={css.timer} style={{ width: `${(left / 20000) * 100}%` }} />}
              </div>
            );
          })}
        </div>
      </div>

      {!seated && <p className={css.watching}><span className="material-symbols-outlined">visibility</span>Παρακολουθείς τον γύρο.{have < minBuy ? ` Για να κάτσεις χρειάζεσαι ${fmtSnow(minBuy)}.` : ''}</p>}
      {!seated && have >= minBuy && (
        <div className={css.pokerBuy}>
          <label htmlFor="bj-buy">Μάρκες <b>{fmtSnow(Math.min(have, Math.max(minBuy, buy)))}</b> <small>από {fmtSnow(live)}</small></label>
          <input id="bj-buy" type="range" min={0} max={SLIDER} className={css.slider} disabled={have < minBuy}
            value={logFrom(Math.min(have, Math.max(minBuy, buy)), minBuy, Math.max(minBuy, have))}
            onChange={(e) => setBuy(logTo(Number(e.target.value), minBuy, Math.max(minBuy, have)))} />
          <small>Διάλεξε θέση. Ελάχιστο {fmtSnow(minBuy)}. Ό,τι μείνει στις μάρκες σου γυρίζει στο χιόνι σου όταν σηκωθείς.</small>
        </div>
      )}

      {seated && o?.bet && (
        <div className={css.pokerActions}>
          <small className={css.myHand}>Ποντάρισμα <b>{fmtSnow(betNow)}</b> από {fmtSnow(myStack)}{betLeft ? ` · μοιρασιά σε ${Math.ceil(betLeft / 1000)}″` : ''}</small>
          <input type="range" min={0} max={SLIDER} className={css.slider} aria-label="Πόσο ποντάρεις"
            value={logFrom(betNow, o.bet.min, o.bet.max)} onChange={(e) => setBet(logTo(Number(e.target.value), o.bet.min, o.bet.max))} />
          <div className={css.go}>
            <button type="button" className={css.quiet} disabled={busy} onClick={() => setBet(o.bet.min)}>Ελάχιστο</button>
            <button type="button" className={css.quiet} disabled={busy} onClick={() => setBet(Math.min(o.bet.max, betNow * 2))}>x2</button>
            <button type="button" disabled={busy} onClick={() => send({ action: 'bet', amount: betNow })}>Πόνταρε</button>
          </div>
        </div>
      )}
      {seated && o?.insure != null && (
        <div className={css.pokerActions}>
          <small className={css.myHand}>Η μπάνκα δείχνει Άσο. Ασφάλεια: μισό ποντάρισμα, πληρώνει 2 προς 1 αν έχει blackjack.</small>
          <div className={css.go}>
            <button type="button" disabled={busy || o.insure > myStack} onClick={() => send({ action: 'insure' })}>Ασφάλεια {fmtSnow(o.insure)}</button>
            <button type="button" className={css.quiet} disabled={busy} onClick={() => send({ action: 'noinsure' })}>Χωρίς ασφάλεια</button>
          </div>
        </div>
      )}
      {seated && o?.stand && (
        <div className={css.pokerActions}>
          <div className={css.go}>
            <button type="button" disabled={busy || !o.hit} onClick={() => send({ action: 'hit', seq: t.seq })}>Κάρτα</button>
            <button type="button" disabled={busy} onClick={() => send({ action: 'stand', seq: t.seq })}>Μένω</button>
            {o.double && <button type="button" disabled={busy} onClick={() => send({ action: 'double', seq: t.seq })}>Διπλό</button>}
            {o.split && <button type="button" disabled={busy} onClick={() => send({ action: 'split', seq: t.seq })}>Χώρισμα</button>}
          </div>
        </div>
      )}
      {seated && !o && <p className={css.note}>{t.seats[me].bet > 0 && !h ? 'Ποντάρισες. Περιμένουμε τους άλλους.' : inRound ? 'Περιμένεις τη σειρά σου.' : h?.result ? 'Ο γύρος τελείωσε.' : 'Περιμένεις τον επόμενο γύρο.'}</p>}
      {err && <small className={css.warn}>{err}</small>}
    </div>
  );
}
