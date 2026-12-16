// src/components/SnowCarols.jsx
//
// Κάλαντα: the snow game's rhythm game, open only on the carol days (Admin >
// Snow / the admin Calendar). Takes over the whole screen like Mike's Casino,
// with its own look: an Athens Christmas night under the lit Acropolis,
// painted neoclassical doors, lantern-window tiles, a string of fairy lights
// for the hit line and a καραβάκι whose lights are the doors you sang at well.
// Every active player character and public NPC is a door (with their
// portrait); haven owners have a song of their own. Knock, pick a carol and
// play it Piano-Tiles style: tiles fall down 4 lanes and every tap plays the
// next note with the caroller's triangle. A clean song earns an encore
// ("Ξανά!") that loops faster until the first miss. Then the door opens: the
// host's line and treat (minutes of your own production: every song pays, the
// first good one at a door tonight in full). The server builds the chart and
// judges the report (back/services/snowCarols.js, routes/snow.js
// /api/snow/carols); this screen only plays it. Lanes: tap, or keys D F J K.
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import api, { formatApiError } from '../core/api';
import { fmtSnow } from './snowArt';
import { playNote, sfx } from './snowSynth';
import { symlogo } from '../data/clans';
import { getDivisionName } from '../constants/divisionNames';
import css from '../styles/SnowCarols.module.css';

const API = import.meta.env.VITE_API_URL || '/api';
const SPEED_KEY = 'att_carol_speed';
const KEYS = { d: 0, f: 1, j: 2, k: 3, arrowleft: 0, arrowdown: 1, arrowup: 2, arrowright: 3 };
const EARLY_MS = 450; // a tile can be tapped this long before it reaches the line...
const LATE_MS = 250;  // ...and this long after; later than that it is missed
const FALL_MS = 2000; // a tile takes this long (at the normal speed) to fall to the line
const GRADE_WORD = { S: 'Τέλεια!', A: 'Μπράβο!', B: 'Καλά', C: 'Μέτρια', F: 'Φάλτσα...' };
const readSpeed = () => { try { const v = localStorage.getItem(SPEED_KEY); return v == null ? null : Number(v); } catch { return null; } };
const TEMPO = [0.8, 1, 1.2, 1.4, 1.65]; // services/snowCarols.js SPEEDS, for the fall speed only
const buzz = () => { try { navigator.vibrate?.(35); } catch { /* no vibration (iPhone) */ } }; // a miss, felt on Android phones
// painted Athenian doors: every door keeps its colour (from its key)
const DOOR_PAINT = ['#1f4d3a', '#1d3f73', '#6b1f2a', '#3d2350', '#155e63', '#5a3b22', '#2f4a1c', '#7a3b12'];
const paintOf = (key) => { let h = 0; for (const c of String(key)) h = (h * 31 + c.charCodeAt(0)) | 0; return DOOR_PAINT[Math.abs(h) % DOOR_PAINT.length]; };
const FILTERS = [
  { id: 'all', name: 'Όλες', ok: () => true },
  { id: 'haven', name: 'Με σπίτι', ok: (h) => h.owner },
  { id: 'pc', name: 'Παίκτες', ok: (h) => !h.npc },
  { id: 'npc', name: 'NPC', ok: (h) => h.npc },
  { id: 'dark', name: 'Χωρίς φωτάκι', ok: (h) => !h.orn },
];

// GFS Didot + Commissioner: both carry Greek (never a generic cursive, see snowArt loadFont)
function loadCarolFont() {
  if (document.getElementById('snow-carol-font')) return;
  const l = document.createElement('link');
  l.id = 'snow-carol-font';
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=GFS+Didot&family=Commissioner:wght@400;600;800&display=swap';
  document.head.appendChild(l);
}

function Portrait({ host, className }) {
  const [broken, setBroken] = useState(false);
  const sym = symlogo(host.clan);
  return (
    <span className={`${css.portrait} ${className || ''}`}>
      {!broken
        ? <img src={`${API}/${host.avatar}/avatar?size=thumb&raw=1`} alt="" loading="lazy" draggable="false" onError={() => setBroken(true)} />
        : sym ? <img className={css.sym} src={sym} alt="" draggable="false" /> : <b>{String(host.name || '?')[0]}</b>}
    </span>
  );
}

// The καραβάκι: its bulbs light up, from both ends of the rigging, as the season's lit doors add up.
function Boat({ lit, total, className }) {
  const N = 14;
  const half = N / 2;
  const on = total ? Math.round(N * Math.min(1, lit / total)) : 0;
  return (
    <svg className={`${css.boat} ${className || ''}`} viewBox="0 0 120 84" aria-hidden="true">
      <path className={css.wave} d="M0 78 q10 -5 20 0 t20 0 t20 0 t20 0 t20 0 t20 0" />
      <path className={css.hull} d="M8 56 L112 56 L98 72 L22 72 Z" />
      <path className={css.stripe} d="M12 60 L108 60" />
      <path className={css.mast} d="M60 6 L60 56" />
      <path className={css.sail} d="M63 14 L63 50 L98 50 Z" />
      <path className={css.rig} d="M60 8 L12 54 M60 8 L108 54" />
      {Array.from({ length: N }, (_, i) => {
        const left = i < half;
        const f = ((left ? i : i - half) + 1) / (half + 1);
        const rank = left ? i * 2 : (i - half) * 2 + 1;
        return <circle key={i} cx={left ? 60 - 48 * f : 60 + 48 * f} cy={8 + 46 * f} r="3.2" className={rank < on ? css.bulbOn : css.bulb} style={{ '--i': i }} />;
      })}
    </svg>
  );
}

// the lit Acropolis behind the street
const Skyline = () => (
  <svg className={css.skyline} viewBox="0 0 400 90" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <path className={css.hill} d="M0 90 L0 72 Q60 60 110 64 Q150 42 200 40 Q250 42 290 62 Q340 58 400 68 L400 90 Z" />
    <g className={css.temple}>
      <path d="M163 15 L200 5 L237 15 Z" />
      <rect x="164" y="15" width="72" height="4" />
      {Array.from({ length: 8 }, (_, i) => <rect key={i} x={167 + i * 9} y="20" width="4.5" height="14" />)}
      <rect x="162" y="34" width="76" height="5" />
    </g>
  </svg>
);

const placeOf = (h) => {
  if (!h.divisions?.length) return 'Αθήνα';
  const first = getDivisionName(h.divisions[0]);
  return h.divisions.length > 1 ? `${first} +${h.divisions.length - 1}` : first;
};

export default function SnowCarols({ gs, setGs, run, sound, onToggleSound, onLeave }) {
  const [street, setStreet] = useState(null);
  const [err, setErr] = useState('');
  const [door, setDoor] = useState(null);     // the host whose doorstep you stand on
  const [song, setSong] = useState(null);
  const [speed, setSpeed] = useState(readSpeed);
  const [play, setPlay] = useState(null);     // { run, host, title, speed, song } while the tiles fall
  const [result, setResult] = useState(null); // { ...server result, host, song }
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('all');

  const load = useCallback(() => api.get('/snow/carols')
    .then(({ data }) => { setStreet(data); setErr(''); })
    .catch((e) => setErr(formatApiError(e, 'Τα κάλαντα δεν είναι ανοιχτά τώρα.'))), []);
  useEffect(() => { loadCarolFont(); load(); }, [load]);

  const stage = street?.stage ?? 0;
  const speedNow = Math.min(speed ?? stage, stage);
  const pickSpeed = (id) => { setSpeed(id); try { localStorage.setItem(SPEED_KEY, String(id)); } catch { /* private mode */ } };

  // Esc: out of the song, off the doorstep, back to the snow (capture: before the game window closes itself)
  const finishRef = useRef(null);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      if (play) finishRef.current?.();
      else if (result) setResult(null);
      else if (door) setDoor(null);
      else onLeave();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [play, result, door, onLeave]);

  const songsAt = (host) => (street ? (host.own ? [host.own, ...street.songs] : street.songs) : []);
  const knock = (host) => { setDoor(host); setSong(host.song); setResult(null); };

  const start = (host, songId) => {
    if (busy) return;
    setBusy(true);
    setErr('');
    sfx('knock', sound);
    run(async () => {
      try {
        const { data } = await api.post('/snow/carols', { action: 'start', host: host.key, song: songId, speed: speedNow });
        setGs(data);
        setPlay({ run: data.run, host, title: songsAt(host).find((s) => s.id === songId)?.title || '', speed: speedNow, song: songId });
        setDoor(null);
        setResult(null);
      } catch (e) {
        setErr(formatApiError(e, 'Η πόρτα δεν άνοιξε.'));
        if (e?.response?.data?.balance != null) setGs(e.response.data);
      }
      setBusy(false);
    });
  };

  const finish = useCallback((counts) => {
    const p = play;
    if (!p) return;
    setPlay(null);
    run(async () => {
      try {
        const { data } = await api.post('/snow/carols', { action: 'finish', run: p.run.id, hits: counts.hits, encore: counts.encore });
        setGs(data);
        setResult({ ...data.result, host: p.host, song: p.song });
        sfx(data.result.grade === 'F' ? 'miss' : 'jingle', sound);
      } catch (e) {
        setErr(formatApiError(e, 'Κάτι πήγε στραβά με το τραγούδι.'));
      }
      load();
    });
  }, [play, run, setGs, sound, load]);

  const all = street?.hosts || [];
  const hosts = useMemo(() => {
    const q = query.trim().toLowerCase();
    const f = FILTERS.find((x) => x.id === kind) || FILTERS[0];
    return all.filter((h) => f.ok(h) && (!q || `${h.name} ${h.clan || ''} ${placeOf(h)} ${(h.divisions || []).map(getDivisionName).join(' ')}`.toLowerCase().includes(q)));
  }, [all, query, kind]);
  const paidCount = all.filter((h) => h.paid).length;
  const capPct = street ? Math.min(100, Math.round((100 * street.paid_s) / street.cap_s)) : 0;
  const ornTotal = Math.max(all.length, street?.orn_count || 0);

  return createPortal(
    <div className={`${css.night} ${play ? css.playing : ''}`} lang="el" role="dialog" aria-modal="true" aria-label="Κάλαντα">
      <div className={css.sky} aria-hidden="true">{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ '--x': `${(i * 37) % 100}%`, '--d': `${6 + (i % 7)}s`, '--delay': `${-(i * 0.7)}s` }} />)}</div>
      {!play && <Skyline />}
      <header className={css.top}>
        <button type="button" className={css.back} onClick={play ? () => finishRef.current?.() : result ? () => setResult(null) : door ? () => setDoor(null) : onLeave}>
          <span className="material-symbols-outlined">arrow_back</span>
          <span>{play ? 'Σταμάτα' : result || door ? 'Στον δρόμο' : 'Πίσω στο χιόνι'}</span>
        </button>
        <h1 className={css.title}>Κάλαντα</h1>
        <button type="button" className={`${css.back} ${css.soundBtn}`} aria-pressed={!!sound} onClick={onToggleSound} aria-label={sound ? 'Κλείσε τον ήχο' : 'Άνοιξε τον ήχο'}>
          <span className="material-symbols-outlined">{sound ? 'volume_up' : 'volume_off'}</span>
        </button>
      </header>
      {err && <p className={css.err} role="alert">{err}</p>}
      {!sound && (play || door) && <p className={css.hint}>Ο ήχος είναι κλειστός: τα κάλαντα θέλουν ήχο. Πάτα το ηχείο πάνω δεξιά.</p>}

      {play && <Tiles key={play.run.id} play={play} sound={sound} finishRef={finishRef} onDone={finish} />}

      {!play && result && (
        <section className={css.result} aria-live="polite">
          <div className={css.doorFrame} style={{ '--door': paintOf(result.host.key) }}>
            <div className={css.doorInside}><Portrait host={result.host} className={css.bigPortrait} /></div>
            <div className={`${css.leaf} ${css.leafL}`} aria-hidden="true" />
            <div className={`${css.leaf} ${css.leafR}`} aria-hidden="true" />
          </div>
          <div className={css.card}>
            <p className={css.grade}><b>{result.grade}</b> {GRADE_WORD[result.grade]}</p>
            <p className={css.say}>{result.line}</p>
            {result.reward > 0 && <p className={css.treat}>Κέρασμα: {result.treat}. <b>+{fmtSnow(result.reward)} χιόνι</b></p>}
            {result.repeat && result.reward > 0 && <p className={css.small}>Ξανά εδώ απόψε: μικρότερο κέρασμα. Οι άλλες πόρτες κερνάνε ολόκληρο.</p>}
            {result.capped && <p className={css.small}>Τα κεράσματα της νύχτας τελείωσαν. Το σκορ μετράει ακόμα.</p>}
            {result.reward === 0 && !result.capped && <p className={css.small}>Χωρίς κέρασμα αυτή τη φορά. Ξαναχτύπα: η πόρτα δεν φεύγει.</p>}
            {result.orn_new && (
              <div className={css.keepsake}>
                <Boat lit={result.orn_count} total={ornTotal} className={css.boatSmall} />
                <p>Νέο φωτάκι στο καραβάκι σου! <b>{result.orn_count}</b> πόρτες φέτος.</p>
              </div>
            )}
            <p className={css.stats}>
              {result.hits}/{result.tiles} νότες{result.encore > 0 && <> &middot; Ξανά: +{result.encore}</>} &middot; Σκορ <b>{result.score}</b>
              {result.perfect && <> &middot; <b>Χωρίς λάθος!</b></>}
            </p>
            <p className={css.small}>Καλύτερο απόψε: {result.best}</p>
            <div className={css.thumbBar}>
              <button type="button" className={css.go} onClick={() => start(result.host, result.song)} disabled={busy}>Ξανά σε αυτή την πόρτα</button>
              <button type="button" className={css.ghost} onClick={() => setResult(null)}>Στον δρόμο</button>
            </div>
          </div>
        </section>
      )}

      {!play && !result && door && street && (
        <section className={`${css.card} ${css.doorstep}`}>
          <span className={css.arch} style={{ '--door': paintOf(door.key) }}><Portrait host={door} className={css.bigPortrait} /></span>
          <h2 className={css.doorName}>{door.name}</h2>
          <p className={css.small}>{[door.clan || (door.npc ? 'NPC' : ''), placeOf(door)].filter(Boolean).join(' · ')}</p>
          {door.paid && <p className={css.small}>Σε κέρασε ήδη απόψε: ξανά εδώ πληρώνει λιγότερο.</p>}
          <h3 className={css.label}>Ποιο τραγούδι;</h3>
          <div className={css.songs} role="radiogroup" aria-label="Τραγούδι">
            {songsAt(door).map((s) => (
              <button key={s.id} type="button" role="radio" aria-checked={song === s.id}
                className={`${song === s.id ? css.chipOn : css.chip} ${door.own?.id === s.id ? css.ownSong : ''}`} onClick={() => setSong(s.id)}>
                {door.own?.id === s.id && <span className="material-symbols-outlined">music_note</span>}
                <span>{s.title}{door.own?.id === s.id ? <small> μοναδικό, μόνο εδώ</small> : s.id === door.song && <small> το ζητάει</small>}</span>
              </button>
            ))}
          </div>
          <div className={css.thumbBar}>
            <button type="button" className={css.go} onClick={() => start(door, song)} disabled={busy || !song}>
              <span className="material-symbols-outlined">notifications_active</span> Να τα πούμε;
            </button>
          </div>
        </section>
      )}

      {!play && !result && !door && street && (
        <div className={css.street}>
          <section className={`${css.card} ${css.panel}`}>
            <div className={css.boatRow}>
              <Boat lit={street.orn_count} total={ornTotal} />
              <p>Το καραβάκι σου: <b>{street.orn_count}/{ornTotal}</b> φωτάκια. Κάθε πόρτα που τα λες καλά ανάβει ένα, για όλη τη χρονιά.</p>
            </div>
            <p className={css.intro}>Χτύπα όποια πόρτα θες και πάτα τα φωτισμένα παράθυρα καθώς πέφτουν. Κάθε τραγούδι πληρώνει: το πρώτο καλό σε μια πόρτα απόψε ολόκληρο κέρασμα, τα επόμενα λιγότερο. Όσοι έχουν σπίτι έχουν και δικό τους τραγούδι.</p>
            <div className={css.meter} role="img" aria-label={`Κεράσματα της νύχτας: ${capPct}%`}><i style={{ width: `${capPct}%` }} /></div>
            <p className={css.small}>Κεράσματα της νύχτας {capPct}%{capPct >= 100 ? ': τελείωσαν, το σκορ μετράει ακόμα' : ''} &middot; Σε κέρασαν απόψε: <b>{paidCount}</b></p>
            <h3 className={css.label}>Ταχύτητα</h3>
            <div className={css.chips} role="radiogroup" aria-label="Ταχύτητα">
              {street.speeds.map((x) => (
                <button key={x.id} type="button" role="radio" aria-checked={speedNow === x.id} disabled={!x.open}
                  className={speedNow === x.id ? css.chipOn : css.chip} onClick={() => pickSpeed(x.id)}
                  title={x.open ? (x.id < stage ? 'Πιο αργά: μικρότερο κέρασμα' : '') : 'Ξεκλειδώνει με καλύτερο εργαλείο'}>
                  {!x.open && <span className="material-symbols-outlined">lock</span>}{x.name}
                </button>
              ))}
            </div>
            {speedNow < stage && <p className={css.small}>Πιο αργά από ό,τι μπορείς: μικρότερο κέρασμα.</p>}
          </section>
          <section className={`${css.card} ${css.boardPanel}`}>
            <h3 className={css.label}>Οι καλύτεροι απόψε</h3>
            {street.board.length ? (
              <ol className={css.board}>
                {street.board.map((b) => <li key={b.rank} className={b.me ? css.me : ''}><span>{b.rank}. {b.name}</span><b>{b.best}</b></li>)}
              </ol>
            ) : <p className={css.small}>Κανείς ακόμα: η γειτονιά περιμένει τα πρώτα κάλαντα.</p>}
          </section>
          <section className={css.doorsWrap}>
            <div className={css.filters} role="radiogroup" aria-label="Ποιες πόρτες">
              {FILTERS.map((f) => (
                <button key={f.id} type="button" role="radio" aria-checked={kind === f.id} className={kind === f.id ? css.chipOn : css.chip} onClick={() => setKind(f.id)}>
                  {f.name} <small>{all.filter(f.ok).length}</small>
                </button>
              ))}
            </div>
            <input className={css.search} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ψάξε πόρτα (όνομα, περιοχή)" aria-label="Ψάξε πόρτα" />
            <ul className={css.doors}>
              {hosts.map((h) => (
                <li key={h.key}>
                  <button type="button" className={`${css.door} ${h.paid ? css.paid : ''}`} style={{ '--door': paintOf(h.key) }} onClick={() => knock(h)}>
                    <span className={`${css.fan} ${h.orn ? css.lit : ''}`}><Portrait host={h} /></span>
                    <b>{h.name}</b>
                    <small>{placeOf(h)}</small>
                    {h.own && <span className={css.ribbon}><span className="material-symbols-outlined">music_note</span>μοναδικό τραγούδι</span>}
                    {h.paid && <span className={`material-symbols-outlined ${css.check}`} title="Σε κέρασε απόψε">check_circle</span>}
                  </button>
                </li>
              ))}
              {!hosts.length && <li className={css.none}>Καμία πόρτα δεν ταιριάζει.</li>}
            </ul>
          </section>
        </div>
      )}
      {!street && !err && <p className={css.hint}>Φορτώνει η γειτονιά...</p>}
      {gs && !play && !door && !result && <p className={css.balance}>{fmtSnow(gs.balance)} χιόνι</p>}
    </div>,
    document.body
  );
}

// The falling tiles. Everything that changes 60 times a second lives in refs
// (the track's transform is set directly); React re-renders only when a tile
// is hit or missed, or the visible window moves on. Times on performance.now().
function Tiles({ play, sound, finishRef, onDone }) {
  const { tiles, song_tiles: songTiles } = play.run;
  const boxRef = useRef(null);
  const trackRef = useRef(null);
  const [h, setH] = useState(600);
  const [, render] = useReducer((x) => x + 1, 0);
  const st = useRef(null);
  if (!st.current) {
    st.current = {
      t0: performance.now(), res: new Uint8Array(tiles.length), next: 0, songDone: 0, songHits: 0, encoreHits: 0,
      decided: false, encore: false, combo: 0, over: false, lo: 0, hi: 0, loop: 0, press: [0, 0, 0, 0], wrong: -1,
    };
  }
  const v = (h * 0.8) / (FALL_MS / (TEMPO[play.speed] || 1)); // px per ms
  const lineY = h * 0.84;

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setH(el.clientHeight || 600));
    ro.observe(el);
    setH(el.clientHeight || 600);
    return () => ro.disconnect();
  }, []);

  const end = useCallback(() => {
    const s = st.current;
    if (s.over) return;
    s.over = true;
    onDone({ hits: s.songHits, encore: s.encoreHits });
  }, [onDone]);
  useEffect(() => { finishRef.current = end; return () => { finishRef.current = null; }; }, [end, finishRef]);

  const resolve = (i, ok) => {
    const s = st.current;
    s.res[i] = ok ? 1 : 2;
    if (tiles[i].k === 0) s.songDone += 1;
    if (!s.decided && s.songDone >= songTiles) {
      s.decided = true;
      s.encore = s.songHits / songTiles >= 0.75; // B or better: the host shouts "Ξανά!"
      if (!s.encore) setTimeout(end, 600);
    }
  };

  // the frame loop: move the track, miss what fell past the line, move the window
  useEffect(() => {
    let raf = 0;
    const step = () => {
      const s = st.current;
      if (s.over) return;
      const e = performance.now() - s.t0;
      if (trackRef.current) trackRef.current.style.transform = `translate3d(0, ${lineY + e * v}px, 0)`;
      let changed = false;
      while (s.next < tiles.length && (s.res[s.next] !== 0 || tiles[s.next].t < e - LATE_MS)) {
        const i = s.next;
        if (s.res[i] === 0) {
          if (tiles[i].k > 0 && !s.encore) break; // past the song without an encore: we're ending
          resolve(i, false);
          sfx('miss', sound);
          buzz();
          s.combo = 0;
          changed = true;
          if (tiles[i].k > 0) { end(); return; } // the encore ends at the first miss
        }
        s.next += 1;
      }
      if (s.encore && s.next >= tiles.length) { end(); return; }
      const lo = s.next;
      let hi = lo;
      const until = e + (lineY + 60) / v;
      while (hi < tiles.length && tiles[hi].t < until) hi += 1;
      const loop = tiles[Math.min(lo, tiles.length - 1)].k;
      if (lo !== s.lo || hi !== s.hi || loop !== s.loop) { s.lo = lo; s.hi = hi; s.loop = loop; changed = true; }
      if (changed) render();
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v, lineY]);

  const tap = useCallback((lane) => {
    const s = st.current;
    if (s.over) return;
    const e = performance.now() - s.t0;
    let hit = -1;
    for (let i = s.next; i < tiles.length && tiles[i].t <= e + EARLY_MS; i += 1) {
      const x = tiles[i];
      if (s.res[i] === 0 && x.lane === lane && x.t >= e - LATE_MS && (x.k === 0 || s.encore)) { hit = i; break; }
    }
    s.press[lane] += 1; // re-mounts the lane's press glow: :active is unreliable on iPhones
    if (hit >= 0) {
      const x = tiles[hit];
      if (x.k === 0) s.songHits += 1; else s.encoreHits += 1;
      s.combo += 1;
      resolve(hit, true);
      playNote(x.p, x.len / 1000, sound);
      sfx('triangle', sound);
    } else {
      sfx('miss', sound);
      buzz();
      s.combo = 0;
      s.wrong = lane;
      if (s.encore) { end(); return; } // a wrong tap in the encore is a miss too
    }
    render();
  }, [tiles, sound, end]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e) => {
      const lane = KEYS[e.key.toLowerCase()];
      if (lane == null || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      tap(lane);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tap]);

  const s = st.current;
  const shown = [];
  for (let i = Math.max(0, s.lo - 6); i < s.hi; i += 1) shown.push(i); // a few already-played tiles stay to fade out
  const e0 = performance.now() - s.t0;
  return (
    <section className={css.play}>
      <div className={css.playTop}>
        <Portrait host={play.host} />
        <span className={css.playText}><b>{play.host.name}</b><small>{play.title}</small></span>
        <span className={css.score}>{s.songHits + s.encoreHits}</span>
      </div>
      <div className={css.lanes} ref={boxRef}>
        {[0, 1, 2, 3].map((lane) => (
          <button key={lane} type="button" className={`${css.lane} ${s.wrong === lane ? css.wrongLane : ''}`} aria-label={`Λωρίδα ${lane + 1}`}
            onPointerDown={(ev) => { ev.preventDefault(); tap(lane); }} onContextMenu={(ev) => ev.preventDefault()}
            onAnimationEnd={(ev) => { if (ev.target === ev.currentTarget && s.wrong === lane) { s.wrong = -1; render(); } }}>
            {s.press[lane] > 0 && <span key={s.press[lane]} className={css.press} aria-hidden="true" />}
            <span className={css.key} aria-hidden="true">{'DFJK'[lane]}</span>
          </button>
        ))}
        <div className={css.track} ref={trackRef} aria-hidden="true">
          {shown.map((i) => {
            const x = tiles[i];
            const tall = Math.max(46, x.len * v - 6);
            return (
              <i key={i} className={`${css.tile} ${s.res[i] === 1 ? css.hit : s.res[i] === 2 ? css.miss : ''}`}
                style={{ left: `${x.lane * 25}%`, top: `${-x.t * v - tall}px`, height: `${tall}px` }} />
            );
          })}
        </div>
        <div className={css.hitLine} style={{ top: `${lineY}px` }} aria-hidden="true" />
        {s.combo >= 5 && <div className={css.combo} aria-hidden="true">{s.combo}</div>}
        {s.encore && <div className={css.encore} key={s.loop}>Ξανά!{s.loop > 1 && ` x${s.loop}`}</div>}
        {e0 < 1800 && <div className={css.ready}>Έτοιμοι...</div>}
      </div>
    </section>
  );
}
