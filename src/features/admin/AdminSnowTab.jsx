// src/features/admin/AdminSnowTab.jsx
//
// Admin > Snow: the snowfall switch (the same app_settings snow_enabled as the
// Master tab, saved on click, picked up live over the banner SSE), when the
// season's board resets, and the season in stat cards from
// GET /api/admin/snow/stats, exported like Admin > Stats (StatsTab). Also the
// live events (one at a time) and the city goal (routes/snow.js /api/admin/snow/*).
import React, { useCallback, useEffect, useState } from 'react';
import api, { formatApiError } from '../../core/api';
import StatsTab from './StatsTab';
import CasinoDaysEditor, { CAROL_DAYS, SKI_DAYS } from './CasinoDaysEditor';
import { loadFont } from '../../components/snowArt';
import { useSnow, toggleSnow } from '../../components/Snowfall';

const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Athens' });

export default function AdminSnowTab() {
  const [enabled, setEnabled] = useState(null);
  const [season, setSeason] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const device = useSnow();

  useEffect(() => { loadFont(); }, []); // the game's handwriting, for the cards and the exported image

  const onData = useCallback((d) => {
    setEnabled((e) => (e === null ? d.enabled : e));
    setSeason({ key: d.season, ends: new Date(d.season_ends), open: d.season_open !== false });
  }, []);

  const toggle = async () => {
    if (busy || enabled === null) return;
    const next = !enabled;
    setBusy(true);
    setMsg('');
    try {
      await api.post('/admin/system/banner', { snow_enabled: next });
      setEnabled(next);
      setMsg(`Snow is now ${next ? 'ON' : 'OFF'} for everyone.`);
    } catch (e) {
      setMsg(formatApiError(e, 'Could not change the snow.'));
    } finally {
      setBusy(false);
    }
  };

  const daysLeft = season ? Math.max(0, Math.ceil((season.ends - Date.now()) / 864e5)) : null;

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
        <div
          role="switch"
          aria-checked={!!enabled}
          tabIndex={0}
          onClick={toggle}
          onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); } }}
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', cursor: busy ? 'wait' : 'pointer', background: 'var(--glass-inset)', padding: '1.2rem 1.5rem', borderRadius: 'var(--radius-md)', border: `1px solid ${enabled ? 'var(--accent-purple)' : 'var(--glass-border)'}`, opacity: busy || enabled === null ? 0.7 : 1 }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '1.2rem', color: enabled ? 'var(--accent-purple)' : 'var(--text-secondary)' }}>Let it snow</h3>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.3rem' }}>
              {enabled === null ? 'Loading…' : season && !season.open ? `The season is over: no snow and no game until 1 December, whatever this says (${enabled ? 'on' : 'off'}).` : enabled ? 'Snow falls and the game is open.' : 'No snow. The game is closed until you switch it on.'}
            </div>
          </div>
          <div style={{ position: 'relative', flexShrink: 0, width: '60px', height: '32px', background: enabled ? 'var(--accent-purple)' : 'var(--glass-border)', borderRadius: '32px', transition: 'background 0.3s ease' }}>
            <div style={{ position: 'absolute', top: '4px', left: enabled ? '32px' : '4px', width: '24px', height: '24px', background: 'var(--text-color)', borderRadius: '50%', transition: 'left 0.3s ease' }} />
          </div>
        </div>
        {/* Players have this on Home, which admins never see: without it a device switched off stays off. */}
        {device.available && (
          <div style={card}>
            <h3 style={{ margin: 0, fontSize: '1.2rem' }}>Snow on this device</h3>
            <div style={sub}>{device.enabled ? 'On. Only this browser is affected, not the players.' : 'Off, so the game is hidden in this browser. Nobody else is affected.'}</div>
            <button type="button" style={btn} onClick={toggleSnow}>{device.enabled ? 'Turn off here' : 'Turn on here'}</button>
          </div>
        )}
        <div style={{ background: 'var(--glass-inset)', padding: '1.2rem 1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)' }}>
          <h3 style={{ margin: 0, fontSize: '1.2rem' }}>{season ? `Season ${season.key} ends in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}` : 'Season'}</h3>
          <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.3rem' }}>
            {season && <>The game closes on {DAY.format(season.ends)} (Athens time) by itself, switch or no switch, and the top 3 become past champions. </>}
            Switching the snow off closes it sooner; switching it back on keeps everyone's snow. If the switch is left on, the snow comes back on 1 December with a fresh board.
          </div>
        </div>
      </div>
      <LiveControls />
      <div style={{ marginBottom: '1.5rem', display: 'grid', gap: '0.75rem' }}><CasinoDaysEditor /><CasinoDaysEditor kind={CAROL_DAYS} /><CasinoDaysEditor kind={SKI_DAYS} /></div>
      {msg && <div aria-live="polite" style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>{msg}</div>}
      <StatsTab endpoint="/admin/snow/stats" defaultTitle="Η Χειμερινή Αυλή" seasonal theme="snow" onData={onData} />
    </div>
  );
}

const card = { background: 'var(--glass-inset)', padding: '1.2rem 1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)' };
const sub = { fontSize: '0.85rem', color: 'var(--text-secondary)', margin: '0.3rem 0 0.8rem' };
const field = { display: 'grid', gap: '0.2rem', fontSize: '0.85rem', color: 'var(--text-secondary)' };
const btn = { padding: '0.5rem 0.9rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--accent-purple)', background: 'transparent', color: 'var(--text-color)', cursor: 'pointer', font: 'inherit' };
const btnMain = { ...btn, background: 'var(--accent-purple)', color: '#fff' };
const input = { width: '100%', boxSizing: 'border-box', minWidth: 0 };
const fmtBig = (n) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);

// Live events and the city goal.
function LiveControls() {
  const [st, setSt] = useState(null);
  const [minutes, setMinutes] = useState(15);
  const [form, setForm] = useState({ title: '', target: '', reward_min: 30, hours: 24 });
  const [msg, setMsg] = useState('');
  const load = useCallback(() => api.get('/admin/snow/live').then(({ data }) => setSt(data)).catch((e) => setMsg(formatApiError(e, 'Could not load the live events.'))), []);
  useEffect(() => { load(); const id = setInterval(load, 30000); return () => clearInterval(id); }, [load]);
  const post = async (url, body, ok) => {
    setMsg('');
    try { await api.post(url, body); setMsg(ok); load(); } catch (e) { setMsg(formatApiError(e, 'That did not work.')); }
  };
  if (!st) return msg ? <div style={{ marginBottom: '1rem' }}>{msg}</div> : null;
  const left = st.live ? Math.max(1, Math.ceil((st.live.until_ms - Date.now()) / 60000)) : 0;
  const g = st.goal;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
      <div style={card}>
        <h3 style={{ margin: 0, fontSize: '1.2rem' }}>Live event</h3>
        <div style={sub}>{st.live ? <>Now: <b>{st.live.name}</b>, {left} min left.</> : 'Nothing running. Starting one tells every open page at once.'}</div>
        <label style={{ ...field, marginBottom: '0.8rem' }}>
          Minutes (1 to {st.max_min})
          <input type="number" min={1} max={st.max_min} value={minutes} onChange={(e) => setMinutes(e.target.value)} style={{ ...input, maxWidth: '8rem' }} />
        </label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          {st.events.map((ev) => (
            <button key={ev.kind} type="button" style={btn} title={ev.desc}
              onClick={() => post('/admin/snow/live', { kind: ev.kind, minutes: Number(minutes) }, `${ev.name} started.`)}>
              {ev.name}
            </button>
          ))}
          {st.live && <button type="button" style={btn} onClick={() => post('/admin/snow/live', { kind: null }, 'Event stopped.')}>Stop</button>}
        </div>
        <div style={{ ...sub, marginBottom: 0, marginTop: '0.8rem' }}>
          {st.events.map((ev) => <div key={ev.kind}><b>{ev.name}</b>: {ev.desc}</div>)}
        </div>
      </div>
      <div style={card}>
        <h3 style={{ margin: 0, fontSize: '1.2rem' }}>City goal</h3>
        {g ? (
          <>
            <div style={sub}>
              <b>{g.title}</b>: {fmtBig(g.progress)} / {fmtBig(g.target)} snow ({Math.min(100, Math.floor((g.progress / g.target) * 100))}%),
              {Date.now() < g.until_ms ? ` until ${DAY.format(new Date(g.until_ms))}.` : ' time is up.'} Reward {g.reward_min} min of each player's production.
            </div>
            <button type="button" style={btn} onClick={() => post('/admin/snow/goal', { clear: true }, 'Goal removed.')}>Remove goal</button>
          </>
        ) : <div style={sub}>Everyone's snow counts toward one target; when it is reached, each player claims the reward once.</div>}
        <form
          style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.6rem', marginTop: '0.8rem' }}
          onSubmit={(e) => { e.preventDefault(); post('/admin/snow/goal', { title: form.title, target: Number(form.target), reward_min: Number(form.reward_min), hours: Number(form.hours) }, 'Goal set.'); }}
        >
          <label style={{ ...field, gridColumn: '1 / -1' }}>Name<input style={input} value={form.title} maxLength={80} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Καθαρό Σύνταγμα" /></label>
          <label style={field}>Target snow<input style={input} type="number" min={1} value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} /></label>
          <label style={field}>Reward (minutes of production)<input style={input} type="number" min={1} max={240} value={form.reward_min} onChange={(e) => setForm({ ...form, reward_min: e.target.value })} /></label>
          <label style={field}>Runs for (hours)<input style={input} type="number" min={1} value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} /></label>
          <div style={{ alignSelf: 'end' }}><button type="submit" style={btnMain}>{g ? 'Replace goal' : 'Set goal'}</button></div>
        </form>
      </div>
      <StrikeCard strike={st.strike} post={post} />
      <MarketCard />
      <PaperCard />
      {msg && <div aria-live="polite" style={{ gridColumn: '1 / -1', color: 'var(--text-secondary)' }}>{msg}</div>}
    </div>
  );
}

// The Helpers' strike: the union opens, the strike runs (helpers paid only the tier's share), then it ends.
// Times are typed in this browser's clock (Athens for the storytellers); changing them keeps the members.
const local = (ms) => (ms ? new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
function StrikeCard({ strike: k, post }) {
  const [f, setF] = useState({ open: local(k?.open_ms), from: local(k?.from_ms), until: local(k?.until_ms), close: local(k?.close_ms) });
  const ms = (v) => new Date(v).getTime();
  return (
    <div style={card}>
      <h3 style={{ margin: 0, fontSize: '1.2rem' }}>Helpers' strike</h3>
      <div style={sub}>
        {k ? <>Union opens {DAY.format(new Date(k.open_ms))}; strike {DAY.format(new Date(k.from_ms))} to {DAY.format(new Date(k.until_ms))}; the Elysium closes {DAY.format(new Date(k.close_ms ?? k.until_ms))}. {k.members} of {k.players} playing characters joined: pay {Math.round(k.pay * 100)}%.</>
          : 'Players join a union for a dues payment; the more join, the better the strike pays. After it they take the dues back with the union share on top.'}
      </div>
      <form
        style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.6rem' }}
        onSubmit={(e) => { e.preventDefault(); post('/admin/snow/strike', { open_ms: ms(f.open), from_ms: ms(f.from), until_ms: ms(f.until), close_ms: f.close ? ms(f.close) : undefined }, 'Strike saved.'); }}
      >
        <label style={field}>Union opens<input style={input} type="datetime-local" required value={f.open} onChange={(e) => setF({ ...f, open: e.target.value })} /></label>
        <label style={field}>Strike starts<input style={input} type="datetime-local" required value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></label>
        <label style={field}>Strike ends<input style={input} type="datetime-local" required value={f.until} onChange={(e) => setF({ ...f, until: e.target.value })} /></label>
        <label style={field}>Elysium closes (blank: strike end)<input style={input} type="datetime-local" value={f.close} onChange={(e) => setF({ ...f, close: e.target.value })} /></label>
        <div style={{ alignSelf: 'end', display: 'flex', gap: '0.5rem' }}>
          <button type="submit" style={btnMain}>{k ? 'Save times' : 'Set strike'}</button>
          {k && <button type="button" style={btn} onClick={() => post('/admin/snow/strike', { clear: true }, 'Strike removed.')}>Remove</button>}
        </div>
      </form>
    </div>
  );
}


// Το Χρηματιστήριο του Αγίου Κάιν (services/snowMarket.js): when it opens and when Santa Caine closes it
// (everyone cashed out, Touchstone gifts start working), a storytellers' headline that moves one stock or
// all of them, and taking a player's company off the board (its holders are paid at the current price).
const xmasEve = () => { const y = new Date().getFullYear(); return `${y}-12-25T00:00`; };
// Σοφοκλέους Street Journal (back/services/snowPaper.js): the market's newspaper, posted by the
// bot to the Discord news channel after every Athens midnight (job 'snow-paper') and once more,
// as the final edition, when the market closes. Preview it here; "Send" posts last night's
// edition (or the final one) again, e.g. after a Discord failure.
function PaperCard() {
  const [img, setImg] = useState(null);
  const [ai, setAi] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => () => img && URL.revokeObjectURL(img), [img]);
  const preview = async (at) => {
    setBusy(true); setMsg('');
    try {
      const res = await api.get('/admin/snow/paper.png', { params: { at, ai: ai ? 1 : 0 }, responseType: 'blob', timeout: 90000 });
      setImg(URL.createObjectURL(res.data));
      if (ai && res.headers['x-paper-ai'] !== '1') setMsg('Gemini did not answer: this is the template wording.');
    } catch (e) { setMsg(formatApiError(e, 'No edition to show yet.')); }
    setBusy(false);
  };
  const send = async () => {
    if (!window.confirm('Post last night\'s edition (or the final one, if the market has closed) to the Discord news channel now?')) return;
    setBusy(true); setMsg('');
    try {
      const { data } = await api.post('/admin/snow/paper/send', { ai }, { timeout: 90000 });
      setMsg(`Posted ${data.final ? 'the final edition' : `issue ${data.issue}`}: ${data.title}`);
    } catch (e) { setMsg(formatApiError(e, 'Could not post it.')); }
    setBusy(false);
  };
  return (
    <div style={card}>
      <h3 style={{ margin: 0, fontSize: '1.2rem' }}>Σοφοκλέους Street Journal</h3>
      <div style={sub}>The market&apos;s newspaper: the bot posts the day&apos;s front page to the Discord news channel after every midnight while the market is open, and a final edition when it closes. Gemini writes the words; the numbers are the market&apos;s.</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
        <button type="button" style={btn} disabled={busy} onClick={() => preview('now')}>Preview tonight so far</button>
        <button type="button" style={btn} disabled={busy} onClick={() => preview('last')}>Preview last night&apos;s</button>
        <button type="button" style={btnMain} disabled={busy} onClick={send}>Send last night&apos;s now</button>
        <label style={{ display: 'flex', gap: '0.3rem', alignItems: 'center', fontSize: '0.85rem' }}>
          <input type="checkbox" checked={ai} onChange={(e) => setAi(e.target.checked)} /> Gemini words
        </label>
        {busy && <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Printing...</span>}
      </div>
      {msg && <div aria-live="polite" style={{ marginTop: '0.6rem', color: 'var(--text-secondary)' }}>{msg}</div>}
      {img && (
        <a href={img} target="_blank" rel="noreferrer" style={{ display: 'block', marginTop: '0.8rem' }}>
          <img src={img} alt="Σοφοκλέους Street Journal front page preview" style={{ width: '100%', maxWidth: 600, border: '1px solid var(--glass-border)' }} />
        </a>
      )}
    </div>
  );
}

function MarketCard() {
  const [st, setSt] = useState(null);
  const [f, setF] = useState(null);
  const [shock, setShock] = useState({ t: '', pct: 10, text: '' });
  const [msg, setMsg] = useState('');
  const load = useCallback(() => api.get('/admin/snow/market').then(({ data }) => {
    setSt(data);
    setF((cur) => cur || { open: data.market ? local(data.market.open_ms) : local(Date.now()), close: data.market ? local(data.market.close_ms) : xmasEve() });
  }).catch((e) => setMsg(formatApiError(e, 'Could not load the market.'))), []);
  useEffect(() => { load(); }, [load]);
  const post = async (body, ok) => {
    setMsg('');
    try { await api.post('/admin/snow/market', body); setMsg(ok); load(); } catch (e) { setMsg(formatApiError(e, 'That did not work.')); }
  };
  if (!st || !f) return msg ? <div style={card}>{msg}</div> : null;
  const m = st.market;
  const ms = (v) => new Date(v).getTime();
  return (
    <div style={card}>
      <h3 style={{ margin: 0, fontSize: '1.2rem' }}>Stock market (Χρηματιστήριο του Αγίου Κάιν)</h3>
      <div style={sub}>
        {m ? <>Opens {DAY.format(new Date(m.open_ms))}; Santa Caine closes it {DAY.format(new Date(m.close_ms))}: every position is cashed out and the Touchstone gifts start working.{st.closed ? ' It has closed and paid everyone.' : ''}</>
          : 'Not set: the tab is hidden. Every clan is a gift company; players trade, found companies, gift their Touchstones and follow each other. Profits and losses count on the board.'}
      </div>
      {!st.closed && (
        <form style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.6rem' }}
          onSubmit={(e) => { e.preventDefault(); post({ open_ms: ms(f.open), close_ms: ms(f.close) }, 'Market times saved.'); }}>
          <label style={field}>Opens<input style={input} type="datetime-local" required value={f.open} onChange={(e) => setF({ ...f, open: e.target.value })} /></label>
          <label style={field}>Santa Caine closes it<input style={input} type="datetime-local" required value={f.close} onChange={(e) => setF({ ...f, close: e.target.value })} /></label>
          <div style={{ alignSelf: 'end', display: 'flex', gap: '0.5rem' }}>
            <button type="submit" style={btnMain}>{m ? 'Save times' : 'Open the market'}</button>
            {m && <button type="button" style={btn} onClick={() => post({ clear: true }, 'Market hidden.')}>Hide</button>}
          </div>
        </form>
      )}
      {st.stocks.length > 0 && !st.closed && (
        <form style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.6rem', marginTop: '1rem' }}
          onSubmit={(e) => { e.preventDefault(); post({ shock: { t: shock.t || null, pct: Number(shock.pct) / 100, text: shock.text } }, 'Headline out: the price moves over the next minutes.'); }}>
          <label style={{ ...field, gridColumn: '1 / -1' }}>Breaking headline (players see it on top of the market)
            <input style={input} value={shock.text} maxLength={160} required onChange={(e) => setShock({ ...shock, text: e.target.value })} placeholder="Η ΑΑΔΕ σφράγισε την αποθήκη της Ventrue Toys" />
          </label>
          <label style={field}>Stock
            <select style={input} value={shock.t} onChange={(e) => setShock({ ...shock, t: e.target.value })}>
              <option value="">The whole market</option>
              {st.stocks.map((x) => <option key={x.t} value={x.t}>{x.t}: {x.name}</option>)}
            </select>
          </label>
          <label style={field}>Move (%, -50 to 50)<input style={input} type="number" min={-50} max={50} value={shock.pct} onChange={(e) => setShock({ ...shock, pct: e.target.value })} /></label>
          <div style={{ alignSelf: 'end' }}><button type="submit" style={btnMain}>Publish headline</button></div>
        </form>
      )}
      {st.stocks.length > 0 && !st.closed && (
        <div style={{ ...sub, marginTop: '1rem', marginBottom: 0 }}>
          Declare a bankruptcy (shareholders lose everything, bondholders get 40% back, insured players are paid; a clan or city company is relisted at 100, a player company leaves the board). A company also goes bust by itself at 40 or under.
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.3rem' }}>
            {st.stocks.map((x) => (
              <button key={x.t} type="button" style={btn} title={x.name}
                onClick={() => window.confirm(`Declare ${x.name} (${x.t}) bankrupt? This cannot be undone.`) && post({ bust: x.t }, `${x.t} went bankrupt.`)}>
                {x.t} {x.p.toFixed(0)}{x.risk > 0.5 ? ' (at risk)' : ''}
              </button>
            ))}
          </div>
        </div>
      )}
      {st.stocks.some((x) => x.kind === 'co') && !st.closed && (
        <div style={{ ...sub, marginTop: '1rem', marginBottom: 0 }}>
          Player companies:
          {st.stocks.filter((x) => x.kind === 'co').map((x) => (
            <div key={x.t} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginTop: '0.3rem' }}>
              <span>{x.t}: {x.name} ({x.founder_name})</span>
              <button type="button" style={btn} onClick={() => post({ delist: x.t }, `${x.t} delisted; its holders were paid.`)}>Delist</button>
            </div>
          ))}
        </div>
      )}
      {msg && <div aria-live="polite" style={{ marginTop: '0.6rem', color: 'var(--text-secondary)' }}>{msg}</div>}
    </div>
  );
}
