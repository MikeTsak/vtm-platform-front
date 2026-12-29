import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../core/api';
import { retainerDots, unfilledRetainerDots } from '../../utils/retainerDots';
import styles from '../../styles/character/RetainerDotsCard.module.css';

/**
 * Who fills the character's Retainers dots, and how many still wait for someone.
 * `reminder`: only the line about dots left to build, nothing when there are none.
 */
export default function RetainerDotsCard({ character, sheet, reminder = false }) {
  const [retainers, setRetainers] = useState(null);
  const id = character?.id;

  useEffect(() => {
    if (!id) return undefined;
    let active = true;
    api.get(`/characters/${id}/retainers`)
      .then((r) => { if (active) setRetainers(Array.isArray(r.data) ? r.data : []); })
      .catch(() => {}); // the card just keeps its plain link
    return () => { active = false; };
  }, [id]);

  const dots = retainerDots(sheet);
  const left = retainers ? unfilledRetainerDots(sheet, retainers) : 0;
  const state = { character, sheet };
  const waiting = left > 0 && (
    <p className={styles.note}>
      {left === 1 ? '1 Retainers dot has' : `${left} Retainers dots have`} nobody yet.
      {' '}Build a new retainer or raise one you have: it is free.
    </p>
  );

  if (reminder) {
    return waiting && (
      <div className={styles.reminder}>
        {waiting}
        <Link className={styles.link} to="/retainers" state={state}>Go to Retainers</Link>
      </div>
    );
  }

  return (
    <section className={styles.card} aria-label="Retainers">
      <div className={styles.head}>
        <h4 className={styles.title}>Retainers</h4>
        {dots > 0 && <span className={styles.count}>{dots} {dots === 1 ? 'dot' : 'dots'}</span>}
      </div>
      {retainers?.length > 0 && (
        <ul className={styles.list}>
          {retainers.map((r) => (
            <li key={r.id}>
              <Link className={styles.person} to="/retainers" state={{ ...state, preselectRetainerId: r.id }}>
                <span className={styles.name}>{r.name}</span>
                <span className={styles.tier}>Tier {r.tier}{r.sheet?.isGhoul ? ', ghoul' : ''}{r.sheet?.starter ? ', yours to build' : ''}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {waiting}
      {left < 0 && (
        <p className={styles.note}>
          They need {-left} more Retainers {left === -1 ? 'dot' : 'dots'} than this sheet holds. A Storyteller should check it.
        </p>
      )}
      <Link className={styles.link} to="/retainers" state={state}>
        {left > 0 ? 'Build a retainer' : retainers?.length ? 'Manage retainers' : 'Recruit a retainer'}
      </Link>
    </section>
  );
}
