// src/pages/Home.jsx
import React, { useEffect, useState, useRef, useContext } from 'react';
import api from '../core/api';
import { getPushSettings } from '../utils/push';
import NotificationSettings from '../features/notification/NotificationSettings';
import { Link, useNavigate, Navigate } from 'react-router-dom';
import { Skeleton } from 'boneyard-js/react';
import { motion } from 'framer-motion';
import styles from '../styles/Home.module.css';
import Avatar from '../components/Avatar';
import GoogleAd from '../components/GoogleAd';
import ClanSymbol from '../components/ClanSymbol';
import ClanTextLogo from '../components/ClanTextLogo';
import { symlogo, textlogo, symlogoWhite, textlogoWhite, clanTint, clanBackground } from '../data/clans';
import { factionLogo } from '../data/factions';
import { AuthCtx } from '../core/AuthContext';
import { roleFlags } from '../core/useRole';
import { useTheme } from '../core/ThemeContext';
import Loading from '../ui/Loading';
import { useSnow, toggleSnow } from '../components/Snowfall';
import { formatAthensWeekdayDate } from '../utils/dateFormatter';
import ElysiumInvitationModal from '../features/court/ElysiumInvitation';
import { resolveDesign, surfaceBackground, greekAttrs } from '../features/court/elysiumPresets';

const cleanTitle = (t) => (t ? t.replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '').replace(/modern\s*day\s*event/gi, 'Elysium').replace(/[-—]/g, ':').trim() : '');

/* ── Relative time ──────────────────────────────────────────────── */
const formatTimestamp = (ts) => {
  if (!ts) return '';
  const date = new Date(ts);
  if (isNaN(date.getTime())) return '';
  const diff = Math.round((Date.now() - date.getTime()) / 1000);
  if (diff < 60)   return 'Just now';
  if (diff < 3600) return `${Math.round(diff / 60)}m ago`;
  if (diff < 86400)return `${Math.round(diff / 3600)}h ago`;
  return date.toLocaleDateString('en-GB', { month: 'short', day: 'numeric' });
};

function niceDate(d) {
  if (!d) return 'None';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return 'None';
  return formatAthensWeekdayDate(dt);
}

function getDtBadgeClass(status) {
  const s = (status || '').toLowerCase();
  if (s.includes('approved') || s.includes('resolved')) return styles.badgeApproved;
  if (s.includes('reject')) return styles.badgeRejected;
  if (s.includes('scene')) return styles.badgeNeedsScene;
  if (s.includes('review')) return styles.badgeReview;
  return styles.badgePending;
}


/* ── Countdown Hook ─────────────────────────────────────────────── */
function useCountdown(targetDate) {
  const [now, setNow] = useState(() => new Date().getTime());
  useEffect(() => {
    const int = setInterval(() => setNow(new Date().getTime()), 1000);
    return () => clearInterval(int);
  }, []);

  if (!targetDate) return { isPast: true, days: 0, hours: 0, mins: 0 };
  const diff = new Date(targetDate).getTime() - now;
  if (diff <= 0) return { isPast: true, days: 0, hours: 0, mins: 0 };

  return {
    isPast: false,
    days: Math.floor(diff / (1000 * 60 * 60 * 24)),
    hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
    mins: Math.floor((diff / (1000 * 60)) % 60)
  };
}

/* ── Shatter constants (Premonitions) ───────────────────────────── */
const GRID_COLS = 12, GRID_ROWS = 16, TOTAL_MS = 1500;
const rnd = (a, b) => a + Math.random() * (b - a);

function makeShardPoly(cell) {
  const { left, top, width, height } = cell;
  const cx = left + width / 2, cy = top + height / 2;
  const n = Math.floor(rnd(5, 9)), pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd(-0.25, 0.25);
    const r = rnd(0.35, 0.55) * Math.min(width, height);
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  const vw = window.innerWidth, vh = window.innerHeight;
  return pts.map(([x, y]) => `${(x / vw) * 100}vw ${(y / vh) * 100}vh`).join(', ');
}

/* ── Nav card data ──────────────────────────────────────────────── */
const NAV_CARDS = [
  { to: '/character', icon: 'bloodtype', title: 'Character',    sub: 'Sheet & XP', img: 'marble_char'        },
  { to: '/downtimes', icon: 'schedule', title: 'Downtimes',   sub: 'Monthly Actions', img: 'marble_down'    },
  { to: '/schrecknet', icon: 'terminal', title: 'SchreckNet',   sub: 'Everything here is safe.', img: 'marble_schreck'},
  { to: '/surfaceweb', icon: 'language', title: 'Surface Web',  sub: 'Be careful, you are not safe.', img: 'marble_surface'},
  { to: '/domains',   icon: 'account_balance', title: 'Domains',      sub: 'Territory Map', img: 'marble_domains'     },
  { to: '/boons',     icon: 'handshake', title: 'Boons',        sub: 'Blood Registry', img: 'marble_boons'    },
  { to: '/court/coteries', icon: 'groups', title: 'Coteries', sub: 'Manage Group', img: 'marble_coteries'     },
  { to: '/court/hierarchy', icon: 'gavel', title: 'Court',  sub: 'Hierarchy', img: 'marble_court'         },
  { to: '/news',      icon: 'article', title: 'News',          sub: 'Archive', img: 'marble_news'           },
  { to: '/retainers', icon: 'person_add', title: 'Retainers',  sub: 'Manage Servants', img: 'marble_retainers' },
];

/* ── Mini Split Damage Bar ──────────────────────────────────────── */
function MiniVtmBar({ label, sup, agg, max }) {
  const safeMax = Math.max(1, Number(max) || 5);
  const aggCount = Math.min(Number(agg) || 0, safeMax);
  const supCount = Math.min(Number(sup) || 0, safeMax - aggCount);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', background: 'var(--bg-color)', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '0.8rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>
        <span>{label}</span>
        <span>{safeMax - (aggCount + supCount)} / {safeMax}</span>
      </div>
      <div style={{ display: 'flex', gap: '4px' }}>
        {Array.from({ length: safeMax }).map((_, i) => {
          const isAgg = i < aggCount;
          const isSup = !isAgg && i < aggCount + supCount;
          return (
            <div key={i} style={{
              flex: 1, height: '24px', borderRadius: '3px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid var(--border-color)',
              color: isAgg ? 'var(--tint)' : isSup ? '#ccc' : 'transparent',
              fontWeight: 800,
              fontFamily: 'monospace',
              fontSize: '16px',
              lineHeight: 1
            }}>
              {isAgg ? 'X' : isSup ? '/' : ''}
            </div>
          );
        })}
      </div>
    </div>
  );
}


export default function Home() {
  const { user: authUser } = useContext(AuthCtx);
  const [me, setMe] = useState(() => authUser);
  const [ch, setCh] = useState(null);
  const [quota, setQuota] = useState({ used: 0, limit: 3 });
  // The coming Elysium and this character's invitation (routes/elysium.js).
  const [elysium, setElysium] = useState(null);
  const [showInvite, setShowInvite] = useState(false);
  const [loading, setLoading] = useState(true);
  const [recentDowntimes, setRecentDowntimes] = useState([]);
  const [recentChats, setRecentChats] = useState([]);
  const [recentNews, setRecentNews] = useState([]);
  const [fetchError, setFetchError] = useState(null);
  const [threatLevel, setThreatLevel] = useState(1);
  
  // Push Notifications State
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushLoading, setPushLoading] = useState(true);
  const [notifPanelOpen, setNotifPanelOpen] = useState(false);
  const notifSupported = 'serviceWorker' in navigator && 'PushManager' in window;

  // Theme is owned app-wide by ThemeProvider (src/core/ThemeContext.jsx), it
  // applies data-theme / --tint on every route and syncs with the server. Here
  // we only read the current value and drive the picker below.
  const { theme: activeTheme, setTheme: handleThemeChange } = useTheme();
  const snow = useSnow();
  const [isShattering, setIsShattering] = useState(false);
  const [clickPoint, setClickPoint] = useState(null);
  const [shards, setShards] = useState([]);
  const [activeFeedTab, setActiveFeedTab] = useState('whispers');
  const overlayRef = useRef(null);
  const nav = useNavigate();

  const eventCd = useCountdown(elysium?.event?.date);

  /* ── Shatter trigger ── */
  const handlePremonitionClick = (e) => {
    e.preventDefault();
    if (isShattering) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) { nav('/premonitions'); return; }
    setClickPoint({ x: e.clientX, y: e.clientY });
    setIsShattering(true);
    setTimeout(() => nav('/premonitions'), TOTAL_MS);
  };

  useEffect(() => {
    if (!isShattering || !clickPoint || !overlayRef.current) return;
    const rect  = overlayRef.current.getBoundingClientRect();
    const cellW = rect.width / GRID_COLS, cellH = rect.height / GRID_ROWS;
    const far   = Math.max(
      Math.hypot(clickPoint.x - rect.left,  clickPoint.y - rect.top),
      Math.hypot(clickPoint.x - rect.right, clickPoint.y - rect.bottom)
    );
    const list = [];
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const cell = { left: rect.left + c * cellW, top: rect.top + r * cellH, width: cellW, height: cellH };
        const dx = (cell.left + cellW / 2) - clickPoint.x;
        const dy = (cell.top + cellH / 2) - clickPoint.y;
        const d  = Math.hypot(dx, dy);
        const delay = (d / far) * 0.35;
        const force = (far - d) / far;
        list.push({
          poly: makeShardPoly(cell),
          style: {
            '--delay':  `${delay}s`,
            '--x':      `${dx * (force * 2.7 + 0.8) + rnd(-14, 14)}px`,
            '--y':      `${dy * (force * 2.7 + 0.8) + rnd(-14, 14)}px`,
            '--rotate': `${(Math.random() - 0.5) * 560}deg`,
            '--scale':  0.8 + Math.random() * 0.35,
            '--tint':   Math.random() < 0.45 ? 'rgba(170,255,240,0.06)' : 'rgba(255,255,255,0.04)',
            '--edge':   Math.random() < 0.6  ? 'rgba(140,255,230,0.55)' : 'rgba(220,240,255,0.42)',
          },
        });
      }
    }
    setShards(list);
  }, [isShattering, clickPoint]);

  useEffect(() => {
    if (authUser && !me) {
      setMe(authUser);
    }
  }, [authUser, me]);

  const isAdmin = roleFlags(authUser).isAdmin || roleFlags(me).isAdmin;
  // Admins have no player home; to see it as a player, use debug login.
  useEffect(() => {
    if (!loading && isAdmin) {
      nav('/admin', { replace: true });
    }
  }, [loading, isAdmin, nav]);

  // Strip admin-theme when the player Home is rendered so the purple admin
  // glass never leaks into the player experience.
  useEffect(() => {
    document.documentElement.classList.remove('admin-theme');
  }, []);

  /* ── Data fetch ── */
  useEffect(() => {
    setLoading(true);
    let live = true;
    (async () => {
      try {
        const res = await api.get('/home/bootstrap');
        if (!live) return;

        const data = res.data;
        if (data.user) {
          setMe(data.user);
        }

        const character = data.character || null;
        setCh(character);

        if (data.dashboard) {
          const d = data.dashboard;
          setQuota(d.quota || { used: 0, limit: 3 });
          setRecentDowntimes(d.downtimes || []);
          setRecentChats(d.chats || []);
          setRecentNews(d.news || []);
          if (d.banner?.masquerade_threat_level) {
            setThreatLevel(d.banner.masquerade_threat_level);
          }
        }
        
        // Fetch push settings
        if (notifSupported) {
          try {
            const pushData = await getPushSettings();
            if (live) setPushEnabled(Object.values(pushData || {}).some(Boolean)); // lit if any category is on
          } catch (e) {
            console.warn('Failed to load push settings', e);
          } finally {
            if (live) setPushLoading(false);
          }
        } else {
          if (live) setPushLoading(false);
        }
      } catch (error) {
        if (live) setFetchError('Failed to load portal data.');
      } finally {
        if (live) setLoading(false);
      }
    })();
  }, [nav]);

  // A new, unread invitation opens itself once. Every opening is logged server-side
  // (the Storytellers' invitation history shows who read it, when and how often).
  const openInvitation = (data = elysium) => {
    setShowInvite(true);
    if (!data?.event || data.status === 'pending') return;
    api.post(`/elysium/${data.event.id}/read`).catch(() => {});
    setElysium(e => (e ? { ...e, read: true } : e));
  };

  useEffect(() => {
    let live = true;
    api.get('/elysium/current').then(({ data }) => {
      if (!live) return;
      setElysium(data);
      if (data?.event && data.status !== 'pending' && !data.read) openInvitation(data);
    }).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentMe = me || authUser;
  const safeMe = currentMe || { display_name: '', id: '0', role: 'user', ui_sounds_enabled: true };
  const isCourtUser = roleFlags(safeMe).isCourt;

  const safeCh = ch || { name: '', clan: '', xp: 0, sheet: {} };

  if (!loading) {
    if (!currentMe) return <div className={styles.loadingScreen}>Please log in.</div>;
    if (!ch) return (
      <div className={styles.noCharPage}>
        <div className={styles.noCharCard}>
          <div className={styles.noCharRose}>🥀</div>
          <h2 className={styles.noCharTitle}>Welcome, {currentMe.display_name}</h2>
          <p className={styles.noCharSub}>
            You must present yourself before the gathered Kindred of Athens.<br/>
            Forge your identity. Claim your lineage.
          </p>
          <button className={styles.noCharBtn} onClick={() => nav('/make')}>
            Create Character
          </button>
        </div>
      </div>
    );
  }

  const clan        = (safeCh.clan || '').trim();
  const isMalkavian = clan.toLowerCase() === 'malkavian';
  const showCobweb  = isMalkavian;
  const quotaPct    = Math.min((quota.used / quota.limit) * 100, 100);

  const dynamicClanTint = clanTint(clan);

  let sheetObj = {};
  try {
    sheetObj = typeof safeCh.sheet === 'string' ? JSON.parse(safeCh.sheet) : (safeCh.sheet || {});
  } catch (_) {
    // ignore parse error
  }

  const renderDots = (value, max = 5) => {
    const v = Number(value) || 0;
    let dots = '';
    for (let i = 0; i < max; i++) dots += i < v ? '●' : '○';
    return dots;
  };

  const getHighestAttr = (sheet, list) => {
    if (!sheet?.attributes) return { name: list[0], value: 0 };
    let maxName = list[0];
    let maxVal = 0;
    for (const attr of list) {
      const v = Number(sheet.attributes[attr]) || 0;
      if (v >= maxVal) { maxVal = v; maxName = attr; }
    }
    return { name: maxName, value: maxVal };
  };

  const topPhys = getHighestAttr(sheetObj, ['Strength', 'Dexterity', 'Stamina']);
  const topSoc = getHighestAttr(sheetObj, ['Charisma', 'Manipulation', 'Composure']);
  const topMent = getHighestAttr(sheetObj, ['Intelligence', 'Wits', 'Resolve']);

  const latestChronicle = recentNews.find(n => n.theme === 'chronicle') || recentNews[0] || null;

  const clanBg = clanBackground(clan);

  // Construct Themes Array dynamically to insert Character's Clan
  const availableThemes = [
    { id: 'clan', label: clan ? `${clan}` : 'Default', sub: 'Bloodline', hex: dynamicClanTint, img: 'theme_clan', bgUrl: clanBg, icon: symlogoWhite(clan) },
    { id: 'camarilla', label: 'Camarilla', sub: 'Crimson', hex: '#8a0f1a', img: 'theme_camarilla', icon: factionLogo('Camarilla') },
    { id: 'schrecknet',  label: 'SchreckNet', sub: 'Blue', hex: '#0ea5e9', img: 'theme_schrecknet', icon: null },
    { id: 'anarch',      label: 'Anarch', sub: 'Gold', hex: '#ea580c', img: 'theme_anarch', icon: factionLogo('Anarch') },
    { id: 'Giannakis',      label: 'Giannakis', sub: 'Teal', hex: '#0d9488', img: 'theme_giannakis', icon: null },
  ];

  return (
    <Skeleton name="home-page" loading={loading}>
      <motion.main 
        className={styles.homePage}
        initial="hidden"
        animate="visible"
        variants={{
          hidden: { opacity: 0 },
          visible: { opacity: 1, transition: { staggerChildren: 0.1 } }
        }}
      >

      {/* ── SHATTER OVERLAY ── */}
      {isShattering && (
        <div
          className={styles.shatterOverlay}
          ref={overlayRef}
          style={{ '--click-x': `${clickPoint?.x}px`, '--click-y': `${clickPoint?.y}px` }}
        >
          <div className={styles.shatterImpact} />
          {shards.map((s, i) => (
            <div key={i} className={styles.shatterShard} style={s.style}>
              <div className={styles.shatterShape} style={{ clipPath: `polygon(${s.poly})` }} />
            </div>
          ))}
        </div>
      )}

      <div className={styles.dashboardLayout}>
        
        {/* ── LEFT MAIN COLUMN ── */}
        <div className={styles.mainColumn}>
          
          {/* 1. IDENTITY HEADER */}
          <motion.header 
            className={`${styles.identityHeader} ${clanBg ? 'clan-aesthetic-bg' : ''}`} 
            style={{ 
              '--dynamic-tint': dynamicClanTint,
              ...(clanBg ? { backgroundImage: `linear-gradient(135deg, color-mix(in srgb, var(--surface-color) 78%, rgba(10, 10, 15, 0.85)), color-mix(in srgb, var(--surface-color) 60%, rgba(10, 10, 15, 0.75))), url('${clanBg}')` } : {})
            }}
            variants={{
              hidden: { opacity: 0, y: 30, scale: 0.95 },
              visible: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 300, damping: 25 } }
            }}
          >
            {/* 5 Color Aesthetic Swatch Bar */}
            <div className="clan-palette-bar" style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 4, height: '5px' }}>
              <span title="Color 1: Primary Accent"></span>
              <span title="Color 2: Secondary Accent"></span>
              <span title="Color 3: Structural Outline"></span>
              <span title="Color 4: Wordmark and Highlight"></span>
              <span title="Color 5: Surface and Void"></span>
            </div>

            <span className={`${styles.corner} ${styles.cornerTL}`} />
            <span className={`${styles.corner} ${styles.cornerTR}`} />
            <span className={`${styles.corner} ${styles.cornerBL}`} />
            <span className={`${styles.corner} ${styles.cornerBR}`} />
            
            <div className={styles.headerInner}>
              <Avatar userId={safeMe.id} size={110} editable={true} />

              <div className={styles.clanRing} title={`Clan ${safeCh.clan || 'Caitiff'}`}>
                <ClanSymbol clan={safeCh.clan} size={50} />
              </div>

              <div className={styles.charHeaderLeft}>
                <h1 className={styles.charName}>{safeCh.name}</h1>
                <div className={styles.charMeta}>
                  <div className={styles.metaBadge}>
                    <ClanSymbol clan={safeCh.clan} size={16} style={{ marginRight: '4px', verticalAlign: 'middle' }} />
                    Clan {safeCh.clan || 'Caitiff'}
                  </div>
                  <div className={styles.metaBadge}>
                    <span className="material-symbols-outlined" style={{ fontSize: '1rem', marginRight: '4px', textTransform: 'none' }}>star</span>
                    XP
                  </div>
                  <span className={styles.statValue}>{safeCh.xp ?? 0}</span>
                </div>
              </div>

              <div className={styles.settingsIconsContainer} style={{ display: 'flex', gap: '12px', marginTop: '16px', justifyContent: 'flex-end' }}>
                {snow.available && (
                  <button
                    type="button"
                    title={`Snowfall ${snow.enabled ? 'ON' : 'OFF'}`}
                    aria-label={`Snowfall ${snow.enabled ? 'on' : 'off'}, click to toggle`}
                    aria-pressed={snow.enabled}
                    onClick={toggleSnow}
                    style={{
                      background: 'rgba(0,0,0,0.4)',
                      border: `1px solid ${snow.enabled ? 'var(--tint)' : 'var(--border-color)'}`,
                      color: snow.enabled ? 'var(--tint)' : 'var(--text-muted)',
                      borderRadius: '50%',
                      width: '48px',
                      height: '48px',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                      boxShadow: snow.enabled ? '0 0 10px var(--tint)' : 'none'
                    }}
                    data-cuelume-hover
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '1.2rem' }}>ac_unit</span>
                  </button>
                )}
                <button
                  title={`UI Sounds ${safeMe.ui_sounds_enabled !== false ? 'ON' : 'OFF'}`}
                  onClick={async () => {
                    const newVal = safeMe.ui_sounds_enabled === false ? true : false;
                    setMe(prev => ({ ...prev, ui_sounds_enabled: newVal }));
                    import('cuelume').then(({ setEnabled, play }) => {
                      setEnabled(newVal);
                      if (newVal) play('click');
                    });
                    try {
                      await api.patch('/users/me/ui_sounds', { ui_sounds_enabled: newVal });
                    } catch (e) {
                      console.error('Failed to update UI sounds setting', e);
                    }
                  }}
                  style={{
                    background: 'rgba(0,0,0,0.4)',
                    border: `1px solid ${safeMe.ui_sounds_enabled !== false ? 'var(--tint)' : 'var(--border-color)'}`,
                    color: safeMe.ui_sounds_enabled !== false ? 'var(--tint)' : 'var(--text-muted)',
                    borderRadius: '50%',
                    width: '48px',
                    height: '48px',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    boxShadow: safeMe.ui_sounds_enabled !== false ? '0 0 10px var(--tint)' : 'none'
                  }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '1.2rem' }}>
                    {safeMe.ui_sounds_enabled !== false ? 'volume_up' : 'volume_off'}
                  </span>
                </button>

                <button
                  type="button"
                  title="Notification settings"
                  aria-label="Notification settings"
                  onClick={() => setNotifPanelOpen(true)}
                  disabled={pushLoading}
                  style={{
                    background: 'rgba(0,0,0,0.4)',
                    border: `1px solid ${pushEnabled ? 'var(--tint)' : 'var(--border-color)'}`,
                    color: pushEnabled ? 'var(--tint)' : 'var(--text-muted)',
                    borderRadius: '50%',
                    width: '48px',
                    height: '48px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: pushLoading ? 'wait' : 'pointer',
                    transition: 'all 0.2s',
                    opacity: pushLoading ? 0.5 : 1,
                    WebkitTapHighlightColor: 'transparent',
                  }}
                  data-cuelume-hover
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '1.2rem', animation: pushLoading ? 'spin 1s linear infinite' : 'none' }}>
                    {pushLoading ? 'sync' : (pushEnabled ? 'notifications_active' : 'notifications_off')}
                  </span>
                </button>
                <NotificationSettings
                  open={notifPanelOpen}
                  onClose={() => setNotifPanelOpen(false)}
                  onChange={(st) => setPushEnabled(Object.values(st).some(Boolean))}
                />

                <button
                  type="button"
                  title="Download My Data (JSON)"
                  aria-label="Download My Data (JSON)"
                  onClick={async () => {
                    try {
                      const res = await api.get('/users/me/export', { responseType: 'blob' });
                      const url = URL.createObjectURL(res.data);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'erebus-portal-data.json';
                      document.body.appendChild(a);
                      a.click();
                      a.remove();
                      URL.revokeObjectURL(url);
                    } catch (e) {
                      console.error('Data export failed', e);
                    }
                  }}
                  style={{
                    background: 'rgba(0,0,0,0.4)',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-muted)',
                    borderRadius: '50%',
                    width: '48px',
                    height: '48px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    WebkitTapHighlightColor: 'transparent',
                  }}
                  data-cuelume-hover
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '1.2rem' }}>
                    download
                  </span>
                </button>
              </div>
            </div>

            <div className={styles.clanWatermark} aria-hidden>
              <ClanTextLogo clan={safeCh.clan} height={64} width={240} />
            </div>
            
            <div className={styles.quotaBar}>
              <span className={styles.quotaLabel}>ACTIONS THIS PERIOD</span>
              <div className={styles.quotaTrackWrapper}>
                <div className={styles.quotaTrack}>
                  <div className={styles.quotaFill} style={{ width: `${quotaPct}%` }} />
                </div>
                <span className={styles.quotaCount}>{quota.used} / {quota.limit} USED{quota.rejected > 0 ? ` + ${quota.rejected} REJECTED` : ''}</span>
              </div>
            </div>
          </motion.header>

          {fetchError && <div className={styles.errorBanner}>{fetchError}</div>}
          
          {threatLevel >= 4 && (
            <div style={{ background: '#ff5252', color: '#fff', padding: '12px', borderRadius: 'var(--radius-md)', marginBottom: '1.5rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px', boxShadow: '0 4px 15px rgba(255,82,82,0.4)', animation: 'pulse 2s infinite' }}>
              <span className="material-symbols-outlined">warning</span>
              <div>
                <div style={{ fontSize: '1.1rem' }}>MASQUERADE THREAT: {threatLevel === 5 ? 'CRITICAL (PURGE)' : 'HIGH ALERT'}</div>
                <div style={{ fontSize: '0.85rem', opacity: 0.9 }}>Second Inquisition activity is extremely high. Proceed with caution.</div>
              </div>
            </div>
          )}

          {/* 2. NEXT MODERN EVENT: the Keeper's Elysium */}
          <motion.section 
            className={styles.eventCard} 
            style={elysium?.invitation?.design
              ? (() => { const d = resolveDesign(elysium.invitation.design); return { background: surfaceBackground(d.banner, d.bannerImage), color: d.banner.ink }; })()
              : { backgroundImage: "url('/img/ui/newspaper_bg.webp')" }}
            variants={{
              hidden: { opacity: 0, x: -30 },
              visible: { opacity: 1, x: 0, transition: { type: 'spring', stiffness: 300, damping: 25 } }
            }}
          >
            <div className={styles.eventInfo}>
              <h3 className={styles.eventHeader}>NEXT ELYSIUM</h3>
              {!elysium?.event ? (
                <h2 className={styles.eventTitle}>No Current Event</h2>
              ) : elysium.status === 'pending' ? (
                // Nothing is announced yet: the date from the Calendar is all there is to show.
                <h2 className={styles.eventTitle}>{formatAthensWeekdayDate(elysium.event.date)}</h2>
              ) : (
                <h2 className={styles.eventTitle} {...greekAttrs(elysium.invitation?.name || cleanTitle(elysium.event.name))}>{elysium.invitation?.name || cleanTitle(elysium.event.name) || 'Elysium Gathering'}</h2>
              )}
              {elysium?.event && !eventCd.isPast && (
                <p className={styles.eventLocation} style={{ color: 'var(--tint)' }}>
                  Starts in: {eventCd.days}d {eventCd.hours}h {eventCd.mins}m
                </p>
              )}
              {elysium?.event && (
                <p className={styles.eventLocation} {...greekAttrs(elysium.invitation?.location)}>
                  {elysium.status === 'pending'
                    ? 'The name and venue have not yet been announced by the Keeper.'
                    : elysium.status === 'barred'
                      ? 'You have not been invited.'
                      : elysium.invitation?.location ? `Location: ${elysium.invitation.location}` : 'Location: revealed in the invitation'}
                </p>
              )}
            </div>
            {/* The button only exists once the Keeper has published an invitation. */}
            {elysium?.event && elysium.status !== 'pending' && (
              <button className={styles.rsvpBtn} onClick={() => openInvitation()} style={{ minHeight: '48px', minWidth: '120px', position: 'relative' }}>
                View Invitation
                {!elysium.read && <span aria-label="unread" style={{ position: 'absolute', top: 6, right: 6, width: 9, height: 9, borderRadius: '50%', background: '#ff5252', boxShadow: '0 0 8px #ff5252' }} />}
              </button>
            )}
          </motion.section>

          <ElysiumInvitationModal
            open={showInvite}
            onClose={() => setShowInvite(false)}
            invitation={elysium?.invitation}
            eventDate={elysium?.event?.date}
            guest={elysium?.character || { name: safeMe?.display_name }}
            barred={elysium?.status === 'barred'}
          />

          {/* 3. NAV GRID */}
          <motion.section 
            className={styles.navGrid}
            variants={{
              hidden: { opacity: 0 },
              visible: { opacity: 1, transition: { staggerChildren: 0.05 } }
            }}
          >
            {NAV_CARDS.map(({ to, icon, title, sub, img }) => (
              <motion.div 
                key={to}
                variants={{
                  hidden: { opacity: 0, scale: 0.8, y: 20 },
                  visible: { opacity: 1, scale: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 20 } }
                }}
                whileHover={{ scale: 1.05, y: -5 }}
                whileTap={{ scale: 0.95 }}
                style={{ display: 'flex' }}
              >
                <Link to={to} className={styles.navCard} style={{ '--card-bg': `url('/img/ui/${img}.webp')`, width: '100%' }}>
                  <div className={styles.navCardIcon}>
                    <span className="material-symbols-outlined" style={{ position: 'relative', zIndex: 2 }}>{icon}</span>
                  </div>
                  <span className={styles.navCardTitle} style={{ position: 'relative', zIndex: 2 }}>{title}</span>
                </Link>
              </motion.div>
            ))}
            {isCourtUser && (
              <motion.div
                variants={{
                  hidden: { opacity: 0, scale: 0.8, y: 20 },
                  visible: { opacity: 1, scale: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 20 } }
                }}
                whileHover={{ scale: 1.05, y: -5 }}
                whileTap={{ scale: 0.95 }}
                style={{ display: 'flex' }}
              >
                <Link to="/court/actions" className={styles.navCard} style={{ '--card-bg': `url('/img/ui/marble_court.webp')`, width: '100%' }}>
                  <div className={styles.navCardIcon}>
                    <span className="material-symbols-outlined" style={{ position: 'relative', zIndex: 2 }}>gavel</span>
                  </div>
                  <span className={styles.navCardTitle} style={{ position: 'relative', zIndex: 2 }}>Court Actions</span>
                </Link>
              </motion.div>
            )}
            {((safeCh && safeCh.sheet?.is_active === true) || isCourtUser) && (
              <motion.div
                variants={{
                  hidden: { opacity: 0, scale: 0.8, y: 20 },
                  visible: { opacity: 1, scale: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 20 } }
                }}
                whileHover={{ scale: 1.05, y: -5 }}
                whileTap={{ scale: 0.95 }}
                style={{ display: 'flex' }}
              >
                <Link key="/rumors" to="/rumors" className={styles.navCard} style={{ '--card-bg': `url('/img/ui/marble_surface.webp')`, width: '100%' }}>
                  <div className={styles.navCardIcon}>
                    <span className="material-symbols-outlined" style={{ position: 'relative', zIndex: 2 }}>campaign</span>
                  </div>
                  <span className={styles.navCardTitle} style={{ position: 'relative', zIndex: 2 }}>Rumors</span>
                </Link>
              </motion.div>
            )}

            {/* The Cobweb */}
            {showCobweb && (
              <motion.div
                variants={{
                  hidden: { opacity: 0, scale: 0.8, y: 20 },
                  visible: { opacity: 1, scale: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 20 } }
                }}
                whileHover={{ scale: 1.05, y: -5 }}
                whileTap={{ scale: 0.95 }}
                style={{ display: 'flex' }}
              >
                <a
                  href="/premonitions"
                  onClick={handlePremonitionClick}
                  className={`${styles.navCard} ${styles.malkCard}`}
                  title="Enter the Cobweb"
                  style={{ '--card-bg': `url('/img/ui/cobweb_static.webp')`, width: '100%' }}
                >
                  <div className={styles.glitchBg}></div>
                  <div className={styles.navCardIcon} style={{ position: 'relative', zIndex: 2 }}>
                    <span className="material-symbols-outlined" style={{ color: '#fca5a5' }}>visibility</span>
                  </div>
                  <span className={styles.navCardTitle} style={{ position: 'relative', zIndex: 2 }}>THE COBWEB</span>
                </a>
              </motion.div>
            )}
          </motion.section>

          {/* AD : between marble buttons and chronicle row */}
          <section style={{ margin: '20px 0', textAlign: 'center', background: 'rgba(0,0,0,0.2)', padding: '16px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
            <GoogleAd format="auto" />
          </section>

          {/* 4. BOTTOM ROW (Chronicle Entry & Restricted Access) */}
          <motion.div 
            className={styles.bottomRowGrid}
            variants={{
              hidden: { opacity: 0, y: 20 },
              visible: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 25 } }
            }}
          >
            <div className={styles.chronicleEntryCard} style={{ backgroundImage: "url('/img/ui/newspaper_bg.webp')" }}>
              <h4 className={styles.chronicleEntryLabel}>LATEST CHRONICLE ENTRY</h4>
              {latestChronicle ? (
                <>
                  <p className={styles.chronicleEntryText}>
                    {latestChronicle.title}
                  </p>
                  <Link to="/news" className={styles.readMore} style={{ textDecoration: 'none' }}>READ MORE</Link>
                </>
              ) : (
                <p className={styles.chronicleEntryText}>
                  No recent entries found in the chronicle.
                </p>
              )}
            </div>
            <div className={styles.restrictedCard} style={{ backgroundImage: `url('/img/ui/restricted_glass.webp')` }}>
               <div className={styles.matrixCode}>
                 ERR:: UNAUTHORIZED ACCESS ATTEMPT<br/>
                 SYS_OVERRIDE_FAIL: CODE 99x8F<br/>
                 TRACE_ROUTE: ... ENCRYPTED
               </div>
               <span className={styles.restrictedText}>RESTRICTED ACCESS</span>
            </div>
          </motion.div>

          {/* 5. INTERFACE PROTOCOL */}
          <motion.section 
            className={styles.themeSection}
            variants={{
              hidden: { opacity: 0, y: 20 },
              visible: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 25 } }
            }}
          >
            <h2 className={styles.feedHeading} style={{ fontSize: '1.15rem' }}>Interface Protocol</h2>
            
            <div className={styles.themeGrid}>
              {availableThemes.map(t => (
                <button
                  key={t.id}
                  onClick={() => handleThemeChange(t.id)}
                  className={`${styles.themeBtn} ${activeTheme === t.id ? styles.themeBtnActive : ''}`}
                  style={{ '--theme-color': t.hex, '--theme-bg': t.bgUrl ? `url('${t.bgUrl}')` : `url('/img/ui/${t.img}.webp')` }}
                  data-cuelume-toggle
                  data-cuelume-hover
                >
                  {t.icon ? (
                    <img 
                      src={t.icon} 
                      alt="" 
                      aria-hidden="true" 
                      style={{ width: '18px', height: '18px', objectFit: 'contain', position: 'relative', zIndex: 2, marginRight: '6px', filter: 'drop-shadow(0 0 4px rgba(0,0,0,0.8))' }} 
                    />
                  ) : (
                    <span className={styles.themeDot} style={{ position: 'relative', zIndex: 2 }} />
                  )}
                  <div className={styles.themeInfo} style={{ position: 'relative', zIndex: 2 }}>
                    <span className={styles.themeName}>{t.label}</span>
                    {t.id === 'clan' && (
                      <div className="clan-palette-bar" style={{ height: '3px', width: '40px', marginTop: '4px', borderRadius: '1px' }}>
                        <span></span><span></span><span></span><span></span><span></span>
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>

          </motion.section>

        </div>

        {/* ── RIGHT SIDEBAR ── */}
        <motion.aside 
          className={styles.sidebarColumn}
          variants={{
            hidden: { opacity: 0, x: 50 },
            visible: { opacity: 1, x: 0, transition: { type: 'spring', stiffness: 300, damping: 25 } }
          }}
        >
          
          {/* STATUS PROTOCOL */}
          <section className={styles.statusProtocolCard}>
            <h3 className={styles.sidebarHeader}>STATUS PROTOCOL</h3>
            <div className={styles.statusBars}>
              <MiniVtmBar
                label="Health"
                max={sheetObj.health?.max || 5}
                sup={sheetObj.health?.superficial || 0}
                agg={sheetObj.health?.aggravated || 0}
              />
              <MiniVtmBar
                label="Willpower"
                max={Number(sheetObj.attributes?.Composure) + Number(sheetObj.attributes?.Resolve) || 5}
                sup={sheetObj.willpower?.superficial || 0}
                agg={sheetObj.willpower?.aggravated || 0}
              />
            </div>

            <div className={styles.hungerSection}>
              <span className={styles.hungerLabel}>HUNGER</span>
              <div className={styles.hungerDrops} style={{ display: 'flex', gap: '8px' }}>
                {[1, 2, 3, 4, 5].map((drop) => {
                  const isHungry = drop <= (sheetObj?.hunger || 0);
                  return (
                    <span 
                      key={drop} 
                      className="material-symbols-outlined" 
                      style={{ 
                        color: isHungry ? '#fca5a5' : 'rgba(255,255,255,0.2)', 
                        fontSize: '1.8rem',
                        fontVariationSettings: isHungry ? "'FILL' 1" : "'FILL' 0",
                        transition: 'all 0.3s ease'
                      }}
                    >
                      water_drop
                    </span>
                  );
                })}
              </div>
            </div>

            <div className={styles.quickStatsSection}>
              <span className={styles.quickStatsLabel}>AMBITION & DESIRE</span>
              <div className={styles.quickStatsGrid} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div className={styles.qsItem} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                  <span className={styles.qsName} style={{ opacity: 0.6, fontSize: '0.7rem' }}>AMBITION</span>
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-color)', lineHeight: 1.3 }}>{sheetObj?.ambition || 'None'}</span>
                </div>
                <div className={styles.qsItem} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                  <span className={styles.qsName} style={{ opacity: 0.6, fontSize: '0.7rem' }}>DESIRE</span>
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-color)', lineHeight: 1.3 }}>{sheetObj?.desire || 'None'}</span>
                </div>
              </div>
            </div>
          </section>

          {/* CHRONICLE / CONVERSATIONS / LOG */}
          <section className={styles.sidebarFeedCard}>
            <div className={styles.feedTabs}>
              <button
                className={`${styles.feedTab} ${activeFeedTab === 'chronicle' ? styles.feedTabActive : ''}`}
                onClick={() => setActiveFeedTab('chronicle')}
              >
                CHRONICLE
              </button>
              <button
                className={`${styles.feedTab} ${activeFeedTab === 'whispers' ? styles.feedTabActive : ''}`}
                onClick={() => setActiveFeedTab('whispers')}
              >
                CONVERSATIONS
              </button>
              <button
                className={`${styles.feedTab} ${activeFeedTab === 'log' ? styles.feedTabActive : ''}`}
                onClick={() => setActiveFeedTab('log')}
              >
                LOG
              </button>
            </div>

            <div className={styles.feedContent}>
              {activeFeedTab === 'chronicle' && (
                <>
                  <ul className={styles.newsList}>
                    {recentNews.length === 0 ? (
                      <p className={styles.emptyFeedText}>No headlines tonight.</p>
                    ) : (
                      recentNews.slice(0, 4).map(item => {
                        const tag = item.type === 'announcement' ? 'DECREE' : (item.theme || 'NEWS').toUpperCase();
                        const tagKey = (item.theme || item.type || '').toUpperCase();
                        return (
                          <li key={item.id} className={styles.newsItem}>
                            <Link to="/news" className={styles.newsLink}>
                              <div className={styles.newsHeader}>
                                 <span className={`${styles.newsTag} ${styles[`tag${tagKey}`] || ''}`}>{tag}</span>
                                 <time className={styles.newsDate}>{formatTimestamp(item.created_at)}</time>
                              </div>
                              <h3 className={styles.newsTitle}>{item.title}</h3>
                            </Link>
                          </li>
                        );
                      })
                    )}
                  </ul>
                  {recentNews.length > 0 && (
                    <Link to="/news" className={styles.feedLinkBtn} style={{ marginTop: '0.75rem' }}>
                      Chronicle Archive →
                    </Link>
                  )}
                </>
              )}

              {activeFeedTab === 'whispers' && (
                <>
                  <ul className={styles.chatList}>
                    {recentChats.length === 0 ? (
                      <p className={styles.emptyFeedText}>No recent correspondence.</p>
                    ) : (
                      recentChats.slice(0, 4).map(chat => (
                        <li key={chat.id} className={styles.chatItem}>
                          <Link to={chat.isEmail ? '/surfaceweb' : '/schrecknet'} className={styles.chatLink}>
                            <div className={styles.chatHead}>
                              <span className={styles.chatPartner}>
                                {chat.isNPC ? (
                                  <span className={styles.npcTag}>NPC</span>
                                ) : chat.isGroup ? (
                                  <span className={styles.npcTag} style={{ background: '#1c3d5a', color: '#90cdf4', borderColor: '#2b6cb0' }}>GRP</span>
                                ) : chat.isEmail ? (
                                  <span className={styles.npcTag} style={{ background: '#2d3a1c', color: '#c6e59a', borderColor: '#5f7a2b' }}>MAIL</span>
                                ) : null}
                                {chat.partnerName || 'Unknown'}
                              </span>
                              <time className={styles.chatTime}>{formatTimestamp(chat.timestamp)}</time>
                            </div>
                            <p className={styles.chatSnippet}>
                              {chat.isEmail && chat.subject ? <strong>{chat.subject}: </strong> : null}
                              {(chat.lastMessage || 'Sent an attachment').substring(0, 50)}
                              {(chat.lastMessage || '').length > 50 ? '…' : ''}
                            </p>
                          </Link>
                        </li>
                      ))
                    )}
                  </ul>
                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem' }}>
                    <Link to="/schrecknet" className={styles.feedLinkBtn} style={{ flex: 1 }}>SchreckNet →</Link>
                    <Link to="/surfaceweb" className={styles.feedLinkBtn} style={{ flex: 1 }}>Surface Web →</Link>
                  </div>
                </>
              )}

              {activeFeedTab === 'log' && (
                <>
                  <ul className={styles.dtList}>
                    {recentDowntimes.length === 0 ? (
                      <p className={styles.emptyFeedText}>No recent actions recorded.</p>
                    ) : (
                      recentDowntimes.slice(0, 4).map(dt => (
                        <li key={dt.id} className={styles.dtItem}>
                          <Link to="/downtimes" className={styles.dtLink}>
                            <div className={styles.dtHead}>
                              <span className={styles.dtTitle}>{dt.title}</span>
                            </div>
                            <div className={styles.dtFooter}>
                              <span className={getDtBadgeClass(dt.status)}>
                                {dt.status}
                              </span>
                              <time className={styles.dtTime}>{formatTimestamp(dt.created_at)}</time>
                            </div>
                          </Link>
                        </li>
                      ))
                    )}
                  </ul>
                  <Link to="/downtimes" className={styles.feedLinkBtn} style={{ marginTop: '0.75rem' }}>
                    View Downtimes →
                  </Link>
                </>
              )}

            </div>
          </section>

        </motion.aside>
      </div>

      </motion.main>
    </Skeleton>
  );
}
