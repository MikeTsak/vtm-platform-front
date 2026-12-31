// src/components/SnowSki.jsx
//
// Κατάβαση στην Πάρνηθα (user 12-31): the snow game's New Year event, an endless runner on skis in 3D.
// The first sunrise of the year comes down the mountain behind you; a chill Θηριάνθρωπος skis along. This
// is the screen around the run; the run is snowSkiRun.js, the 3D snowSki3d.js, its models
// snowSkiModels.js, the menu's pictures snowSkiArt.js, and the numbers, the prizes and the board come
// from the server (/api/snow/ski, back/services/snowSki.js).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import api, { formatApiError } from '../core/api';
import { ToolIcon, fmtSnow } from './snowArt';
import { audio, playNote, sfx } from './snowSynth';
import { playSkiMusic } from './skiMusic';
import { artUrl, FORMS } from './snowSkiArt';
import { POWERS, YEAR, report, times } from './snowSkiRun';
import { playRun } from './snowSki3d';
import { loadBeasts } from './snowSkiModels';
import { webglSupported } from '../ui/dice3d/diceUi';
import css from '../styles/SnowSki.module.css';

const SOUND = { hit: 'thunk', land: 'crunch', jump: 'chip', ramp: 'triangle', rodi: 'splat', lane: 'carve', duck: 'carve', gold: 'chime', smash: 'crunch', digit: 'jingle', year: 'jingle', beat: 'boom', over: 'miss', go: 'boom', bat: 'chime', shade: 'chime', eye: 'chime', magnet: 'chime', mule: 'jingle', crack: 'thunk', 'mule-off': 'crunch', shave: 'swish', cousin: 'knock', escaped: 'jingle' };
const WHAT = { gold: 'Χρυσό ρόδι: πέρνα από μέσα τους!', bat: 'Νυχτερίδα!', shade: 'Ομπρέλα: ο ήλιος περιμένει', eye: 'Μάτι: κρατάει μία τούμπα', magnet: 'Μαγνήτης!', mule: 'Μουλάρι: διπλοί πόντοι', crack: 'Έσπασε το μάτι', shave: 'Ξυστά!', cousin: 'Ο ξάδερφος! Φύγε από τα κόκκινα', escaped: 'Του ξέφυγες!', beat: 'Τον πέρασες!', year: '2-0-2-7!' };
const SCALE = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96]; // ρόδια in a row climb this
const BUZZ = { hit: 70, smash: 25, crack: 40, 'mule-off': 40, shave: 12, gold: 25, bat: 25, shade: 25, eye: 25, magnet: 25, mule: 25, digit: 25, ramp: 20, over: 120 }; // phones that can
const NO_3D = 'Η συσκευή σου δεν μπορεί να δείξει τρισδιάστατα γραφικά. Δοκίμασε από άλλον browser ή άλλη συσκευή. Δεν χάθηκε καμία κατάβαση.';
const calm = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const num = (n) => Math.floor(n).toLocaleString('el-GR');
const metres = (n) => `${Math.floor(n).toLocaleString('el-GR')} μ`;

// What the run looks like right now, in the few numbers the player needs.
function Hud({ hud, info }) {
  const safe = Math.max(0, Math.min(1, hud.sun / info.sun.max)); // 1 = the light is far behind
  const last = hud.sun <= info.sun.hit; // one more fall ends it
  return (
    <>
      <div className={css.glow} style={{ opacity: Math.min(1, (1 - safe) ** 1.6 * 1.25) }} />
      <div className={css.hud}>
        <div className={`${css.dawn} ${last ? css.near : ''}`} role="img" aria-label={`Ο ήλιος είναι ${Math.round(hud.sun)} μέτρα πίσω σου`}>
          <span className={css.sun} style={{ left: `${(1 - safe) * 88}%` }} />
          <i style={{ width: `${(1 - safe) * 88}%` }} />
          <b>{last ? 'Άλλη μία και κάηκες!' : 'Ο ήλιος πίσω σου'}</b>
        </div>
        <div className={css.stats}>
          <b className={css.metres}>{metres(hud.y)}</b>
          <span className={css.year} aria-label={`Ψηφία: ${hud.taken} από 4`}>
            {YEAR.map((d, i) => <i key={i} className={i < hud.taken ? css.got : ''}>{d}</i>)}
          </span>
        </div>
        <div className={css.stats}>
          <b key={hud.bump} className={css.points}>{num(hud.score)}</b>
          {hud.times > 1 && <b key={hud.times} className={css.times} style={{ '--fill': `${hud.fill * 100}%` }}>x{hud.times}</b>}
          {hud.place > 0 && <span className={css.place}>{hud.place}η θέση</span>}
        </div>
        {hud.powers.length > 0 && (
          <div className={css.powers}>
            {hud.powers.map(([id, left]) => <span key={id} className={css.power}><img src={artUrl(id)} alt={WHAT[id]} /><i style={{ width: `${left * 100}%` }} /></span>)}
          </div>
        )}
        {hud.pop ? <p key={hud.pop.key} className={css.pop} role="status">{hud.pop.text}</p>
          : hud.next && <p className={css.next}>{hud.next.name}: ακόμα {metres(hud.next.left)}</p>}
      </div>
      {hud.count > 0 && (
        <div className={css.count}>
          <b key={hud.count}>{hud.count}</b>
          <p><span>Πλάι: αλλάζεις λωρίδα.</span> <span>Πάνω: πηδάς.</span> <span>Κάτω: σκύβεις.</span></p>
        </div>
      )}
    </>
  );
}

function Run({ info, beasts, tier, sound, onOver, onDone, onLost }) {
  const hostRef = useRef(null);
  const rideRef = useRef(null);
  const live = useRef({});
  live.current = { sound, onOver, onDone, onLost };
  const tune = useRef({ go: false, fast: 0, near: false, power: false, over: false }); // what the music follows
  const [hud, setHud] = useState({ y: 0, sun: info.sun.start, taken: 0, count: 3, score: 0, times: 1, fill: 0, bump: 0, place: 0, powers: [], next: null, pop: null });
  useEffect(() => {
    hostRef.current.focus({ preventScroll: true }); // or Space would press the button that leaves
    let at = 0;
    let timer = 0;
    let pop = null;
    let bump = 0, ticked = 0, mark = 500, ladder = 0, lastRodi = 0, mine = info.mine.score || Infinity;
    const scores = info.board.filter((b) => !b.me && b.score > 0).map((b) => b.score);
    let top = info.mine.score ? Math.min(4, 1 + scores.filter((x) => x > info.mine.score).length) : 4; // the podium step I already hold
    const cheer = (key, text) => { if (!pop?.warn) pop = { key, text, until: key + 1700 }; game?.cheer(3); sfx('boom', live.current.sound); };
    let game;
    const ahead = info.board.filter((b) => !b.me && b.best > 0).sort((a, b) => a.best - b.best); // who there is to pass
    const on = (ev, s, count) => {
      ev?.forEach((e) => SOUND[e] && sfx(SOUND[e], live.current.sound));
      Object.assign(tune.current, { go: count <= 0, fast: Math.max(0, Math.min(1, (s.v - info.speed.start) / (info.speed.top - info.speed.start))), near: s.sun <= info.sun.hit, power: POWERS.some((id) => s[id]), over: s.over });
      const now = performance.now();
      const tick = Math.ceil(count / 0.8);
      if (tick !== ticked) { ticked = tick; if (tick > 0) playNote(64, 0.12, live.current.sound); }
      ev?.forEach((e) => {
        if (BUZZ[e] && !calm()) navigator.vibrate?.(BUZZ[e]);
        if (e === 'rodi') { ladder = now - lastRodi < 1300 ? Math.min(SCALE.length - 1, ladder + 1) : 0; lastRodi = now; playNote(SCALE[ladder], 0.12, live.current.sound); }
        if (e === 'rodi' || e === 'digit' || e === 'shave' || e === 'smash') bump += 1;
      });
      ev?.forEach((e) => { if (WHAT[e]) pop = { key: now, text: WHAT[e], until: now + (e === 'shave' ? 700 : 1500), warn: e === 'cousin' }; });
      while (ahead.length && s.y > ahead[0].best) { if (!pop || pop.pass) pop = { key: now, text: `Πέρασες: ${ahead[0].name}`, until: now + 1500, pass: true }; ahead.shift(); sfx('chime', live.current.sound); }
      if (s.y > mark) { if (!pop || pop.pass) cheer(now, metres(mark)); mark += 500; }
      const place = scores.length && s.score > 0 ? 1 + scores.filter((x) => x > s.score).length : 0;
      if (s.score > mine) { mine = Infinity; cheer(now, 'Νέο δικό σου ρεκόρ!'); }
      if (place && place < top && scores.length >= place) { top = place; cheer(now, place === 1 ? 'Πρώτη θέση!' : `${place}η θέση στο σκορ!`); }
      if (pop && now > pop.until) pop = null;
      if (ev || now - at > 110) {
        at = now;
        const powers = POWERS.filter((id) => s[id]).map((id) => [id, id === 'eye' ? 1 : s[id] / info.power[id]]);
        setHud({ y: s.y, sun: s.sun, taken: s.taken, count: Math.ceil(count / 0.8), score: s.score, times: times(s), fill: (s.chain % info.score.every) / info.score.every, bump, place, powers, next: ahead.length ? { name: ahead[0].name, left: ahead[0].best - s.y } : null, pop });
      }
      if (ev?.includes('over')) { live.current.onOver(); timer = setTimeout(() => live.current.onDone(report(s)), 1500); } // a moment to see how it ended
      if (ev?.includes('lost') && !s.over) live.current.onLost();
    };
    const svg = rideRef.current.querySelector('svg').cloneNode(true);
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    svg.setAttribute('width', '256'); svg.setAttribute('height', '256');
    try { game = playRun(hostRef.current, { info, ride: new XMLSerializer().serializeToString(svg), calm: calm(), on, talkClass: css.talk, beasts }); } catch { live.current.onLost(); }
    return () => { clearTimeout(timer); game?.stop(); };
  }, [info, beasts]);
  useEffect(() => {
    if (!sound) return undefined;
    tune.current.over = false;
    const music = playSkiMusic(tune.current, audio());
    return music.stop;
  }, [sound, info]);
  return (
    <>
      <div ref={hostRef} className={css.slope} tabIndex={-1} role="img" aria-label="Η πίστα, από πίσω σου. Βελάκια ή σύρσιμο: δεξιά, αριστερά, πάνω για άλμα, κάτω για σκύψιμο." />
      <span ref={rideRef} hidden><ToolIcon tier={tier} /></span>
      <Hud hud={hud} info={info} />
    </>
  );
}

// Two boards from one list: by score, by distance. The first three stand on the podium.
function Boards({ board, mine }) {
  const [by, setBy] = useState('score');
  const show = by === 'score' ? num : metres;
  const list = board.filter((b) => b[by] > 0).sort((a, b) => b[by] - a[by]);
  const top = [list[1], list[0], list[2]];
  return (
    <>
      <div className={css.tabs} role="tablist" aria-label="Κατάταξη">
        {[['score', 'Σκορ'], ['best', 'Απόσταση']].map(([id, text]) => <button key={id} type="button" role="tab" aria-selected={by === id} className={by === id ? css.tabOn : ''} onClick={() => setBy(id)}>{text}</button>)}
      </div>
      {!list.length && <p className={css.empty}>Κανείς δεν κατέβηκε ακόμα. Το βουνό είναι δικό σου.</p>}
      {list.length > 0 && (
        <div className={css.podium}>
          {top.map((b, i) => (
            <div key={i} className={`${css[`step${i}`]} ${b?.me ? css.me : ''}`}>
              {b && <><span className={css.name}>{b.name}</span><b>{show(b[by])}</b></>}
              <i>{[2, 1, 3][i]}</i>
            </div>
          ))}
        </div>
      )}
      {list.length > 3 && (
        <ol className={css.board} start={4}>
          {list.slice(3).map((b, i) => (
            <li key={i} className={b.me ? css.me : ''}>
              <span>{i + 4}</span>
              <span className={css.name}>{b.name}</span>
              <b>{show(b[by])}</b>
            </li>
          ))}
        </ol>
      )}
      {mine.runs > 0 && !board.some((b) => b.me) && <p className={css.small}>Οι Storytellers και οι κρυφοί χαρακτήρες παίζουν, αλλά δεν μπαίνουν στην κατάταξη.</p>}
    </>
  );
}

function Mine({ mine }) {
  if (!mine.runs) return null;
  return (
    <section className={css.card}>
      <h2>Τα ρεκόρ σου</h2>
      <dl className={css.records}>
        {[['Σκορ', num(mine.score)], ['Απόσταση', metres(mine.best)], ['Ρόδια σε μία κατάβαση', num(mine.rodia)], ['Μεγαλύτερο σερί', num(mine.combo)]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      {mine.last.length > 1 && <p className={css.small}>Οι τελευταίες: {mine.last.map((r) => `${num(r.score)} (${metres(r.m)})`).join(', ')}</p>}
    </section>
  );
}

function Result({ r, info, busy, onAgain, onMenu }) {
  const ranked = info.board.filter((b) => b.score > 0).sort((a, b) => b.score - a.score);
  const place = ranked.findIndex((b) => b.me) + 1;
  const title = r.beat ? 'Τον πέρασες. Χαλαρά.' : 'Ξημέρωσε!';
  const says = r.beat ? '«Σεβασμός. Του χρόνου πάλι.»' : r.m > info.stop / 2 ? '«Ωραία κατάβαση. Λίγο ψήθηκες στο τέλος.»' : '«Έλα, σήκω. Κερνάω καφέ. Εσύ απλώς τον μυρίζεις.»';
  return (
    <section className={`${css.card} ${css.result}`}>
      <img src={artUrl(FORMS[r.beat ? 2 : r.m > info.stop / 2 ? 1 : 0])} alt="" />
      <div>
        <h2>{title}</h2>
        <p className={css.says}>{says}</p>
        <p className={css.big}>{num(r.score)}{r.records.score && <em>ρεκόρ σου</em>}</p>
        <dl className={`${css.records} ${css.three}`}>
          {[['Απόσταση', metres(r.m), r.records.best], ['Ρόδια', num(r.rodia), r.records.rodia], ['Σερί', num(r.combo), r.records.combo]].map(([k, v, best]) => <div key={k}><dt>{k}</dt><dd>{v}{best && <em>ρεκόρ σου</em>}</dd></div>)}
        </dl>
        {place > 0 && <p className={css.says}>{place === 1 ? 'Είσαι στην πρώτη θέση στο σκορ.' : <>Είσαι στη θέση {place} στο σκορ. Επόμενος στόχος: <b>{ranked[place - 2].name}</b> με {num(ranked[place - 2].score)}.</>}</p>}
        <ul className={css.ticks}>
          <li className={r.all_gates ? css.yes : ''}>{r.all_gates ? 'Μάζεψες το 2-0-2-7' : `Ψηφία: ${r.gates} από 4`}</li>
          <li className={r.beat ? css.yes : ''}>{r.beat ? 'Πέρασες τον Θηριάνθρωπο' : `Ο Θηριάνθρωπος σε περίμενε στα ${metres(info.stop)}`}</li>
        </ul>
        <p className={css.pay}>{r.paid
          ? <><b>+{fmtSnow(r.amount)}</b> χιόνι, {Math.round(r.minutes) === 1 ? '1 λεπτό' : `${Math.round(r.minutes)} λεπτά`} από την παραγωγή σου</>
          : 'Αυτή η κατάβαση ήταν για το ρεκόρ, όχι για χιόνι.'}</p>
        <div className={css.buttons}>
          <button type="button" className={css.go} onClick={onAgain} disabled={busy}>Πάλι{info.paid_left > 0 ? ` (${info.paid_left} με χιόνι)` : ''}</button>
          <button type="button" className={css.quiet} onClick={onMenu}>Κατάταξη</button>
        </div>
      </div>
    </section>
  );
}

export default function SnowSki({ gs, setGs, run, sound, onToggleSound, onLeave }) {
  const [info, setInfo] = useState(null);
  const [play, setPlay] = useState(null);     // { id, info } while skiing
  const [result, setResult] = useState(null);
  const [unsent, setUnsent] = useState(null); // a finished run the server has not heard about
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const topRef = useRef(null);
  const overRef = useRef(false);              // burning: the result is on its way, leaving now would lose it

  const load = useCallback(() => api.get('/snow/ski').then(({ data }) => { setInfo(data); setErr(''); })
    .catch((e) => setErr(formatApiError(e, 'Η Πάρνηθα δεν απαντά.'))), []);
  useEffect(() => { load(); loadBeasts(); topRef.current?.focus(); }, [load]);

  const start = () => {
    if (!webglSupported()) { setErr(NO_3D); return; }
    sfx('chip', sound); // inside the tap: an iPhone lets no later sound out otherwise
    setBusy(true);
    setErr('');
    run(async () => {
      try {
        const [{ data }, beasts] = await Promise.all([api.post('/snow/ski', { action: 'start' }), loadBeasts()]);
        setGs(data);
        setInfo(data.ski_info);
        setResult(null);
        setUnsent(null);
        overRef.current = false;
        setPlay({ id: data.run, info: data.ski_info, beasts });
      } catch (e) { setErr(formatApiError(e, 'Δεν ξεκίνησε. Δοκίμασε πάλι.')); }
      setBusy(false);
    });
  };
  const send = (body) => {
    setPlay(null);
    setUnsent(body);
    setBusy(true);
    setErr('');
    run(async () => {
      try {
        const { data } = await api.post('/snow/ski', body);
        setGs(data);
        setInfo(data.ski_info);
        setResult(data.result);
        setUnsent(null);
        sfx(data.result.beat ? 'jingle' : 'chime', sound);
      } catch (e) {
        const code = e?.response?.status;
        const refused = code < 500 && code !== 401 && code !== 429; // the server said no: sending it again will not help
        if (refused) setUnsent(null);
        setErr(refused ? formatApiError(e, 'Η κατάβαση δεν μέτρησε.') : 'Χάθηκε η σύνδεση, όχι όμως και η κατάβασή σου.');
      }
      setBusy(false);
    });
  };

  const back = play ? () => { if (overRef.current) return; setPlay(null); load(); } : result ? () => setResult(null) : onLeave;
  const backRef = useRef(back);
  backRef.current = back;
  useEffect(() => {
    // before SnowGame's own Escape, which would close the whole window
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); backRef.current(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const pay = info?.pay;
  return createPortal(
    <div className={`${css.mountain} ${play ? css.playing : result ? css.morning : ''} no-print`} lang="el" role="dialog" aria-modal="true" aria-label="Κατάβαση στην Πάρνηθα">
      {play && <Run key={play.id} info={play.info} beasts={play.beasts} tier={gs.tool} sound={sound} onOver={() => { overRef.current = true; }} onDone={(rep) => send({ action: 'finish', run: play.id, ...rep })} onLost={() => { setPlay(null); setErr(NO_3D); }} />}
      <header className={css.top}>
        <button ref={topRef} type="button" className={css.btn} onClick={back}>
          <span className="material-symbols-outlined">arrow_back</span>
          <span className={css.btnText}>{play ? 'Σταμάτα' : result ? 'Στο βουνό' : 'Πίσω στο χιόνι'}</span>
        </button>
        <button type="button" className={css.btn} aria-pressed={!!sound} onClick={onToggleSound} aria-label={sound ? 'Κλείσε τον ήχο' : 'Άνοιξε τον ήχο'}>
          <span className="material-symbols-outlined">{sound ? 'volume_up' : 'volume_off'}</span>
        </button>
      </header>

      {!play && (
        <main className={css.menu}>
          {err && <p className={css.err} role="alert">{err}{unsent && <button type="button" className={css.btn} disabled={busy} onClick={() => send(unsent)}>Στείλ’ την πάλι</button>}</p>}
          {!result && unsent && !err && <p className={css.wait}>Μετράμε τα μέτρα...</p>}
          {result && <Result r={result} info={info} busy={busy} onAgain={start} onMenu={() => setResult(null)} />}
          {!result && !(unsent && !err) && (
            <>
              <section className={css.hero}>
                <div>
                  <h1>Κατάβαση στην Πάρνηθα</h1>
                  <p>Ο πρώτος ήλιος του 2027 κατεβαίνει το βουνό πίσω σου. Κάνε σκι όσο πιο μακριά μπορείς πριν σε φτάσει.</p>
                  <button type="button" className={css.go} onClick={start} disabled={busy || !info}>Πάμε</button>
                  {info && <p className={css.left}>{info.paid_left > 0
                    ? `${info.paid_left === 1 ? 'Άλλη μία κατάβαση πληρώνει' : `Άλλες ${info.paid_left} καταβάσεις πληρώνουν`} χιόνι σήμερα.`
                    : 'Σήμερα πληρώθηκες. Από εδώ και πέρα παίζεις για το ρεκόρ.'}</p>}
                </div>
                <div className={css.crew} aria-hidden="true">{FORMS.map((f) => <img key={f} src={artUrl(f)} alt="" />)}</div>
              </section>
              <div className={css.cols}>
                <section className={css.card}>
                  <h2>Πώς πάει</h2>
                  <ul className={css.how}>
                    <li><span className={css.pic}><ToolIcon tier={gs.tool} /></span><span>Σύρε το δάχτυλο ή πάτα τα βελάκια: <b>πλάι</b> αλλάζεις λωρίδα, <b>πάνω</b> πηδάς, <b>κάτω</b> σκύβεις.</span></li>
                    <li><span className={css.pic}><img src={artUrl('crash')} alt="" /></span><span>Με την πρώτη τούμπα ο ήλιος σε παίρνει στο κατόπι. Με <b>δεύτερη</b>, πριν τον αφήσεις πίσω, τελείωσες.</span></li>
                    <li><span className={css.pic}><img src={artUrl('rodi')} alt="" /></span><span>Κάθε ρόδι κρατάει τον ήλιο πίσω. Ρόδια και ξυστά περάσματα στη σειρά ανεβάζουν τους πόντους ως το <b>x5</b>. Μια τούμπα τα μηδενίζει.</span></li>
                    <li className={css.kit}><ul>
                      {[['bat', 'Νυχτερίδα', 'πετάς πάνω από όλα'], ['shade', 'Ομπρέλα', 'ο ήλιος σταματάει'], ['eye', 'Μάτι', 'κρατάει μία τούμπα'], ['magnet', 'Μαγνήτης', 'όλα τα ρόδια σε σένα'], ['mule', 'Μουλάρι', 'τρέχει, διπλοί πόντοι, κρατάει μία τούμπα'], ['gold', 'Χρυσό ρόδι', 'περνάς μέσα από όλα']].map(([id, name, text]) => <li key={id}><img src={artUrl(id)} alt="" /><span><b>{name}</b> {text}</span></li>)}
                    </ul></li>
                    <li><span className={css.pic}><img src={artUrl('cousin')} alt="" /></span><span>Ο ξάδερφος δεν είναι χαλαρός. Όπου κοκκινίζει το χιόνι, βγαίνουν νύχια: άλλαξε λωρίδα.</span></li>
                    <li><span className={`${css.pic} ${css.year}`}><i className={css.got}>2</i><i>0</i></span><span>Μάζεψε το 2, το 0, το 2 και το 7{pay && <>: <b>+{pay.gates} λεπτά</b> παραγωγής</>}.</span></li>
                    <li><span className={css.pic}><img src={artUrl('wolf')} alt="" /></span><span>Ο Θηριάνθρωπος σταματάει στα {info ? metres(info.stop) : '2.027 μ'} για τη θέα. Αν τον προσπεράσεις{pay && <>: <b>+{pay.rival} λεπτά</b></>}.</span></li>
                  </ul>
                  {pay && <p className={css.small}>Η απόσταση πληρώνει ως {pay.distance} λεπτά, όλα στα {metres(info.stop)}. Το χιόνι μετράει και στη Χειμερινή Αυλή. Στην πλάτη κουβαλάς το εργαλείο σου, αλλά το βουνό είναι ίδιο για όλους.</p>}
                </section>
                <div className={css.side}>
                  <section className={css.card}>
                    <h2>Κατάταξη</h2>
                    {info ? <Boards board={info.board} mine={info.mine} /> : !err && <p className={css.empty}>Μετράμε τα μέτρα...</p>}
                    {info && <p className={css.small}>Όταν κλείσει η πίστα, οι τρεις πρώτοι στο σκορ παίρνουν {info.podium.join(', ').replace(/, (\d+)$/, ' και $1')} λεπτά από την παραγωγή τους.</p>}
                  </section>
                  {info && <Mine mine={info.mine} />}
                </div>
              </div>
            </>
          )}
        </main>
      )}
    </div>,
    document.body
  );
}
