import React from 'react';
import { Link } from 'react-router-dom';
import themeStyles from '../../styles/NewsThemes.module.css';

const OUTLET = '/news/outlet/luben';
const RAIL = [
  ['Videos', 'play_circle'], ['Nerdcult', 'theaters'], ['Abaluben', 'sports_soccer'],
  ['Hot', 'local_fire_department'], ['Memes', 'mood'], ['Stories', 'web_stories'],
];

// Lightning bolt from luben.tv's icon, as a gradient disc. Shared by the rail and bylines.
export function LubenBolt({ size = 36 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 58 58" aria-hidden="true">
      <defs>
        <linearGradient id="lubenBoltGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#b32089" />
          <stop offset="1" stopColor="#e72429" />
        </linearGradient>
      </defs>
      <circle cx="29" cy="29" r="29" fill="url(#lubenBoltGrad)" />
      <path fill="#fff" d="M39.69 28.11h-7.38l2.04-15.97C28.97 18 23.69 23.74 18.29 29.62h7.38l-2.04 15.97c5.38-5.86 10.66-11.6 16.06-17.48z" />
    </svg>
  );
}

// Page chrome that mirrors luben.tv: black icon rail on the left, black top bar
// with the centred logo, content to the right.
export default function LubenShell({ theme, activeCategory = '', children }) {
  const active = activeCategory.toUpperCase();
  return (
    <div className={themeStyles.lubenShell}>
      <nav className={themeStyles.lubenRail} aria-label="Luben sections">
        <div className={themeStyles.lubenRailInner}>
          <Link to={OUTLET} title="Luben" className={themeStyles.lubenRailBolt}><LubenBolt size={38} /></Link>
          <Link to={OUTLET} title="Home" aria-label="Home" className={themeStyles.lubenRailLink}>
            <span className="material-symbols-outlined">home</span>
          </Link>
          {RAIL.map(([label, icon]) => (
            <Link
              key={label}
              to={`${OUTLET}?cat=${label}`}
              title={label}
              aria-label={label}
              className={`${themeStyles.lubenRailLink} ${active === label.toUpperCase() ? themeStyles.lubenRailActive : ''}`}
            >
              <span className="material-symbols-outlined">{icon}</span>
            </Link>
          ))}
        </div>
      </nav>
      <div className={themeStyles.lubenMain}>
        <div className={themeStyles.lubenBar}>
          <Link to={OUTLET}><img src={theme.logo} alt={theme.name} className={themeStyles.lubenLogo} /></Link>
        </div>
        {children}
      </div>
    </div>
  );
}
