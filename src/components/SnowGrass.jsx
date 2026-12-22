// src/components/SnowGrass.jsx
//
// 25 December: the snow game is closed, go touch some grass (user 12-22). The field talks the
// player out of it twice, then gives in and lets them collect blades, which buy better tools and
// helpers that graze by themselves (snowGame.js GRASS_TOOLS, GRASS_HELPERS); everyone is on a
// leaderboard. The server keeps the count (/api/snow/grass); the snow save is untouched. In the snow game's doodle look (SnowGame.module.css), in green; the field itself is snowLawn.js.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import api from '../core/api';
import { fmtSnow } from './snowArt';
import { makeLawn } from './snowLawn';
import { Herd, Icon, TOOL_IDS } from './grassArt';
import { sfx } from './snowSynth';
import game from '../styles/SnowGame.module.css';
import css from '../styles/SnowGrass.module.css';

const FLUSH_MS = 1000;
const BOARD_MS = 15000;
const rateText = (n) => (n < 10 ? String(n) : fmtSnow(n)); // 0.5 is not 0
const WARNINGS = ["Oh no. Don't do it.", "No, don't do it!"];
// what the field says once you have touched this many blades
const LINES = [
  [1, 'You did it. You touched grass.'],
  [25, "It's green. It's soft. It's outside."],
  [100, 'A hundred blades. Your family is asking where you are.'],
  [500, 'This is not what we meant by touching grass.'],
  [1000, 'A thousand. That is a lawn. Please go eat something.'],
  [5000, 'There is real grass, you know. It is free.'],
  [25000, 'The goats of Parnitha are filing a complaint.'],
  [150000, 'You have cleared the National Garden. The ducks are upset.'],
  [1000000, 'A million blades. Go hug someone. Merry Christmas.'],
  [100000000, 'That was all the grass in Attica. The goats have unionised.'],
  [10000000000, 'There is no grass left in Europe. Please, dinner is getting cold.'],
];

function Board() {
  const [board, setBoard] = useState(null);
  useEffect(() => {
    let alive = true;
    const load = () => api.get('/snow/grass/board').then(({ data }) => { if (alive) setBoard(data.board); }).catch(() => { /* the next poll tries again */ });
    load();
    const id = setInterval(load, BOARD_MS);
    return () => { alive = false; clearInterval(id); };
  }, []);
  return (
    <div className={game.paper}>
      <h3 className={game.boardTitle}>Who touched the most grass</h3>
      <ol className={game.board}>
        {(board || []).map((b) => (
          <li key={b.rank} className={b.me ? game.me : ''}>
            <span className={game.rank}>{b.rank}</span>
            <span className={game.boardTool}><Icon id={TOOL_IDS[b.tool]} /></span>
            <span className={css.name}>{b.name}</span>
            <b>{fmtSnow(b.grass)}</b>
          </li>
        ))}
      </ol>
      {!board && <p>Counting blades...</p>}
    </div>
  );
}

export default function SnowGrass({ gr, setGr, sound, onClose }) {
  const [extra, setExtra] = useState(0);     // blades the server has not answered for yet
  const [warned, setWarned] = useState(() => (gr.grass > 0 ? WARNINGS.length : 0)); // been here before: no more warnings
  const [pops, setPops] = useState([]);      // the tool and "+n" where the player touched
  const [tab, setTab] = useState('shop');
  const [, tick] = useState(0);
  const pending = useRef({ n: 0, blades: 0 });
  const chain = useRef(Promise.resolve());   // one request at a time, so replies land in order
  const key = useRef(0);
  const windowRef = useRef(null);
  const canvasRef = useRef(null);
  const lawn = useRef(null);

  const report = useCallback((buy) => {
    chain.current = chain.current.then(async () => {
      const { n, blades } = pending.current;
      if (!n && !buy) return;
      pending.current = { n: 0, blades: 0 };
      try {
        const { data } = await api.post('/snow/grass', { count: n, ...(buy ? { buy } : {}) });
        setGr((g) => ({ ...g, ...data, at: Date.now() }));
      } catch { /* those blades blew away */ }
      setExtra((x) => x - blades);
    });
    return chain.current;
  }, [setGr]);

  useEffect(() => {
    // what the helpers did since the page loaded; in the chain, so no report lands in between
    chain.current = chain.current.then(() => api.get('/snow/grass')).then(({ data }) => setGr({ ...data, at: Date.now() })).catch(() => { /* keep what we have */ });
    const id = setInterval(() => report(), FLUSH_MS);
    return () => { clearInterval(id); report(); };
  }, [report, setGr]);
  useEffect(() => {
    if (!gr.rate) return undefined;
    const id = setInterval(() => tick((v) => v + 1), 200); // the helpers' blades, counted live
    return () => clearInterval(id);
  }, [gr.rate]);
  useEffect(() => {
    lawn.current = makeLawn(canvasRef.current, !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    return () => lawn.current.stop();
  }, []);
  useEffect(() => {
    windowRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const tool = gr.tools[gr.tool];
  const next = gr.tools[gr.tool + 1];
  const grazed = gr.at ? gr.rate * (Date.now() - gr.at) / 1000 : 0; // since the last reply
  const total = gr.grass + extra + grazed;
  const balance = gr.balance + extra + grazed;

  const at = (e) => { const r = canvasRef.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const touch = (e) => {
    if (warned < WARNINGS.length) { setWarned(warned + 1); lawn.current.flinch(); sfx('thunk', sound); return; }
    const { w, h } = lawn.current.size();
    let [x, y] = e.detail ? at(e) : [w * (0.2 + Math.random() * 0.6), h * (0.6 + Math.random() * 0.25)]; // detail 0: the keyboard
    y = Math.max(y, h * 0.64); // a click on the sky reaches for the horizon
    lawn.current.cut(x, y, gr.tool);
    pending.current.n += 1;
    pending.current.blades += gr.touch;
    setExtra((v) => v + gr.touch);
    sfx('crunch', sound);
    key.current += 1;
    setPops((p) => [...p.slice(-7), { key: key.current, x, y, id: tool.id, per: gr.touch }]);
  };
  const buy = (what) => { sfx('chime', sound); report(what); };

  const says = total > 0 ? LINES.findLast(([n]) => total >= n)[1] : warned ? WARNINGS[warned - 1] : null;

  return (
    <div className={`${game.backdrop} no-print`} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={windowRef} tabIndex={-1} className={`${game.window} ${css.window} ${total > 0 ? css.wide : ''}`} role="dialog" aria-modal="true" aria-label="Go touch some grass">
        <header className={game.top}>
          <h2>Go touch some grass</h2>
          <button type="button" className={game.iconBtn} onClick={onClose} aria-label="Close" title="Close">
            <span className="material-symbols-outlined">close</span>
          </button>
        </header>
        <p className={game.paper}>The snow game is closed. It's Christmas! Go touch some grass. The snow is back tomorrow.</p>
        <div className={total > 0 ? game.layout : ''}>
          <div className={total > 0 ? `${game.left} ${css.left}` : ''}>
            <div className={css.lawn}>
              <button type="button" className={css.field} onClick={touch} aria-label="Touch the grass"
                onPointerMove={(e) => lawn.current.point(...at(e))} onPointerDown={(e) => lawn.current.point(...at(e))}
                onPointerLeave={() => lawn.current.leave()} onPointerUp={(e) => { if (e.pointerType !== 'mouse') lawn.current.leave(); }}>
                <canvas ref={canvasRef} aria-hidden="true" />
              </button>
              <Herd crew={gr.helpers.map((h, n) => [h.id, gr.crew[n].owned])} />
              <div className={css.sayRow} role="status">{says && <p key={says} className={css.says}>{says}</p>}</div>
              {pops.map((p) => (
                <span key={p.key} className={css.pop} style={{ left: p.x, top: p.y }} aria-hidden="true"
                  onAnimationEnd={(e) => { if (e.target === e.currentTarget) setPops((all) => all.filter((o) => o.key !== p.key)); }}>
                  <Icon id={p.id} />+{fmtSnow(p.per)}
                </span>
              ))}
            </div>
            {total > 0 && (
              <div className={game.counter}>
                <b>{fmtSnow(balance)}</b>
                <span>{Math.floor(balance) === 1 ? 'blade of grass' : 'blades of grass'}</span>
                <small>{rateText(gr.rate)}/s from helpers &middot; {fmtSnow(gr.touch)} per touch</small>
                {gr.balance !== gr.grass && <small>{fmtSnow(total)} touched in total</small>}
              </div>
            )}
          </div>
          {total > 0 && (
            <div>
              <div className={game.tabs} role="tablist">
                <button type="button" role="tab" aria-selected={tab === 'shop'} className={tab === 'shop' ? game.tabOn : ''} onClick={() => setTab('shop')}>Helpers</button>
                <button type="button" role="tab" aria-selected={tab === 'board'} className={tab === 'board' ? game.tabOn : ''} onClick={() => setTab('board')}>Leaderboard</button>
              </div>
              {tab === 'board' ? <Board /> : (
                <ul className={game.list}>
                  <li>
                    {next ? (
                      <button type="button" className={`${game.row} ${css.tool} ${balance >= next.price ? game.rowCan : ''}`} onClick={() => buy(true)} disabled={balance < next.price}>
                        <span className={game.icon}><Icon id={next.id} /></span>
                        <span className={game.rowText}><b>{next.name}</b><small>{next.per} blades per touch (now {tool.per})</small><em>{fmtSnow(next.price)}</em></span>
                        <span className={game.inHand}>your tool</span>
                      </button>
                    ) : (
                      <div className={`${game.row} ${game.rowOwned}`}>
                        <span className={game.icon}><Icon id={tool.id} /></span>
                        <span className={game.rowText}><b>{tool.name}</b><small>{tool.per} blades per touch. It does not get better than this.</small></span>
                      </div>
                    )}
                  </li>
                  {gr.helpers.map((h, i) => {
                    const { owned, price } = gr.crew[i];
                    const can = balance >= price;
                    return (
                      <li key={h.id}>
                        <button type="button" className={`${game.row} ${can ? game.rowCan : ''}`} onClick={() => buy(h.id)} disabled={!can}>
                          <span className={game.icon}><Icon id={h.id} /></span>
                          <span className={game.rowText}><b>{h.name}</b><small>{h.lore}</small><em>+{rateText(h.rate)}/s each &middot; {fmtSnow(price)}</em></span>
                          <span className={game.owned}>{owned}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
