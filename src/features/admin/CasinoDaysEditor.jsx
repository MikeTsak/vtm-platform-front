// src/features/admin/CasinoDaysEditor.jsx
//
// A list of Athens dates a snow-game event opens on: Mike's Casino (the
// default, app_settings snow_casino_days via /api/admin/snow/casino-days),
// Κάλαντα (CAROL_DAYS: snow_carol_days) or Κατάβαση στην Πάρνηθα (SKI_DAYS: snow_ski_days).
// Admin > Snow and the admin Calendar both show these editors over the same
// lists, so they always agree; onChange lets the Calendar redraw its day markers.
import React, { useEffect, useState } from 'react';
import api, { formatApiError } from '../../core/api';

const FMT = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export const CASINO_DAYS = {
  endpoint: '/admin/snow/casino-days',
  title: "Mike's Casino days",
  icon: 'diamond',
  color: '#d4af37',
  desc: 'A Casino tab opens in the snow game for the whole day (Athens time). Players bet the snow they hold; wins and losses move their board total.',
  noun: 'casino',
};
export const CAROL_DAYS = {
  endpoint: '/admin/snow/carol-days',
  title: 'Κάλαντα days',
  icon: 'music_note',
  color: '#7dd3fc',
  desc: "A Κάλαντα tab opens in the snow game for the whole day (Athens time): players go from haven to haven playing carols (Piano Tiles) for treats of snow, once per haven per night.",
  noun: 'carol',
};
export const SKI_DAYS = {
  endpoint: '/admin/snow/ski-days',
  title: 'Κατάβαση στην Πάρνηθα days',
  icon: 'downhill_skiing',
  color: '#ff9f68',
  desc: 'A ski run opens in the snow game for the whole day (Athens time): an endless run down Πάρνηθα with the sunrise right behind, next to a chill Θηριάνθρωπος. The first three runs of the day pay snow, and it counts for the season board.',
  noun: 'ski',
};

export default function CasinoDaysEditor({ onChange, kind = CASINO_DAYS }) {
  const { endpoint, title, icon, color, desc, noun } = kind;
  const [days, setDays] = useState(null);
  const [add, setAdd] = useState('');
  const [msg, setMsg] = useState('');
  const btn = { padding: '0.35rem 0.7rem', borderRadius: 'var(--radius-md)', border: `1px solid ${color}`, background: 'transparent', color: 'var(--text-color)', cursor: 'pointer', font: 'inherit' };

  useEffect(() => {
    let alive = true;
    api.get(endpoint)
      .then(({ data }) => { if (alive) { setDays(data.days); onChange?.(data.days); } })
      .catch((e) => alive && setMsg(formatApiError(e, `Could not load the ${noun} days.`)));
    return () => { alive = false; };
  }, [onChange, endpoint, noun]);

  const save = async (next) => {
    setMsg('');
    try {
      const { data } = await api.post(endpoint, { days: next });
      setDays(data.days);
      onChange?.(data.days);
    } catch (e) { setMsg(formatApiError(e, `Could not save the ${noun} days.`)); }
  };

  return (
    <div style={{ padding: '0.75rem', background: 'var(--glass-inset)', borderRadius: 'var(--radius-sm)', display: 'grid', gap: '0.5rem' }}>
      <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
        <span className="material-symbols-outlined" style={{ fontSize: '16px', color }}>{icon}</span>
        {title}
      </div>
      <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{desc}</div>
      {days && (days.length ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
          {days.map((d) => (
            <span key={d} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.2rem 0.5rem', border: `1px solid ${color}`, borderRadius: '999px', fontSize: '0.85rem' }}>
              {FMT.format(new Date(`${d}T12:00:00Z`))}
              <button type="button" onClick={() => save(days.filter((x) => x !== d))} aria-label={`Remove ${d}`} style={{ border: 0, background: 'none', color: 'inherit', cursor: 'pointer', padding: 0, display: 'inline-flex' }}>
                <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>close</span>
              </button>
            </span>
          ))}
        </div>
      ) : <div style={{ fontSize: '0.85rem' }}>No {noun} days set.</div>)}
      <form onSubmit={(e) => { e.preventDefault(); if (add && days) { save([...days, add]); setAdd(''); } }} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
        <input type="date" value={add} onChange={(e) => setAdd(e.target.value)} aria-label={`Add a ${noun} day`} style={{ minWidth: 0 }} />
        <button type="submit" style={btn} disabled={!add || !days}>Add day</button>
      </form>
      {msg && <div aria-live="polite" style={{ fontSize: '0.85rem', color: 'var(--color-error)' }}>{msg}</div>}
    </div>
  );
}
