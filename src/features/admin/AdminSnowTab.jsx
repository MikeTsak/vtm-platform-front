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
import CasinoDaysEditor, { CAROL_DAYS } from './CasinoDaysEditor';
import { loadFont } from '../../components/snowArt';

const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Athens' });

export default function AdminSnowTab() {
  const [enabled, setEnabled] = useState(null);
  const [season, setSeason] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [page, setPage] = useState('court'); // which stats: the season ('court') or the Haven weekend ('haven')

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
        <div style={{ background: 'var(--glass-inset)', padding: '1.2rem 1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)' }}>
          <h3 style={{ margin: 0, fontSize: '1.2rem' }}>{season ? `Season ${season.key} ends in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}` : 'Season'}</h3>
          <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.3rem' }}>
            {season && <>The game closes on {DAY.format(season.ends)} (Athens time) by itself, switch or no switch, and the top 3 become past champions. </>}
            Switching the snow off closes it sooner; switching it back on keeps everyone's snow. If the switch is left on, the snow comes back on 1 December with a fresh board.
          </div>
        </div>
      </div>
      <LiveControls />
      <div style={{ marginBottom: '1.5rem', display: 'grid', gap: '0.75rem' }}><CasinoDaysEditor /><CasinoDaysEditor kind={CAROL_DAYS} /></div>
      {msg && <div aria-live="polite" style={{ marginBottom: '1rem', color: 'var(--text-secondary)' }}>{msg}</div>}
      <div role="tablist" aria-label="Stats" style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
        {[['court', 'Η Χειμερινή Αυλή'], ['haven', 'Το Haven']].map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={page === id} onClick={() => setPage(id)} style={page === id ? btnMain : btn}>{label}</button>
        ))}
      </div>
      {/* both stay mounted: the season page also feeds the switch and the season card above */}
      <div hidden={page !== 'court'}><StatsTab endpoint="/admin/snow/stats" defaultTitle="Η Χειμερινή Αυλή" seasonal theme="snow" onData={onData} /></div>
      <div hidden={page !== 'haven'}><StatsTab endpoint="/admin/snow/haven/stats" defaultTitle="Το Haven" seasonal theme="snow" /></div>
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

