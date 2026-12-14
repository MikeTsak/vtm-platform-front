// Mike's Casino: Texas Hold'em between players (back/services/snowPoker.js,
// routes/snow.js /api/snow/poker). The table lives on the server; this polls
// it every ~1.5 s while open and sends your moves. Handro deals: he reacts
// through the casino's act(clip, line).
import React, { useEffect, useRef, useState } from 'react';
import api, { formatApiError } from '../core/api';
import { fmtSnow } from './snowArt';
import { sfx } from './snowSynth';
import css from '../styles/SnowCasino.module.css';

const POLL_MS = 1500;
const STREET = { preflop: 'Πριν το flop', flop: 'Flop', turn: 'Turn', river: 'River', done: 'Τέλος χεριού' };
const SAY = {
  deal: ['Νέο χέρι. Τα μάτια στο τραπέζι.', 'Μοιράζω. Κανείς δεν κοιτάει τα φύλλα του άλλου. Εκτός από μένα.', 'Τα blinds μέσα, κύριοι και κυρίες της νύχτας.'],
  turn: ['Σειρά σου.', 'Το τραπέζι περιμένει.', 'Σκέψου γρήγορα. Το ρολόι δεν σκέφτεται.'],
  won: ['Το pot είναι δικό σου. Μην το ξοδέψεις όλο μαζί.', 'Ωραίο χέρι. Ή ωραίο μπλόφ.'],
  lost: ['Το pot πήγε αλλού. Έτσι είναι το πόκερ.', 'Κράτα το πρόσωπο ψυχρό. Όπως εγώ.'],
  watch: ['Το σπίτι δεν παίζει πόκερ. Απλώς παρακολουθεί.'],
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];
// seats round the oval, seat 0 at the bottom middle, then clockwise
const SPOT = [[50, 92], [10, 70], [10, 28], [50, 7], [90, 28], [90, 70]];
const SLIDER = 1000;
const logTo = (t, lo, hi) => (hi <= lo ? hi : Math.floor(lo * (hi / lo) ** (t / SLIDER)));
const logFrom = (v, lo, hi) => (hi <= lo ? SLIDER : Math.round((Math.log(v / lo) / Math.log(hi / lo)) * SLIDER));

export default function SnowPoker({ gs, setGs, live, act, sound, Card }) {
  const [lobby, setLobby] = useState(null);
  const [tableId, setTableId] = useState(null);
  const [t, setT] = useState(null);
  const [buy, setBuy] = useState(0);
  const [raise, setRaise] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [clock, setClock] = useState(Date.now());
  const seen = useRef({ hand: 0, result: 0, turn: false });
  const skew = useRef(0); // server clock minus ours, for the turn timer

  const loadLobby = () => api.get('/snow/poker').then(({ data }) => {
    setLobby(data);
    if (data.at) setTableId(data.at);
  }).catch((e) => setErr(formatApiError(e, 'Το πόκερ είναι κλειστό.')));
  useEffect(() => { loadLobby(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once

  // Handro follows the table: a deal, your turn, the result
  const follow = (v) => {
    skew.current = v.now - Date.now();
    const h = v.hand;
    const s = seen.current;
    if (h && h.no !== s.hand) {
      s.hand = h.no;
      if (v.me >= 0 && h.street === 'preflop') act('deal', pick(SAY.deal));
    }
    if (h?.result && s.result !== h.no) {
      s.result = h.no;
      const mine = h.result.winners.find((w) => w.seat === v.me);
      if (mine) { act('pay', pick(SAY.won)); sfx('chime', sound); } else if (v.me >= 0 && v.seats[v.me]?.in_hand) act('rake', pick(SAY.lost));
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
        const { data } = await api.get(`/snow/poker/${tableId}`);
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
      const { data } = await api.post(`/snow/poker/${tableId}`, body);
      if (data.helpers) setGs(data);
      if (data.poker) { setT(data.poker); follow(data.poker); }
      if (data.left) { act(data.left.net >= 0 ? 'tip' : 'talk', data.left.net >= 0 ? 'Σηκώνεσαι κερδισμένος. Σπάνιο θέαμα.' : 'Θα σε ξαναδούμε. Όλοι ξαναγυρνούν.'); setTableId(null); setT(null); loadLobby(); }
    } catch (e) {
      const d = e?.response?.data;
      if (d?.poker) setT(d.poker);
      if (d?.helpers) setGs(d);
      setErr(formatApiError(e, 'Το τραπέζι δεν απάντησε.'));
    } finally { setBusy(false); }
  };

  const have = Math.floor(live);

  // ── the lobby
  if (!t) {
    if (!lobby) return <p className={css.note}>{err || 'Ο Handro στρώνει τα τραπέζια...'}</p>;
    return (
      <div className={css.pokerLobby}>
        {lobby.tables.map((x) => {
          const min = x.bb * lobby.min_buyin_bb;
          const can = have >= min;
          return (
            <div key={x.id} className={css.pokerRoom}>
              <b>{x.name}</b>
              <small>Blinds {fmtSnow(x.bb / 2)} / {fmtSnow(x.bb)} · {x.players}/{lobby.seats} παίκτες</small>
              <button type="button" disabled={!can || busy} onClick={() => { setTableId(x.id); setBuy(Math.max(min, Math.min(have, x.bb * 100))); }}>
                {can ? 'Κάθισε' : `Χρειάζεσαι ${fmtSnow(min)}`}
              </button>
            </div>
          );
        })}
        {err && <small className={css.warn}>{err}</small>}
      </div>
    );
  }

  const h = t.hand;
  const me = t.me;
  const seated = me >= 0;
  const o = h?.options;
  const left = h && !h.result ? Math.max(0, h.deadline_ms - (clock + skew.current)) : 0;
  const minTo = o ? o.min_to : 0;
  const maxTo = o ? o.max_to : 0;
  const raiseTo = o ? Math.min(maxTo, Math.max(minTo, raise || minTo)) : 0;
  const minBuy = t.min_buyin;

  return (
    <div className={css.poker}>
      <div className={css.pokerHead}>
        <b>{t.name}</b>
        <small>Blinds {fmtSnow(t.sb)} / {fmtSnow(t.bb)}{h ? ` · Χέρι #${h.no} · ${STREET[h.street]}` : ''}</small>
        {seated
          ? <button type="button" disabled={busy} onClick={() => send({ action: 'leave' })}><span className="material-symbols-outlined">logout</span>Σήκω</button>
          : <button type="button" onClick={() => { setTableId(null); setT(null); loadLobby(); }}><span className="material-symbols-outlined">arrow_back</span>Τραπέζια</button>}
      </div>
      <div className={css.pokerTable}>
        <div className={css.pokerFelt}>
          <div className={css.pokerBoard}>
            {h ? h.board.map((c, i) => <Card key={`${h.no}b${i}`} c={c} i={i} />) : null}
            {h && Array.from({ length: 5 - h.board.length }, (_, i) => <span key={`e${i}`} className={css.cardSlot} />)}
          </div>
          <div className={css.pot}>{h ? <>Pot <b>{fmtSnow(h.pot)}</b></> : (t.seats.filter(Boolean).length < 2 ? 'Περιμένουμε παίκτες...' : 'Ο Handro ανακατεύει...')}</div>
          {h?.result && (
            <div className={css.pokerWin}>
              {h.result.winners.map((w) => <span key={w.seat}><b>{w.name}</b> +{fmtSnow(w.amount)}{w.hand ? ` · ${w.hand}` : ''}</span>)}
            </div>
          )}
        </div>
        {t.seats.map((s, i) => {
          // turn the ring so that you sit at the bottom
          const pos = SPOT[(i - (seated ? me : 0) + 6) % 6];
          if (!s) {
            return (
              <div key={i} className={`${css.seat} ${css.seatEmpty}`} style={{ left: `${pos[0]}%`, top: `${pos[1]}%` }}>
                {!seated && (
                  <button type="button" disabled={busy || have < minBuy} onClick={() => send({ action: 'sit', seat: i, buy_in: Math.min(have, Math.max(minBuy, buy)) })}>
                    Κάθισε εδώ
                  </button>
                )}
              </div>
            );
          }
          const turn = h && !h.result && h.turn === i;
          const won = h?.result?.winners.some((w) => w.seat === i);
          return (
            <div key={i} className={`${css.seat} ${turn ? css.seatTurn : ''} ${s.folded ? css.seatFold : ''} ${won ? css.seatWon : ''} ${s.me ? css.seatMe : ''}`}
              style={{ left: `${pos[0]}%`, top: `${pos[1]}%` }}>
              <div className={css.seatCards}>
                {s.in_hand && (s.cards ? s.cards.map((c, k) => <Card key={`${h?.no}s${k}`} c={c} i={k} />) : !s.folded && [0, 1].map((k) => <Card key={k} c={0} hidden />))}
              </div>
              <b className={css.seatName}>{s.name}{t.button === i ? <i className={css.dealerBtn}>D</i> : null}</b>
              <small>{s.out ? 'Λείπει' : s.allin ? 'ALL IN' : fmtSnow(s.stack)}</small>
              {s.bet > 0 && <span className={css.seatBet}>{fmtSnow(s.bet)}</span>}
              {turn && <span className={css.timer} style={{ width: `${(left / 25000) * 100}%` }} />}
            </div>
          );
        })}
      </div>

      {!seated && (
        <div className={css.pokerBuy}>
          <label htmlFor="poker-buy">Buy-in <b>{fmtSnow(Math.min(have, Math.max(minBuy, buy)))}</b> <small>από {fmtSnow(live)}</small></label>
          <input id="poker-buy" type="range" min={0} max={SLIDER} className={css.slider} disabled={have < minBuy}
            value={logFrom(Math.min(have, Math.max(minBuy, buy)), minBuy, Math.max(minBuy, have))}
            onChange={(e) => setBuy(logTo(Number(e.target.value), minBuy, Math.max(minBuy, have)))} />
          <small>Διάλεξε θέση στο τραπέζι. Ελάχιστο {fmtSnow(minBuy)}. Ό,τι μείνει στις μάρκες σου γυρίζει στο χιόνι σου όταν σηκωθείς.</small>
        </div>
      )}

      {seated && t.seats[me]?.out && (
        <div className={css.go}><button type="button" disabled={busy} onClick={() => send({ action: 'back' })}>Γύρνα στο τραπέζι</button></div>
      )}

      {seated && o && (
        <div className={css.pokerActions}>
          {h.mine && <small className={css.myHand}>Έχεις: <b>{h.mine}</b></small>}
          <input type="range" min={0} max={SLIDER} className={css.slider} aria-label="Πόσο ανεβάζεις"
            value={logFrom(raiseTo, Math.max(1, minTo), maxTo)} onChange={(e) => setRaise(logTo(Number(e.target.value), Math.max(1, minTo), maxTo))} />
          <div className={css.go}>
            <button type="button" className={css.fold} disabled={busy} onClick={() => send({ action: 'fold', seq: t.seq })}>Πάσο</button>
            {o.call > 0
              ? <button type="button" disabled={busy} onClick={() => send({ action: 'call', seq: t.seq })}>Πληρώνω {fmtSnow(o.call)}</button>
              : <button type="button" disabled={busy} onClick={() => send({ action: 'check', seq: t.seq })}>Check</button>}
            {maxTo > h.cur_bet && (raiseTo >= maxTo
              ? <button type="button" className={css.allInBtn} disabled={busy} onClick={() => send({ action: 'allin', seq: t.seq })}>All in {fmtSnow(maxTo)}</button>
              : <button type="button" disabled={busy} onClick={() => send({ action: 'raise', to: raiseTo, seq: t.seq })}>{h.cur_bet ? 'Ανεβάζω' : 'Ποντάρω'} {fmtSnow(raiseTo)}</button>)}
          </div>
        </div>
      )}
      {seated && h && !o && !h.result && <p className={css.note}>{h.mine ? <>Έχεις: <b>{h.mine}</b> · </> : null}Περιμένεις τη σειρά σου.</p>}
      {err && <small className={css.warn}>{err}</small>}
    </div>
  );
}
