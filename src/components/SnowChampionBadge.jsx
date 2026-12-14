// src/components/SnowChampionBadge.jsx
//
// A small badge on the character page for every snow game season this
// character finished in the top 3 (GET /api/snow/champion/:id, routes/snow.js:
// the board closes on 8 January). Renders nothing for everyone else.
import React, { useEffect, useState } from 'react';
import api from '../core/api';

const PLACE = { 1: ['1st', '#ffd23f'], 2: ['2nd', '#d9dde3'], 3: ['3rd', '#e8a46b'] };

export default function SnowChampionBadge({ charId }) {
  const [podiums, setPodiums] = useState([]);
  useEffect(() => {
    if (!charId) return undefined;
    let alive = true;
    api.get(`/snow/champion/${charId}`)
      .then(({ data }) => { if (alive) setPodiums(data.podiums || []); })
      .catch(() => {});
    return () => { alive = false; };
  }, [charId]);
  if (!podiums.length) return null;
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '6px' }}>
      {podiums.map((p) => {
        const [label, color] = PLACE[p.rank] || [`${p.rank}th`, '#fff'];
        return (
          <span
            key={p.season}
            title={`Snowed-in Athens ${p.season}: ${label} place on the Χειμερινή Αυλή`}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '2px 8px', borderRadius: '999px',
              fontSize: '0.8rem', fontWeight: 600, color: '#1e1b2e', background: color, border: '2px solid #1e1b2e',
            }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>ac_unit</span>
            Snow {label} {p.season}
          </span>
        );
      })}
    </span>
  );
}
