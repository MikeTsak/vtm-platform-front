// src/components/SnowGamePanels.jsx
//
// Two tabs of the snow game window (SnowGame.jsx): Badges (achievements +
// Diablerie) and the Χειμερινή Αυλή (board, clans, past champions, gifting).
// Rules live on the server (back/services/snowGame.js, routes/snow.js).
import React, { useEffect, useRef, useState } from 'react';
import api, { formatApiError } from '../core/api';
import { ToolIcon, fmtSnow } from './snowArt';
import css from '../styles/SnowGame.module.css';

export function BadgesPanel({ gs, run, setGs, onToast }) {
  const open = gs.achievements.filter((a) => !a.secret);
  const secret = gs.achievements.filter((a) => a.secret);
  const earned = open.filter((a) => a.earned).length;
  const found = secret.filter((a) => a.earned).length;
  const canDiablerie = gs.prestige_next > gs.prestige;
  const pct = (lvl) => Math.round(lvl * gs.prestige_bonus * 100);
  const gain = Math.max(0, gs.prestige_next - gs.prestige);
  // Levels come from snow cleared this winter (the board total), not the snow you hold now.
  const from = Math.max(gs.prestige, gs.prestige_next);
  const lo = from ** 3 * gs.prestige_unit; // season total where the current level starts
  const hi = gs.prestige_after;
  const bar = Math.max(0, Math.min(100, ((gs.total - lo) / (hi - lo)) * 100)) || 0;
  const worth = gain >= Math.max(1, gs.prestige); // at least doubles it (the first level always counts)
  const [heirs, setHeirs] = useState([]);
  const [heir, setHeir] = useState('');
  const [willNote, setWillNote] = useState(''); // optional message left with the will
  useEffect(() => {
    if (gs.practice) return undefined;
    let alive = true;
    api.get('/snow/players').then(({ data }) => { if (alive) setHeirs(data.players); }).catch(() => {});
    return () => { alive = false; };
  }, [gs.practice]);
  const willOk = heir !== '' && gs.balance >= gs.gift_min;
  const aade = heir === 'aade';
  const who = willOk && !aade ? heirs.find((p) => String(p.id) === heir) : null;
  const [asking, setAsking] = useState(false); // the "are you sure" window
  const diablerie = () => {
    setAsking(false);
    run(async () => {
      try {
        const { data } = await api.post('/snow/diablerie', who ? { heir: Number(heir), note: willNote } : aade ? { heir: 'aade' } : {});
        setGs(data);
        setHeir('');
        setWillNote('');
        onToast(`Diablerie! Blood Potency ${data.prestige}: +${Math.round(data.blood_bonus * 100)}% to everything${data.will ? `, ${fmtSnow(data.will)} snow left to ${who?.name || 'your heir'}` : aade ? ', the rest went to ΑΑΔΕ' : ''}`);
      } catch (e) { onToast(formatApiError(e, 'The Diablerie failed.')); }
    });
  };
  const bond = (x) => run(async () => {
    try {
      const { data } = await api.post('/snow/perk', { id: x.id });
      setGs(data);
      onToast(`Blood Bond: ${x.name}`);
    } catch (e) { onToast(formatApiError(e, 'The bond did not take.')); }
  });
  return (
    <div className={css.paper}>
      <h3 className={css.boardTitle}>Επιτεύγματα {earned}/{open.length}</h3>
      <p className={css.mine}>Each one: +1% to everything. Now x{gs.mult.toFixed(2)} in total.</p>
      <ul className={css.badges}>
        {open.map((a) => (
          <li key={a.id} className={a.earned ? css.badgeOn : ''} title={a.desc}>
            <span className="material-symbols-outlined">{a.earned ? 'workspace_premium' : 'lock'}</span>
            <b>{a.earned ? a.name : '???'}</b>
            <small>{a.desc}</small>
          </li>
        ))}
      </ul>
      <h3 className={css.boardTitle}>Μυστικά {found}/{secret.length}</h3>
      <p className={css.mine}>Hidden until you stumble on one. They do not count toward the +1% per badge: each one adds +{pct(1)}% to your Diablerie bonus instead.</p>
      <ul className={css.badges}>
        {secret.map((a) => (
          <li key={a.id} className={a.earned ? css.badgeOn : ''} title={a.desc}>
            <span className="material-symbols-outlined">{a.earned ? 'visibility' : 'help'}</span>
            <b>{a.name}</b>
            <small>{a.desc}</small>
          </li>
        ))}
      </ul>
      <div className={css.diablerie}>
        <h3 className={css.boardTitle}>Diablerie</h3>
        <p>
          Blood Potency <b>{gs.prestige}</b>: +{Math.round(gs.blood_bonus * 100)}% to everything{found ? ` (${pct(found)}% of it from secret badges)` : ''}.
          Each level is +{pct(1)}%, and it comes from the snow you have <b>cleared this winter</b> (your Χειμερινή Αυλή total, {fmtSnow(gs.total)}), not the snow you hold now.
        </p>
        <div className={css.goalBar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(bar)} title={`${fmtSnow(gs.total)} / ${fmtSnow(hi)}`}><i style={{ width: `${bar}%` }} /></div>
        <p className={css.mine}>Level {from + 1} at {fmtSnow(hi)} cleared ({fmtSnow(Math.max(0, hi - gs.total))} to go).</p>
        {canDiablerie ? (
          <p>
            Drink now: Blood Potency <b>{gs.prestige} &rarr; {gs.prestige_next}</b>, +{pct(gain)}% to everything and {gain} blood.
            {' '}{worth ? <b>Good time: it at least doubles your Blood Potency.</b> : 'A small gain: waiting until it doubles is usually better.'}
          </p>
        ) : <p>Nothing to gain yet: keep clearing snow.</p>}
        {!gs.practice && (
          <fieldset className={css.will}>
            <legend>Διαθήκη: leave the snow you hold to</legend>
            <div className={css.willList} role="radiogroup" aria-label="Heir">
              {[{ id: '', name: 'Nobody (it is lost)' }, { id: 'aade', name: 'ΑΑΔΕ (all of it)' }, ...heirs].map((p) => {
                const off = p.playing === false;
                return (
                  <button
                    key={p.id} type="button" role="radio" aria-checked={heir === String(p.id)} disabled={off}
                    className={`${css.willPick} ${heir === String(p.id) ? css.willOn : ''}`} onClick={() => setHeir(String(p.id))}
                  >
                    <span>{p.name}</span>
                    {off && <small>has not found the snow yet</small>}
                  </button>
                );
              })}
            </div>
            {heir !== '' && heir !== 'aade' && gs.balance < gs.gift_min && <small>You hold too little snow to leave a will.</small>}
            {who && (
              <input
                type="text" value={willNote} maxLength={200} onChange={(e) => setWillNote(e.target.value)}
                placeholder="Add a message to the will (optional)" aria-label="Message for your heir" style={{ width: '100%', marginTop: '.5em' }}
              />
            )}
          </fieldset>
        )}
        <button type="button" className={css.bigBtn} disabled={!canDiablerie} onClick={() => setAsking(true)}>Commit Diablerie</button>
      </div>
      {asking && (
        <DiablerieAsk
          gs={gs} gain={gain} pct={pct} worth={worth} who={who} aade={aade}
          onYes={diablerie} onNo={() => setAsking(false)}
        />
      )}
      <div className={css.diablerie}>
        <h3 className={css.boardTitle}>Blood Bond</h3>
        <p>Every Diablerie level is a drop of blood to spend on perks that last all winter. You have <b>{gs.blood}</b>.</p>
        <ul className={css.perks}>
          {gs.perks.map((x) => {
            const locked = x.needs && !gs.perks.find((y) => y.id === x.needs)?.owned;
            const can = (x.repeat || !x.owned) && !locked && gs.blood >= x.cost;
            const done = x.owned && !x.repeat;
            return (
              <li key={x.id}>
                <button type="button" className={`${css.perk} ${x.owned ? css.perkOn : ''}`} disabled={!can} onClick={() => bond(x)} title={x.desc}>
                  <span className="material-symbols-outlined">{x.owned ? 'bloodtype' : locked ? 'lock' : 'water_drop'}</span>
                  <b>{x.name}{x.repeat && x.rank > 0 ? ` (rank ${x.rank})` : ''}</b>
                  <small>{x.desc}</small>
                  <em>{done ? 'bonded' : `${x.cost} blood`}</em>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

// The "are you sure" window for Diablerie: what you get, what goes, what stays.
// Cancel has the focus, so a stray Enter never drinks.
function DiablerieAsk({ gs, gain, pct, worth, who, aade, onYes, onNo }) {
  const noRef = useRef(null);
  useEffect(() => { noRef.current?.focus(); }, []);
  const owned = (id) => gs.perks.find((x) => x.id === id)?.owned;
  const multAfter = (gs.mult / (1 + gs.blood_bonus)) * (1 + gs.blood_bonus + gain * gs.prestige_bonus);
  const keepPct = owned('keep_helpers_3') ? 30 : owned('keep_helpers_2') ? 15 : owned('keep_helpers') ? 5 : 0;
  const snow = Math.floor(gs.balance);
  const fate = who
    ? `Left to ${who.name} in your will (ΑΑΔΕ keeps ${Math.round(gs.gift_tax * 100)}%)`
    : aade ? 'All of it goes to ΑΑΔΕ, who will not say thank you' : 'Lost';
  const stop = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onNo(); } };
  return (
    <div className={css.askBack} onClick={onNo} onKeyDown={stop} role="presentation">
      <div className={css.ask} role="alertdialog" aria-modal="true" aria-labelledby="dia-title" onClick={(e) => e.stopPropagation()}>
        <h3 id="dia-title"><span className="material-symbols-outlined" aria-hidden="true">water_drop</span> Commit Diablerie</h3>
        <dl className={css.askGain}>
          <dt>Blood Potency</dt><dd>{gs.prestige} &rarr; <b>{gs.prestige_next}</b></dd>
          <dt>Everything</dt><dd>x{gs.mult.toFixed(2)} &rarr; <b>x{multAfter.toFixed(2)}</b></dd>
          <dt>Blood to spend</dt><dd>+<b>{gain}</b></dd>
        </dl>
        {!worth && <p className={css.askWarn}>A small gain. Waiting until it doubles your Blood Potency is usually better.</p>}
        <div className={css.askCols}>
          <div className={css.askLose}>
            <h4>You lose</h4>
            <ul>
              <li>Your snow: {snow > 0 ? `${fmtSnow(snow)}. ` : ''}{fate}</li>
              <li>{keepPct ? `All helpers but ${keepPct}% of each` : 'All helpers'}</li>
              <li>{owned('keep_upgrades') ? 'All helper upgrades but the first two of each helper' : 'All helper upgrades'}</li>
              <li>Your tool{owned('blower_start') ? ' (back to the Φυσητήρας του Κακού Λύκου)' : owned('steak_start') ? ' (back to the Steak του Σερίφη)' : owned('shovel_start') ? ' (back to the Φτυάρι της Νεκρόπολης)' : owned('spade_start') ? ' (back to the Hecata Spade)' : ''}</li>
            </ul>
          </div>
          <div className={css.askKeep}>
            <h4>You keep</h4>
            <ul>
              <li>Χειμερινή Αυλή total: {fmtSnow(gs.total)}</li>
              <li>Every badge</li>
              <li>Blood Bond perks and your blood</li>
            </ul>
          </div>
        </div>
        <div className={css.askBtns}>
          <button type="button" ref={noRef} className={css.askNo} onClick={onNo}>Not yet</button>
          <button type="button" className={css.bigBtn} onClick={onYes}>Drink</button>
        </div>
      </div>
    </div>
  );
}

export function CourtPanel({ gs, run, setGs, onToast }) {
  const [court, setCourt] = useState(null);
  const [players, setPlayers] = useState([]);
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [secret, setSecret] = useState(false); // send as a secret admirer
  const [note, setNote] = useState('');          // optional comment for the receiver
  const gifters = players.filter((p) => p.playing);

  useEffect(() => {
    let alive = true;
    api.get('/snow/court').then(({ data }) => { if (alive) setCourt(data); }).catch(() => {});
    api.get('/snow/players').then(({ data }) => { if (alive) setPlayers(data.players); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const send = (e) => {
    e.preventDefault();
    const who = players.find((p) => String(p.id) === to);
    run(async () => {
      try {
        const { data } = await api.post('/snow/gift', { to: Number(to), amount: Number(amount), secret, note });
        setGs(data);
        setAmount('');
        setNote('');
        onToast(gs.aade ? `${fmtSnow(data.landed)} snow sent to ${who?.name || 'them'} from ΕΣΠΑ` : `${fmtSnow(data.landed)} snow sent to ${who?.name || 'them'} (ΑΑΔΕ kept ${Math.round(gs.gift_tax * 100)}%)`);
      } catch (err) {
        if (err?.response?.data?.helpers) setGs(err.response.data);
        onToast(formatApiError(err, 'The gift got lost in the snow.'));
      }
    });
  };

  return (
    <>
      <div className={css.paper}>
        <h3 className={css.boardTitle}>Χειμερινή Αυλή {gs.season}</h3>
        {gs.practice
          ? <p className={css.hiddenNote}>Storyteller practice save: unranked, off this board{gs.aade ? '. You are ΕΣΠΑ.' : ", and it can't send gifts."}</p>
          : gs.hidden && <p className={css.hiddenNote}>Your character is hidden from the court, so you play unranked and stay off this board.</p>}
        {gs.board.length === 0 ? <p>Nobody has cleared any snow yet.</p> : (
          <ol className={css.board}>
            {gs.board.map((b) => (
              <li key={b.rank} className={b.me ? css.me : undefined}>
                <span className={css.rank}>{b.rank}</span>
                <span className={css.boardTool}><ToolIcon tier={b.tool} /></span>
                <span className={css.name}>{b.name}</span>
                <span>{fmtSnow(b.total)}</span>
              </li>
            ))}
          </ol>
        )}
        <p className={css.mine}>
          Cleared this winter: <b>{fmtSnow(gs.total)}</b>{gs.my_rank ? ` · rank #${gs.my_rank}` : ''}
        </p>
      </div>

      {court?.clans?.length > 0 && (
        <div className={css.paper}>
          <h3 className={css.boardTitle}>Clans</h3>
          <ol className={css.board}>
            {court.clans.map((c, i) => (
              <li key={c.clan}>
                <span className={css.rank}>{i + 1}</span>
                <span className={css.name}>{c.clan} <small>({c.players})</small></span>
                <span>{fmtSnow(c.total)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {court?.champions?.length > 0 && (
        <div className={css.paper}>
          <h3 className={css.boardTitle}>Past champions</h3>
          {court.champions.map((c) => (
            <p key={c.season} className={css.mine}>
              <b>{c.season}:</b> {c.top.map((t, i) => `${i + 1}. ${t.name}`).join(' · ')}
            </p>
          ))}
        </div>
      )}

      {(!gs.practice || gs.aade) && <form className={css.paper} onSubmit={send}>
        <h3 className={css.boardTitle}>Send snow</h3>
        <p className={css.mine}>
          {gs.aade
            ? 'ΕΣΠΑ: any amount, any time, no tax, and it costs nothing. They get a gift card from ΕΣΠΑ.'
            : <>Up to {fmtSnow(gs.gift_max)} (10% of yours), one gift an hour. ΑΑΔΕ keeps {Math.round(gs.gift_tax * 100)}%.
              Gifts can be spent but never count on the board.</>}
        </p>
        {gifters.length === 0 ? <p className={css.mine}>Nobody else has found the snow game yet.</p> : (
          <div className={css.giftRow}>
            <select value={to} onChange={(e) => setTo(e.target.value)} aria-label="Send to" required>
              <option value="">To...</option>
              {gifters.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input
              type="number" inputMode="numeric" min={gs.gift_min} max={gs.aade ? 1e15 : gs.gift_max} step="1" value={amount}
              onChange={(e) => setAmount(e.target.value)} placeholder="snow" aria-label="Amount of snow" required
            />
            <button type="submit" className={css.bigBtn} disabled={!gs.aade && (gs.gift_wait_s > 0 || gs.gift_max < gs.gift_min)}>
              {!gs.aade && gs.gift_wait_s > 0 ? `${Math.ceil(gs.gift_wait_s / 60)} min` : 'Send'}
            </button>
          </div>
        )}
        {gifters.length > 0 && (
          <input
            type="text" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)}
            placeholder="Add a comment (optional)" aria-label="Comment for the receiver" style={{ width: '100%', marginTop: '.5em' }}
          />
        )}
        {gifters.length > 0 && (
          <label className={css.mine} style={{ display: 'flex', alignItems: 'center', gap: '.5em' }}>
            <input type="checkbox" checked={secret} onChange={(e) => setSecret(e.target.checked)} />
            Secret admirer (they won't be told it was you)
          </label>
        )}
      </form>}

    </>
  );
}
