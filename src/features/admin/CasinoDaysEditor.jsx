// src/features/admin/CasinoDaysEditor.jsx
//
// The days Mike's Casino opens in the snow game (Athens dates, app_settings
// snow_casino_days via /api/admin/snow/casino-days). Admin > Snow and the admin
// Calendar both show this editor over the one list, so they always agree;
// onChange lets the Calendar redraw its day markers.
import React, { useEffect, useState } from 'react';
import api, { formatApiError } from '../../core/api';

const FMT = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const btn = { padding: '0.35rem 0.7rem', borderRadius: 'var(--radius-md)', border: '1px solid #d4af37', background: 'transparent', color: 'var(--text-color)', cursor: 'pointer', font: 'inherit' };

export default function CasinoDaysEditor({ onChange }) {
  const [days, setDays] = useState(null);
  const [add, setAdd] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    let alive = true;
    api.get('/admin/snow/casino-days')
      .then(({ data }) => { if (alive) { setDays(data.days); onChange?.(data.days); } })
      .catch((e) => alive && setMsg(formatApiError(e, 'Could not load the casino days.')));
    return () => { alive = false; };
  }, [onChange]);

  const save = async (next) => {
    setMsg('');
    try {
      const { data } = await api.post('/admin/snow/casino-days', { days: next });
      setDays(data.days);
      onChange?.(data.days);
    } catch (e) { setMsg(formatApiError(e, 'Could not save the casino days.')); }
  };

  return (
    <div style={{ padding: '0.75rem', background: 'var(--glass-inset)', borderRadius: 'var(--radius-sm)', display: 'grid', gap: '0.5rem' }}>
      <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
        <span className="material-symbols-outlined" style={{ fontSize: '16px', color: '#d4af37' }}>diamond</span>
        Mike's Casino days
      </div>
      <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
        A Casino tab opens in the snow game for the whole day (Athens time). Players bet the snow they hold; wins and losses move their board total.
      </div>
      {days && (days.length ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
          {days.map((d) => (
            <span key={d} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.2rem 0.5rem', border: '1px solid #d4af37', borderRadius: '999px', fontSize: '0.85rem' }}>
              {FMT.format(new Date(`${d}T12:00:00Z`))}
              <button type="button" onClick={() => save(days.filter((x) => x !== d))} aria-label={`Remove ${d}`} style={{ border: 0, background: 'none', color: 'inherit', cursor: 'pointer', padding: 0, display: 'inline-flex' }}>
                <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>close</span>
              </button>
            </span>
          ))}
        </div>
      ) : <div style={{ fontSize: '0.85rem' }}>No casino days set.</div>)}
      <form onSubmit={(e) => { e.preventDefault(); if (add && days) { save([...days, add]); setAdd(''); } }} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
        <input type="date" value={add} onChange={(e) => setAdd(e.target.value)} aria-label="Add a casino day" style={{ minWidth: 0 }} />
        <button type="submit" style={btn} disabled={!add || !days}>Add day</button>
      </form>
      {msg && <div aria-live="polite" style={{ fontSize: '0.85rem', color: 'var(--color-error)' }}>{msg}</div>}
    </div>
  );
}
