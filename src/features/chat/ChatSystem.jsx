// src/components/ChatSystem.jsx
import React, { useState, useEffect, useContext, useRef, useMemo, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { AuthCtx } from '../../core/AuthContext';
import { roleFlags } from '../../core/useRole';
import api, { formatApiError } from '../../core/api';
import ForwardPicker from './ForwardPicker';
import ChatMedia from './ChatMedia';
import { copyToClipboard } from '../../utils/clipboard';
import { coalesce } from '../../utils/coalesce';
import { formatAthensDateTime } from '../../utils/dateFormatter';
import styles from '../../styles/ChatSystem.module.css';
import '../../styles/SchreckNetChat.css';
import Avatar from '../../components/Avatar';
const EmojiPicker = React.lazy(() => import('emoji-picker-react'));
import MiniSearch from 'minisearch';
import { motion, AnimatePresence, useMotionValue, useTransform } from 'framer-motion';
import { getPushSettings } from '../../utils/push';
import NotificationSettings from '../notification/NotificationSettings';
import { socket } from '../../api/liveSession';
import { symlogo as localSymlogo, CLAN_HEX as CLAN_COLORS, CLAN_PALETTES, clanTint } from '../../data/clans';
import { useCommsEnabled } from '../comms/useCommsEnabled';
import { useCommsDrafts, useDraftSummary } from '../comms/drafts/useCommsDrafts';
import DraftsDrawer, { DraftBadge, flyDraft } from '../comms/drafts/DraftsDrawer';

/* --- Clan assets & colors --- */
const uploadedChatFiles = new WeakMap(); // File -> uploaded attachment id, so retrying a failed send avoids re-uploading
const NAME_OVERRIDES = { 'The Ministry': 'Ministry', 'Banu Haqim': 'Banu_Haqim', 'Thin-blood': 'Thinblood' };
const getApiOrigin = () => {
  try {
    const base = api?.defaults?.baseURL;
    if (!base) return '';
    // baseURL may be a full origin ("https://host/api") or already relative ("/api")
    return base.replace(/\/+$/, '').replace(/\/api$/, '');
  } catch {
    return '';
  }
};

const symlogo = (c) =>
  (c ? `${getApiOrigin()}/img/clans/330px-${(NAME_OVERRIDES[c] || c).replace(/\s+/g, '_')}_symbol.webp` : '');

// Sect and bloodline crests usable as chat emoji/tokens alongside the 16
// player clans. These aren't part of CLAN_COLORS (they don't drive
// character theming — see src/data/clans.js), just a chat-only extension of
// the same ':Name:' crest system, backed by the same asset convention
// (src/assets/clans/330px-{Name}_symbol.png) so localSymlogo() resolves them
// with no further wiring.
const EXTRA_CREST_NAMES = ['Anarch', 'Camarilla', 'Sabbat', 'Giovanni'];
const ALL_CREST_NAMES = [...Object.keys(CLAN_COLORS), ...EXTRA_CREST_NAMES];

const customClanEmojis = ALL_CREST_NAMES.map(clan => ({
  id: clan.toLowerCase().replace(/[^a-z0-9]/g, '_'),
  names: [clan],
  imgUrl: localSymlogo(clan)
}));

// Shared between the message composer's picker and the group-picture picker.
const EMOJI_PICKER_CATEGORIES = [
  { category: 'suggested', name: 'Recently Used' },
  { category: 'custom', name: 'Clans' },
  { category: 'smileys_people', name: 'Smileys & People' },
  { category: 'animals_nature', name: 'Animals & Nature' },
  { category: 'food_drink', name: 'Food & Drink' },
  { category: 'travel_places', name: 'Travel & Places' },
  { category: 'activities', name: 'Activities' },
  { category: 'objects', name: 'Objects' },
  { category: 'symbols', name: 'Symbols' },
  { category: 'flags', name: 'Flags' }
];

// Mute lengths the server accepts (PUT /chat/prefs).
const MUTE_OPTIONS = [
  { value: '1h', label: '1 hour' },
  { value: '5h', label: '5 hours' },
  { value: '1d', label: '1 day' },
  { value: '1w', label: '1 week' },
  { value: 'forever', label: 'Until I turn it back on' },
];
const mutedLabel = (until) => (until.getFullYear() >= 9999 ? 'until you unmute' : `until ${formatAthensDateTime(until)}`);

// '@Name' of a group member, as the composer writes it (the server matches
// the same way to push them). A mention of me stands out more.
const mentionPattern = (names, me) => {
  const list = [...new Set(names.filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!list.length) return null;
  const esc = list.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return { re: new RegExp(`@(${esc.join('|')})(?![\\p{L}\\p{N}_])`, 'giu'), me: (me || '').toLowerCase() };
};

const renderMessageBody = (text, mention = null) => {
  if (!text) return null;
  if (!mention) return renderCrests(text, 'c');
  const out = [];
  let last = 0;
  for (const m of text.matchAll(mention.re)) {
    if (m.index > last) out.push(...renderCrests(text.slice(last, m.index), `c${last}`));
    const mine = m[1].toLowerCase() === mention.me;
    out.push(<span key={`m${m.index}`} className={`chat-mention${mine ? ' chat-mention-me' : ''}`}>{m[0]}</span>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(...renderCrests(text.slice(last), `c${last}`));
  return out;
};

// Clan tokens (':Ventrue:') become their white crest; `prefix` keeps keys unique.
const renderCrests = (text, prefix) => {
  const clanRegex = /:([A-Za-z0-9_]+):/g;
  const parts = [];
  let lastIndex = 0;
  let match;
  while ((match = clanRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.substring(lastIndex, match.index));
    }
    const clanId = match[1];
    const clanName = ALL_CREST_NAMES.find(c => c.replace(/\s+/g, '_').toLowerCase() === clanId.toLowerCase());
    if (clanName) {
      parts.push(
        <img
          key={`${prefix}-emoji-${match.index}`}
          src={localSymlogo(clanName)}
          alt={clanName}
          title={clanName}
          className="inline-block w-[18px] h-[18px] mx-0.5 align-text-bottom crestImg opacity-100"
          style={{ filter: 'brightness(0) invert(1)' }}
        />
      );
    } else {
      parts.push(match[0]);
    }
    lastIndex = clanRegex.lastIndex;
  }
  if (lastIndex < text.length) {
    parts.push(text.substring(lastIndex));
  }
  return parts;
};

/* --- Reaction glyphs ---
 *
 * A reaction is stored as a plain string in chat_message_reactions.emoji
 * (varchar 32). Most are literal emoji, but a clan crest is stored as the
 * same ':Clan_Name:' token renderMessageBody() already understands, so the
 * two representations stay interchangeable.
 *
 * The ankh is the real character U+2625 rather than an image: it needs no
 * asset deployed, and it still reads as a crest at 14px where a detailed
 * logo would not. */
const ANKH = '☥';

// Resolves any spelling of a clan ('banu haqim', 'Banu_Haqim') to the
// canonical key in CLAN_COLORS, or null if it isn't one of ours.
const clanKeyFor = (name) => {
  if (!name) return null;
  const want = String(name).trim().replace(/\s+/g, '_').toLowerCase();
  return ALL_CREST_NAMES.find(c => c.replace(/\s+/g, '_').toLowerCase() === want) || null;
};

const clanToken = (name) => {
  const clan = clanKeyFor(name);
  return clan ? `:${clan.replace(/\s+/g, '_')}:` : null;
};

// Renders one reaction: a clan token becomes the white crest, anything else
// is left as the literal character it already is.
const ReactionGlyph = ({ value, size = 14 }) => {
  const match = /^:([A-Za-z0-9_]+):$/.exec(value || '');
  const clan = match ? clanKeyFor(match[1]) : null;
  if (!clan) return <span>{value}</span>;
  return (
    <img
      src={localSymlogo(clan)}
      alt={clan}
      title={clan}
      className="inline-block align-text-bottom crestImg"
      style={{ width: size, height: size, filter: 'brightness(0) invert(1)' }}
    />
  );
};

// A group's chosen picture: same ':Clan_Name:' / literal-emoji convention as
// ReactionGlyph, just sized and centered for an avatar slot instead of
// inline text. Falls back to the generic "group" icon when none is set yet.
const GroupIconGlyph = ({ icon, size = 24 }) => {
  if (!icon) return <span className="material-symbols-outlined text-on-surface-variant" style={{ fontSize: size }}>group</span>;
  const match = /^:([A-Za-z0-9_]+):$/.exec(icon);
  const clan = match ? clanKeyFor(match[1]) : null;
  if (clan) {
    return (
      <img
        src={localSymlogo(clan)}
        alt={clan}
        title={clan}
        style={{ width: size * 0.7, height: size * 0.7, filter: 'brightness(0) invert(1)' }}
      />
    );
  }
  return <span style={{ fontSize: size * 0.85, lineHeight: 1 }}>{icon}</span>;
};

// History rows carry the quoted message as flat reply_* columns (one shape
// for all three chat kinds; the author is labelled at render time, relative
// to whoever is viewing). reply_found is null when the original was deleted.
const toReply = (m) => (m.reply_to_id ? {
  id: m.reply_to_id,
  missing: !m.reply_found,
  body: m.reply_body,
  attachment_id: m.reply_attachment_id,
  sender_id: m.reply_sender_id,
  sender_name: m.reply_sender_name,
  from_side: m.reply_from_side,
} : null);

const SWIPE_REPLY_PX = 60;

// A message row that, on touch screens, can be dragged to the right to
// reply (the usual messenger gesture). It springs back on release; a reply
// icon fades in behind it as it crosses the threshold. `dragDirectionLock`
// keeps a vertical scroll from turning into a sideways drag.
const SwipeRow = ({ enabled, onReply, onSwipeStart, children, className, ...rest }) => {
  const x = useMotionValue(0);
  const iconOpacity = useTransform(x, [0, SWIPE_REPLY_PX], [0, 1]);
  const iconScale = useTransform(x, [0, SWIPE_REPLY_PX], [0.5, 1]);
  return (
    <motion.div
      {...rest}
      className={`${className} relative`}
      style={{ x, touchAction: enabled ? 'pan-y' : 'auto' }}
      drag={enabled ? 'x' : false}
      dragDirectionLock
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={{ left: 0, right: 0.5 }}
      dragSnapToOrigin
      onDragStart={onSwipeStart}
      onDragEnd={(e, info) => {
        if (info.offset.x > SWIPE_REPLY_PX) {
          navigator.vibrate?.(10);
          onReply();
        }
      }}
    >
      {enabled && (
        <motion.span
          aria-hidden="true"
          style={{ opacity: iconOpacity, scale: iconScale }}
          className="material-symbols-outlined absolute -left-9 top-1/2 -translate-y-1/2 text-primary text-[22px] pointer-events-none"
        >
          reply
        </motion.span>
      )}
      {children}
    </motion.div>
  );
};

/* --- Gold NPC Tag Component --- */
const NPCTag = () => (
  <span style={{
    color: '#ffd700',
    fontSize: '0.75rem',
    fontWeight: 'bold',
    marginLeft: '6px',
    verticalAlign: 'middle',
    background: 'rgba(255,215,0,0.1)',
    padding: '2px 4px',
    borderRadius: '4px',
    textTransform: 'uppercase'
  }}>
    NPC
  </span>
);



/* --- Contact Objects --- */
const asUserContact = (u) => ({
  type: 'user',
  id: u.id,
  display_name: u.display_name,
  char_name: u.char_name,
  clan: u.clan,
  role: u.role,
  permission_level: u.permission_level,
  is_admin: typeof u.is_admin !== 'undefined' ? !!u.is_admin : (u.role === 'admin' || u.permission_level === 'admin'),
  char_id: u.char_id ?? null,
  image_url: u.image_url ?? null,
  avatar_url: u.avatar_url ?? null,
  avatar_url_thumb: u.avatar_url_thumb ?? null,
  has_avatar: typeof u.has_avatar !== 'undefined' ? Boolean(u.has_avatar) : undefined,
  titles: u.titles || [],
  court_status: u.court_status ?? null,
  unread_count: u.unread_count || 0,
  last_message_at: u.last_message_at ? new Date(u.last_message_at).getTime() : 0,
  is_active: u.is_active,
  is_deceased: u.is_deceased,
  is_left: u.is_left,
  is_missing: u.is_missing,
  is_archived: !!u.is_archived
});

const asNpcContact = (n) => ({
  type: 'npc',
  id: n.id,
  name: n.name,
  clan: n.clan,
  image_url: n.image_url ?? null,
  avatar_url: n.avatar_url ?? null,
  avatar_url_thumb: n.avatar_url_thumb ?? null,
  has_avatar: typeof n.has_avatar !== 'undefined' ? Boolean(n.has_avatar) : undefined,
  titles: n.titles || [],
  court_status: n.court_status ?? null,
  last_message_at: n.last_message_at ? new Date(n.last_message_at).getTime() : 0,
  unread_count: n.unread_count || 0
});

const asGroupContact = (g) => ({
  type: 'group',
  id: g.id,
  name: g.name,
  icon: g.icon || null,
  created_by: g.created_by,
  last_message_at: g.last_message_at ? new Date(g.last_message_at).getTime() : 0,
  unread_count: g.unread_count || 0,
  last_read_at: g.last_read_at || null
});

// Unread count from which a group offers the AI catch-up summary.
const SUMMARY_MIN_UNREAD = 10;

const isContactAdmin = (u) => u?.role === 'admin' || u?.permission_level === 'admin' || !!u?.is_admin;

/* Conversation themes. Each paints the conversation background (`bg`) and
   "my" bubbles (`color`, the Messenger convention); bubble text flips to
   black on light accents. Atmospheres are in-universe scenes, clans use
   their site palette, sects a single colour. */
const withAlpha = (hex, a) => `${hex}${Math.round(a * 255).toString(16).padStart(2, '0')}`;
const BASE_BG = 'linear-gradient(180deg, #0d0c11 0%, #07060a 100%)';
const glowBg = (top, bottom) => `radial-gradient(120% 70% at 100% 0%, ${withAlpha(top, 0.3)}, transparent 65%), radial-gradient(110% 70% at 0% 100%, ${withAlpha(bottom, 0.24)}, transparent 65%), ${BASE_BG}`;
const ATMOSPHERES = [
  { key: 'Elysium', color: '#c9a646', icon: 'account_balance', bg: 'radial-gradient(90% 60% at 50% 0%, #c9a64633, transparent 70%), linear-gradient(160deg, #1d1710 0%, #0b0907 100%)' },
  { key: 'Blood Moon', color: '#b3121f', icon: 'dark_mode', bg: 'radial-gradient(55% 40% at 80% 8%, #e0303d66, #7a0a1233 45%, transparent 75%), linear-gradient(180deg, #16060a 0%, #060204 100%)' },
  { key: 'Catacombs', color: '#9c8f74', icon: 'skull', bg: 'radial-gradient(80% 60% at 50% 110%, #5a4e3844, transparent 70%), repeating-linear-gradient(0deg, #ffffff05 0 2px, transparent 2px 38px), linear-gradient(180deg, #12100c 0%, #080706 100%)' },
  { key: 'Neon Rack', color: '#e0249a', icon: 'nightlife', bg: 'radial-gradient(70% 50% at 0% 0%, #e0249a40, transparent 70%), radial-gradient(70% 50% at 100% 100%, #22d3ee33, transparent 70%), linear-gradient(180deg, #0b0612 0%, #05030a 100%)' },
  { key: 'Masquerade', color: '#7b4bb7', icon: 'theater_comedy', bg: 'radial-gradient(80% 55% at 100% 0%, #7b4bb744, transparent 70%), radial-gradient(60% 45% at 0% 100%, #c9a64626, transparent 70%), linear-gradient(180deg, #0e0914 0%, #060409 100%)' },
  { key: 'Midnight Rain', color: '#3b82c4', icon: 'rainy', bg: 'repeating-linear-gradient(105deg, #ffffff06 0 1px, transparent 1px 16px), radial-gradient(90% 60% at 50% 0%, #3b82c433, transparent 70%), linear-gradient(180deg, #0a0f16 0%, #05070b 100%)' },
];
const SECT_THEMES = { Camarilla: '#3a5fb0', Anarch: '#c0392b', Sabbat: '#7d1d3f' };
const THEME_GROUPS = ['Atmospheres', 'Clans', 'Sects'];
const CHAT_THEMES = [
  ...ATMOSPHERES.map(t => ({ ...t, group: 'Atmospheres' })),
  ...Object.keys(CLAN_COLORS).map(key => ({ key, group: 'Clans', color: clanTint(key), bg: glowBg(CLAN_PALETTES[key][1], CLAN_PALETTES[key][0]) })),
  ...Object.entries(SECT_THEMES).map(([key, color]) => ({ key, group: 'Sects', color, bg: glowBg(color, color) })),
];
const themeFor = (key) => CHAT_THEMES.find(t => t.key === key) || null;

// Hold-to-grow conversation emoji: rendered size per stored emoji_size, and
// the hold timeline. It reaches full size at GROW (a tap of haptics marks the
// sweet spot), wobbles from WARN as a warning, and pops (cancelled, like
// Messenger) at POP, so full size can be sent anywhere in GROW..POP.
const EMOJI_PX = [0, 44, 72, 104];
const EMOJI_GROW_MS = 1200;
const EMOJI_WARN_MS = 3200;
const EMOJI_POP_MS = 4200;

// Admin in an NPC chat while SchreckNet is closed: tapping send queues the
// message until it reopens; holding send this long sends it now instead.
const SEND_NOW_HOLD_MS = 600;

// Phones: Return adds a line and the send button sends (Messenger/WhatsApp);
// with a mouse + keyboard, Enter sends and Shift+Enter adds a line.
const IS_TOUCH = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
const textOn = (hex) => {
  const n = parseInt(hex.slice(1, 7), 16);
  return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) > 150 ? '#111' : '#fff';
};

/* Court standing as the Court page shows it: title(s) and Status dots. */
const StatusLine = ({ titles, status, className = '' }) => {
  const dots = Math.max(0, Math.min(Number(status) || 0, 5));
  if (!titles?.length && !dots) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 min-w-0 ${className}`}>
      {titles?.length > 0 && <span className="truncate">{titles.join(' \u00b7 ')}</span>}
      {dots > 0 && (
        <span className="inline-flex gap-0.5 shrink-0" title={`Status ${dots}`} aria-label={`Status ${dots}`}>
          {Array.from({ length: 5 }, (_, i) => (
            <span key={i} className={`w-1.5 h-1.5 rounded-full ${i < dots ? 'bg-primary' : 'border border-outline-variant'}`} />
          ))}
        </span>
      )}
    </span>
  );
};

/* Green dot on an avatar while that person has the site open. The avatar
   itself clips (overflow-hidden), so this sits on a relative wrapper. */
const OnlineDot = ({ online }) => (online ? (
  <span title="Online" aria-label="Online" className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-green-500 border-2 border-surface-container rounded-full" />
) : null);

/* Unread count circle shown next to a contact in the sidebar. */
function UnreadCount({ count }) {
  if (!count) return null;
  return (
    <div className="min-w-4 h-4 px-1 rounded-full bg-primary-container text-white flex items-center justify-center text-[10px] font-bold shrink-0" aria-label={`${count} unread`}>
      {count > 99 ? '99+' : count}
    </div>
  );
}

/* --- MESSENGER SORT HELPER (Unread -> Most Recent -> A-Z) --- */
const sortContacts = (list) => {
  return [...list].sort((a, b) => {
    const unreadA = a.unread_count || 0;
    const unreadB = b.unread_count || 0;
    if (unreadA !== unreadB) return unreadB - unreadA;

    const timeA = a.last_message_at || 0;
    const timeB = b.last_message_at || 0;
    if (timeA !== timeB) return timeB - timeA;

    const nameA = a.display_name || a.name || '';
    const nameB = b.display_name || b.name || '';
    return nameA.localeCompare(nameB);
  });
};

/* --- Status Icon Helper --- */
const StatusIcon = ({ msg }) => {
  if (!msg || !msg.created_at) return null;
  if (msg.read_at) {
    return <span title={`Seen: ${new Date(msg.read_at).toLocaleString('en-GB', { timeZone: 'Europe/Athens' })}`} className={styles.statusSeen}>✓✓</span>;
  }
  if (msg.delivered_at) {
    return <span title={`Delivered: ${new Date(msg.delivered_at).toLocaleString('en-GB', { timeZone: 'Europe/Athens' })}`} className={styles.statusDelivered}>✓✓</span>;
  }
  return <span title="Sent" className={styles.statusSent}>✓</span>;
};

/* --- Helper: Generate unique temporary ID --- */
let tempIdCounter = 0;
const generateTempId = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `temp_${crypto.randomUUID()}`;
  }
  return `temp_${Date.now()}_${++tempIdCounter}_${Math.random().toString(36).slice(2, 11)}`;
};

export default function ChatSystem({ commsEnabled: propCommsEnabled, nextOpening: propNextOpening }) {
  const commsHook = useCommsEnabled();
  const commsEnabled = typeof propCommsEnabled === 'boolean' ? propCommsEnabled : commsHook.commsEnabled;
  const nextOpening = propNextOpening !== undefined ? propNextOpening : commsHook.nextOpening;

  const { user: currentUser } = useContext(AuthCtx);
  const { isAdmin } = roleFlags(currentUser);

  const [users, setUsers] = useState([]);
  const [npcs, setNpcs] = useState([]);
  const [groups, setGroups] = useState([]);
  // My own chat-list controls (back: /chat/prefs): pins + mutes keyed
  // 'u:<id>' / 'g:<id>' / 'n:<id>', and blocks both ways.
  const [chatPrefs, setChatPrefs] = useState({ prefs: {}, blocked: new Set(), blockedBy: new Set() });
  const chatPrefsRef = useRef(chatPrefs);
  chatPrefsRef.current = chatPrefs;
  // The name others @mention me by: the server matches it the same way
  // (character name, else account name).
  const myNameRef = useRef('');
  const [savedList, setSavedList] = useState({ items: [], loaded: false });
  const [savedOpen, setSavedOpen] = useState(false);
  const [typing, setTyping] = useState({}); // conversation key -> { userId, until }
  const [mentionQuery, setMentionQuery] = useState(null); // text after '@' while picking a member
  const [filter, setFilter] = useState('');
  const [adminTilemachosOpen, setAdminTilemachosOpen] = useState(false);

  const [myChar, setMyChar] = useState(null);
  useEffect(() => {
    if (isAdmin) return;
    api.get('/characters/me').then(r => setMyChar(r.data.character)).catch(() => { });
  }, [isAdmin]);

  const myName = isAdmin ? '' : (myChar?.name || currentUser?.display_name || '');
  myNameRef.current = myName;

  const isCharActive = isAdmin || (myChar && myChar.sheet && myChar.sheet.is_active === true);

  const [selectedContact, setSelectedContact] = useState(null);
  const selectedContactRef = useRef(selectedContact);
  selectedContactRef.current = selectedContact;
  const mountedRef = useRef(true);
  useEffect(() => () => { mountedRef.current = false; }, []);
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const chatParam = searchParams.get('c');
  const [selectedPlayerId, setSelectedPlayerId] = useState(null);
  const canSend = commsEnabled || (isAdmin && selectedContact?.type === 'npc');
  // Admin composing as an NPC while comms are down: offer a queue instead of
  // (not just) the existing immediate-send bypass.
  const showQueueOption = !commsEnabled && isAdmin && selectedContact?.type === 'npc';
  const [npcConvos, setNpcConvos] = useState([]);
  const [adminPlayerTab, setAdminPlayerTab] = useState('recent');
  const [adminPlayerFilter, setAdminPlayerFilter] = useState('');

  // Admin-only: queued ("Send Later") NPC messages pending until SchreckNet reopens
  const [pendingOpen, setPendingOpen] = useState(false);
  const [pendingQueue, setPendingQueue] = useState([]);
  const [pendingLoading, setPendingLoading] = useState(false);
  const [pendingRefreshTick, setPendingRefreshTick] = useState(0);

  // Drafts (comms/drafts): while SchreckNet is closed the composer keeps what
  // the player writes as a draft in a drawer on top of the conversation; it's
  // sent by hand once SchreckNet opens. A Storyteller voicing an NPC has the
  // Send Later queue instead.
  const draftTarget = useMemo(() => (
    selectedContact && !(isAdmin && selectedContact.type === 'npc') ? { kind: selectedContact.type, id: selectedContact.id } : null
  ), [selectedContact, isAdmin]);
  const commsDrafts = useCommsDrafts(draftTarget);
  const draftSummary = useDraftSummary();
  const draftMode = !canSend && isCharActive && !!draftTarget;
  const [draftsOpen, setDraftsOpen] = useState(false);
  // The draft loaded into the composer for editing, and what the composer
  // held before, so Cancel can put it back.
  const [editingDraft, setEditingDraft] = useState(null); // { id, before, thread }
  const savingDraftRef = useRef(false);

  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');

  // History is paged: the latest page on open, older pages as the list is
  // scrolled up (Messenger-style), or everything back to a message when
  // jumping to a search result / quote.
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const prependAnchorRef = useRef(null);
  const pendingJumpRef = useRef(null);

  // Shared per-conversation settings, delivered with each history page.
  const [convSettings, setConvSettings] = useState({ theme: null, emoji: null });

  // Details panel (search, media, members, theme): search + media state.
  const [panelPicker, setPanelPicker] = useState(null);
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [mediaList, setMediaList] = useState({ items: [], hasMore: false, loaded: false });
  const [pinnedList, setPinnedList] = useState({ items: [], loaded: false, loading: false });

  // EDIT/DELETE STATES
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [editBody, setEditBody] = useState('');

  // Quote-reply: the message the composer is currently replying to (same
  // shape as toReply()), and a message briefly highlighted after jumping
  // to it from a quote.
  const [replyTo, setReplyTo] = useState(null);
  const [flashMsgId, setFlashMsgId] = useState(null);
  // Group opened with unread messages: { key, since, count, summary, loading, mentionIdx }.
  // `since` is my last_read_at before opening marked it read.
  const [catchUp, setCatchUp] = useState(null);

  // Shared by the message composer's picker and the group-picture picker:
  // a custom (clan/crest) pick becomes a ':Clan_Name:' token, anything else
  // is the emoji character itself.
  const emojiObjectToToken = (emojiObject) => {
    const clanTag = emojiObject.isCustom && emojiObject.names && emojiObject.names[0] ? emojiObject.names[0].replace(/\s+/g, '_') : (emojiObject.unified || 'unknown');
    return emojiObject.isCustom ? `:${clanTag}:` : emojiObject.emoji;
  };

  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const onEmojiClick = (emojiObject) => {
    setNewMessage(prevInput => prevInput + emojiObjectToToken(emojiObject));
    if (!isMobile && textareaRef.current) {
      textareaRef.current.focus();
    }
  };

  const [attachment, setAttachment] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const fileInputRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const pollRef = useRef(null);

  const [drafts, setDrafts] = useState({});
  const sendingThreadsRef = useRef(new Set());
  const [sendingThreads, setSendingThreads] = useState(() => new Set());
  const setThreadSending = (key, active) => {
    if (active) sendingThreadsRef.current.add(key);
    else sendingThreadsRef.current.delete(key);
    setSendingThreads(new Set(sendingThreadsRef.current));
  };
  // Per-thread idempotency key for the draft being sent. Kept when a send
  // fails, so re-sending the same text reuses it: if the first request
  // actually reached the server, the server replays that message instead of
  // storing it again.
  const sendKeysRef = useRef(new Map());
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const loadSeqRef = useRef(0);

  const [creatingGroup, setCreatingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupMembers, setNewGroupMembers] = useState([]);
  const [newGroupIcon, setNewGroupIcon] = useState(null);
  const [groupIconPickerOpen, setGroupIconPickerOpen] = useState(false);
  const [savingGroupIcon, setSavingGroupIcon] = useState(false);

  // In-app replacement for window.confirm: `await askConfirm({...})`
  // resolves true/false once the player picks a button in the themed dialog.
  const [confirmState, setConfirmState] = useState(null);
  const askConfirm = useCallback((opts) => new Promise(resolve => setConfirmState({ ...opts, resolve })), []);
  const closeConfirm = (result) => {
    confirmState?.resolve(result);
    setConfirmState(null);
  };
  useEffect(() => {
    if (!confirmState) return;
    const onKey = (e) => { if (e.key === 'Escape') closeConfirm(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmState]);

  // Picking a group picture: while the Create modal is open it just stages
  // the value locally; while Manage is open (an existing group) it saves
  // immediately via the icon endpoint. Only one of those modals is ever open
  // at once, so which one is active is enough to route the pick.
  const onGroupIconEmojiClick = async (emojiObject) => {
    const token = emojiObjectToToken(emojiObject);
    setGroupIconPickerOpen(false);
    if (creatingGroup) {
      setNewGroupIcon(token);
      return;
    }
    const targetGroup = selectedContact;
    if (managingGroup && targetGroup?.type === 'group') {
      const ok = await askConfirm({
        title: 'Change Group Picture',
        message: 'Set this as the group picture? Everyone in the group will see the change.',
        preview: token,
        confirmLabel: 'Set Picture',
      });
      if (!ok) return;
      setSavingGroupIcon(true);
      try {
        await api.put(`/chat/groups/${targetGroup.id}/icon`, { icon: token });
        setGroups(prev => prev.map(g => g.id === targetGroup.id ? { ...g, icon: token } : g));
        setSelectedContact(prev => (prev?.type === 'group' && prev.id === targetGroup.id) ? { ...prev, icon: token } : prev);
      } catch (e) {
        toast.error('Failed to update group picture.');
      } finally {
        setSavingGroupIcon(false);
      }
    }
  };

  const [managingGroup, setManagingGroup] = useState(false);
  const [currentGroupMembers, setCurrentGroupMembers] = useState([]);
  const [groupMembersLoading, setGroupMembersLoading] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [savingGroupName, setSavingGroupName] = useState(false);
  const [addMembersOpen, setAddMembersOpen] = useState(false);
  // Both group modals share one picker instance (never open together) —
  // always start it closed whenever either modal opens or closes.
  useEffect(() => { setGroupIconPickerOpen(false); }, [creatingGroup, managingGroup]);

  const [headerGroupMembers, setHeaderGroupMembers] = useState([]);

  // Fetch group members dynamically for header rendering
  useEffect(() => {
    if (selectedContact?.type === 'group') {
      let live = true;
      api.get(`/chat/groups/${selectedContact.id}/members`).then(res => {
        if (live) setHeaderGroupMembers(res.data.members || []);
      }).catch(() => { });
      return () => { live = false; };
    } else {
      setHeaderGroupMembers([]);
    }
  }, [selectedContact]);

  // `refresh` reloads the member list after an add/kick without resetting
  // the panel (rename draft, open "Add Members" list) the player is using.
  const openManageGroup = async (refresh = false) => {
    const targetGroup = selectedContact;
    if (targetGroup?.type !== 'group') return;
    if (refresh !== true) {
      setManagingGroup(true);
      setRenameValue(targetGroup.name || '');
      setAddMembersOpen(false);
      setCurrentGroupMembers([]);
    }
    setGroupMembersLoading(true);
    try {
      const { data } = await api.get(`/chat/groups/${targetGroup.id}/members`);
      if (selectedContactRef.current?.type === 'group' && selectedContactRef.current?.id === targetGroup.id) {
        setCurrentGroupMembers(data.members || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      if (mountedRef.current) setGroupMembersLoading(false);
    }
  };

  const handleRenameGroup = async () => {
    const targetGroup = selectedContact;
    if (targetGroup?.type !== 'group') return;
    const newName = renameValue.trim();
    if (!newName || newName === targetGroup.name) return;
    const ok = await askConfirm({
      title: 'Rename Group',
      message: `Change the group name from "${targetGroup.name}" to "${newName}"?`,
      confirmLabel: 'Rename',
    });
    if (!ok) return;
    setSavingGroupName(true);
    try {
      await api.put(`/chat/groups/${targetGroup.id}/name`, { name: newName });
      setGroups(prev => prev.map(g => g.id === targetGroup.id ? { ...g, name: newName } : g));
      setSelectedContact(prev => (prev?.type === 'group' && prev.id === targetGroup.id) ? { ...prev, name: newName } : prev);
    } catch (e) {
      toast.error('Failed to rename group');
    } finally {
      setSavingGroupName(false);
    }
  };

  const handleAddMemberToGroup = async (userId, name) => {
    const targetGroup = selectedContact;
    if (targetGroup?.type !== 'group') return;
    const ok = await askConfirm({
      title: 'Add Member',
      message: `Add ${name} to the group chat? They will be able to read the full message history.`,
      confirmLabel: 'Add',
    });
    if (!ok) return;
    try {
      await api.post(`/chat/groups/${targetGroup.id}/members`, { members: [userId] });
      openManageGroup(true);
    } catch (e) { toast.error('Failed to add member'); }
  };

  const handleRemoveMemberFromGroup = async (userId, name) => {
    const targetGroup = selectedContact;
    if (targetGroup?.type !== 'group') return;
    const ok = await askConfirm({
      title: 'Remove Member',
      message: `Remove ${name} from the group chat?`,
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/chat/groups/${targetGroup.id}/members/${userId}`);
      openManageGroup(true);
    } catch (e) { toast.error('Failed to remove member'); }
  };

  const handleDeleteGroup = async () => {
    const targetGroup = selectedContact;
    if (targetGroup?.type !== 'group') return;
    const ok = await askConfirm({
      title: 'Delete Group',
      message: 'Delete this group? This erases all message history for everyone and cannot be undone.',
      confirmLabel: 'Delete Group',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/chat/groups/${targetGroup.id}`);
      setManagingGroup(false);
      if (selectedContactRef.current?.type === 'group' && selectedContactRef.current?.id === targetGroup.id) {
        closeChat();
      }
      fetchContacts();
    } catch (e) { toast.error('Failed to delete group'); }
  };

  const handleLeaveGroup = async () => {
    const targetGroup = selectedContact;
    if (targetGroup?.type !== 'group') return;
    const ok = await askConfirm({
      title: 'Leave Group',
      message: `Leave "${targetGroup.name}"? You'll need someone in the group to add you back.`,
      confirmLabel: 'Leave',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/chat/groups/${targetGroup.id}/members/${currentUser.id}`);
      if (selectedContactRef.current?.type === 'group' && selectedContactRef.current?.id === targetGroup.id) {
        closeChat();
      }
      fetchContacts();
    } catch (e) { toast.error('Failed to leave group'); }
  };

  const handleDeleteMessage = async (msgId) => {
    const targetThreadKey = threadKey;
    const targetTable = reactionTable;
    const ok = await askConfirm({
      title: 'Delete Message',
      message: 'Delete this message? It cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/chat/messages/${msgId}`, { params: { table: targetTable } });
      if (threadKeyRef.current === targetThreadKey) {
        setMessages(prev => prev.filter(m => m.id !== msgId));
      }
    } catch (e) {
      toast.error("Failed to delete message. It may be too old or you lack permission.");
    }
  };

  const submitEditMessage = async () => {
    const body = editBody;
    const msgId = editingMsgId;
    const targetThreadKey = threadKey;
    const targetTable = reactionTable;
    if (!body.trim()) return;
    try {
      await api.put(`/chat/messages/${msgId}`, { body, table: targetTable });
      if (threadKeyRef.current === targetThreadKey) {
        setMessages(prev => prev.map(m => m.id === msgId ? { ...m, body, edited: true } : m));
        setEditingMsgId(null);
      }
    } catch (e) {
      toast.error(formatApiError(e, "Failed to edit message. It may be too old or you lack permission."));
    }
  };


  const [notifSupported] = useState(typeof window !== 'undefined' && 'Notification' in window);
  const [notifOn, setNotifOn] = useState(false);
  const [notifPanelOpen, setNotifPanelOpen] = useState(false);

  const [isMobile, setIsMobile] = useState(false);
  const containerRef = useRef(null);
  const updateHeightRef = useRef(() => { });

  // Self-measuring height: don't trust any ancestor to hand us a correct
  // height through flex/percentage chains (a fixed-vh wrapper above us,
  // a third-party component that swallows flex context, etc). Instead,
  // measure exactly where we start in the viewport and size ourselves to
  // reach the bottom of the visible viewport. This also keeps the input
  // bar above a mobile on-screen keyboard via the visualViewport API.
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateHeight = () => {
      const viewportHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      const top = el.getBoundingClientRect().top;
      const nextHeight = Math.max(viewportHeight - top, 320);
      el.style.height = `${nextHeight}px`;
    };
    updateHeightRef.current = updateHeight;

    updateHeight();

    const raf = requestAnimationFrame(updateHeight);
    window.addEventListener('resize', updateHeight);
    window.addEventListener('orientationchange', updateHeight);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', updateHeight);
      window.visualViewport.addEventListener('scroll', updateHeight);
    }
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateHeight);
      window.removeEventListener('orientationchange', updateHeight);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', updateHeight);
        window.visualViewport.removeEventListener('scroll', updateHeight);
      }
    };
  }, []);

  // The SchreckNet banner above us hides on mobile while a chat is open, which
  // moves our top edge without any resize event: measure again.
  useLayoutEffect(() => { updateHeightRef.current(); }, [selectedContact]);

  const textareaRef = useRef(null);
  const [showScrollBtn, setShowScrollBtn] = useState(false);

  const messagesEndRef = useRef(null);
  const messagesListRef = useRef(null);
  const userScrollingRef = useRef(false);
  const initialScrollDoneRef = useRef(false);
  // Until this time the list is running revealMessage's smooth scroll. Its
  // first frames are still near the bottom, so the scroll handler used to
  // read them as "user is back at the bottom" and the next update snapped
  // the list down, cancelling the jump (deep links, saved messages).
  const jumpUntilRef = useRef(0);

  const isNearBottom = (el, pad = 150) => {
    if (!el) return true;
    const { scrollTop, scrollHeight, clientHeight } = el;
    return scrollHeight - scrollTop - clientHeight < pad;
  };

  const scrollToBottom = useCallback((smooth = false) => {
    const el = messagesListRef.current;
    if (!el) return;
    if (smooth) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else {
      el.scrollTop = el.scrollHeight;
    }
  }, []);

  const clearAttachment = useCallback(() => {
    setAttachment(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [previewUrl]);

  // After older messages are prepended keep the viewport on what the user was
  // reading, finish a pending jump once its message is in the DOM, or snap
  // to the latest message on initial conversation load before paint.
  useLayoutEffect(() => {
    const el = messagesListRef.current;
    if (!el) return;

    const anchor = prependAnchorRef.current;
    if (anchor) {
      el.scrollTop = el.scrollHeight - anchor.height + anchor.top;
      prependAnchorRef.current = null;
      return;
    }

    const jump = pendingJumpRef.current;
    if (jump && document.getElementById(`chat-msg-${jump}`)) {
      pendingJumpRef.current = null;
      revealMessage(jump);
      return;
    }

    if (!initialScrollDoneRef.current && messages.length > 0) {
      el.scrollTop = el.scrollHeight;
      initialScrollDoneRef.current = true;
      userScrollingRef.current = false;
      requestAnimationFrame(() => {
        if (!userScrollingRef.current && messagesListRef.current) {
          messagesListRef.current.scrollTop = messagesListRef.current.scrollHeight;
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages]);

  useEffect(() => {
    if (initialScrollDoneRef.current && !userScrollingRef.current) {
      scrollToBottom(false);
    }
  }, [messages, scrollToBottom]);

  useEffect(() => {
    userScrollingRef.current = false;
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    clearAttachment();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedContact]);

  useLayoutEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 150)}px`;
    }
  }, [newMessage]);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth <= 768);
    checkMobile();
    let observer;
    const currentContainer = containerRef.current;
    if (currentContainer && 'ResizeObserver' in window) {
      observer = new ResizeObserver(checkMobile);
      observer.observe(currentContainer);
    } else {
      window.addEventListener('resize', checkMobile);
    }
    return () => {
      if (observer) observer.disconnect();
      else window.removeEventListener('resize', checkMobile);
    };
  }, []);

  // notifOn = the "SchreckNet messages" category: it lights the footer toggle and
  // gates the in-tab Notification below. The toggle opens the shared preferences panel.
  useEffect(() => {
    getPushSettings().then(settings => setNotifOn(!!settings.chat)).catch(() => { });
  }, []);

  const pageVisibleRef = useRef(!document.hidden);
  useEffect(() => {
    const onVis = () => { pageVisibleRef.current = !document.hidden; };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const threadKey = useMemo(() => {
    if (!selectedContact) return 'none';
    if (selectedContact.type === 'user') return `u-${selectedContact.id}`;
    if (selectedContact.type === 'group') return `g-${selectedContact.id}`;
    return isAdmin ? `n-${selectedContact.id}-p-${selectedPlayerId || 'none'}` : `n-${selectedContact.id}`;
  }, [selectedContact, selectedPlayerId, isAdmin]);
  const threadKeyRef = useRef(threadKey);
  threadKeyRef.current = threadKey;

  const prevThreadKeyRef = useRef(threadKey);
  useEffect(() => {
    if (prevThreadKeyRef.current !== threadKey) {
      prevThreadKeyRef.current = threadKey;
      if (!isMobile && textareaRef.current) textareaRef.current.focus();
    }
  }, [threadKey, isMobile]);

  const lastTsRef = useRef(0);
  const initialSyncRef = useRef(true);
  // Content fingerprint of the last history applied, so edits, deletes and
  // queued->sent changes (none of which add a newer message) still re-render.
  const lastSigRef = useRef('');
  // Newest inbound message already marked read in the open thread.
  const lastReadTsRef = useRef(0);
  // load() only needs users for a notification title; reading it through a
  // ref keeps every contacts refresh from re-fetching the open thread.
  const usersRef = useRef([]);
  usersRef.current = users;

  useEffect(() => {
    loadSeqRef.current += 1;
    initialSyncRef.current = true;
    initialScrollDoneRef.current = false;
    userScrollingRef.current = false;
    setShowScrollBtn(false);
    lastTsRef.current = 0;
    lastSigRef.current = '';
    lastReadTsRef.current = 0;
    pendingJumpRef.current = null;
    setHasMore(false);
    setConvSettings({ theme: null, emoji: null });
    setSearchQ('');
    setSearchResults(null);
    setMediaList({ items: [], hasMore: false, loaded: false });
    setPanelPicker(null);
    setIsUploading(false);
    setUploadProgress(0);
    setMessages([]);
    setNpcConvos([]);
    setReplyTo(null);
    setMentionQuery(null);
    setError('');
  }, [threadKey]);

  const isInbound = useCallback((m) => {
    if (!selectedContact) return false;
    if (selectedContact.type === 'user') return m.sender_id !== currentUser?.id;
    if (selectedContact.type === 'group') return m.sender_id !== currentUser?.id;
    if (isAdmin) return m.sender_id !== 'npc';
    return m.sender_id === 'npc';
  }, [selectedContact, currentUser, isAdmin]);

  const notify = useCallback((title, body, icon) => {
    try {
      if (!notifSupported) return;
      if (!notifOn) return;
      if (Notification.permission !== 'granted') return;
      const opts = { body, icon, badge: icon, tag: `comms-${threadKey}` };
      new Notification(title, opts);
    } catch { /* noop */ }
  }, [notifSupported, notifOn, threadKey]);

  useEffect(() => {
    // Auth rides along as the httpOnly session cookie, nothing to attach
    // here manually. Still surface "session expired" if a request 401s.
    const id = api.interceptors.response.use(res => res, err => {
      if (err?.response?.status === 401) setError('Your session expired. Please log in again.');
      return Promise.reject(err);
    });
    return () => api.interceptors.response.eject(id);
  }, []);

  const isAuthenticated = !!currentUser;

  // Who has the site open (see realtime.js). `admins` are the Storytellers,
  // who answer as NPCs, so an NPC counts as reachable while one is online.
  const [presence, setPresence] = useState({ online: new Set(), admins: new Set() });
  const [connected, setConnected] = useState(socket.connected);
  useEffect(() => {
    const load = () => socket.emit('presence:get', (snap) => {
      if (snap) setPresence({ online: new Set(snap.online.map(Number)), admins: new Set(snap.admins.map(Number)) });
    });
    const onUpdate = ({ userId, online, admin }) => setPresence(prev => {
      const next = { online: new Set(prev.online), admins: new Set(prev.admins) };
      const id = Number(userId);
      if (online) {
        next.online.add(id);
        if (admin) next.admins.add(id);
      } else {
        next.online.delete(id);
        next.admins.delete(id);
      }
      return next;
    });
    const onConnect = () => { setConnected(true); load(); };
    const onDisconnect = () => setConnected(false);
    if (socket.connected) load();
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('presence:update', onUpdate);
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('presence:update', onUpdate);
    };
  }, []);
  const isUserOnline = (id) => presence.online.has(Number(id));
  const storytellerOnline = [...presence.admins].some(id => id !== Number(currentUser?.id));

  // --- My own controls: pin to top, mute, block, saved (back: migration 0086) ---
  const prefKey = (c) => (c ? `${c.type[0]}:${c.id}` : null);
  const prefOf = (c) => chatPrefs.prefs[prefKey(c)] || {};
  const isPinnedChat = (c) => !!prefOf(c).pinned_at;
  const mutedUntil = (c) => {
    const until = prefOf(c).muted_until;
    return until && new Date(until) > new Date() ? new Date(until) : null;
  };
  const blockedByMe = (c) => c?.type === 'user' && chatPrefs.blocked.has(Number(c.id));
  const blockedMe = (c) => c?.type === 'user' && chatPrefs.blockedBy.has(Number(c.id));
  const contactName = (c) => (c ? c.char_name || c.display_name || c.name || 'them' : '');

  const saveChatPref = async (c, patch) => {
    const key = prefKey(c);
    try {
      const { data } = await api.put('/chat/prefs', { key, ...patch });
      setChatPrefs(cur => ({ ...cur, prefs: { ...cur.prefs, [key]: { pinned_at: data.pinned_at, muted_until: data.muted_until } } }));
      if ('mute' in patch) toast.success(patch.mute ? 'Notifications muted' : 'Notifications back on');
    } catch (e) {
      toast.error(formatApiError(e, 'Could not save that.'));
    }
  };

  const setBlocked = async (c, block) => {
    if (block && !(await askConfirm({
      title: `Block ${contactName(c)}?`,
      message: `${contactName(c)} will see that you blocked them, and neither of you can write to the other until you unblock. Group chats are not affected.`,
      confirmLabel: 'Block',
      danger: true,
    }))) return;
    try {
      if (block) await api.post('/chat/blocks', { user_id: c.id });
      else await api.delete(`/chat/blocks/${c.id}`);
      setChatPrefs(cur => {
        const blocked = new Set(cur.blocked);
        if (block) blocked.add(Number(c.id)); else blocked.delete(Number(c.id));
        return { ...cur, blocked };
      });
      toast.success(block ? `You blocked ${contactName(c)}` : `You unblocked ${contactName(c)}`);
    } catch (e) {
      toast.error(formatApiError(e, block ? 'Could not block.' : 'Could not unblock.'));
    }
  };

  const loadSaved = useCallback(async () => {
    try {
      const { data } = await api.get('/chat/saved');
      setSavedList({ items: data.saved || [], loaded: true });
    } catch {
      setSavedList(cur => ({ ...cur, loaded: true }));
    }
  }, []);
  useEffect(() => { if (isAuthenticated) loadSaved(); }, [isAuthenticated, loadSaved]);
  const savedIds = useMemo(() => new Set(savedList.items.map(s => `${s.message_table}:${s.id}`)), [savedList.items]);

  // Background Contacts Fetcher
  const fetchContacts = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const [{ data: u }, { data: n }, { data: g }, { data: p }] = await Promise.all([
        api.get('/chat/users'),
        api.get('/chat/npcs'),
        api.get('/chat/groups'),
        api.get('/chat/prefs').catch(() => ({ data: null })),
      ]);
      setUsers(sortContacts((u.users || []).map(asUserContact)));
      setNpcs(sortContacts((n.npcs || []).map(asNpcContact)));
      setGroups(sortContacts((g.groups || []).map(asGroupContact)));
      if (p) setChatPrefs({ prefs: p.prefs || {}, blocked: new Set(p.blocked || []), blockedBy: new Set(p.blocked_by || []) });
    } catch (e) {
      if (e?.response?.status === 401) setError('Your session expired. Please log in again.');
    }
  }, [isAuthenticated]);

  // Track page visibility to pause polling entirely when the user is in another tab
  const [isTabVisible, setIsTabVisible] = useState(() => (typeof document !== 'undefined' ? !document.hidden : true));
  useEffect(() => {
    const handleVisibility = () => {
      const visible = !document.hidden;
      setIsTabVisible(visible);
      if (visible) {
        // Immediate sync upon returning to tab
        setSocketRefreshTick((t) => t + 1);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  // Real-time group chat: join socket room for active group
  useEffect(() => {
    if (selectedContact?.type === 'group' && selectedContact?.id) {
      socket.emit('join_group', selectedContact.id);
      return () => {
        socket.emit('leave_group', selectedContact.id);
      };
    }
  }, [selectedContact?.type, selectedContact?.id]);

  // Initial Load & Polling setup. Pauses when tab is hidden.
  // With real-time WebSocket events, a 90s safety fallback is used while visible.
  useEffect(() => {
    setLoading(true);
    fetchContacts().finally(() => setLoading(false));

    if (!isTabVisible) return;
    const intervalMs = socket.connected ? 90000 : 30000;
    const contactInterval = setInterval(fetchContacts, intervalMs);
    return () => clearInterval(contactInterval);
  }, [fetchContacts, creatingGroup, isTabVisible]);

  // Socket-driven instant refresh. Deliberately a separate effect:
  // this must NEVER toggle `loading` (that would flash the skeleton),
  // it silently re-runs fetchContacts() and bumps socketRefreshTick to
  // sync whichever thread is currently open within 300ms.
  // One tick re-syncs the open thread, its reactions and the contact lists:
  // 5-6 requests. Messages, reactions and reconnects arrive in bursts (a busy
  // group, a server hiccup reconnecting every client), and a tick per event
  // fed the 2026-11-04 overload, so ticks are coalesced: ~300 ms after a quiet
  // moment, never closer than 2 s apart.
  const [socketRefreshTick, setSocketRefreshTick] = useState(0);
  useEffect(() => {
    const bump = coalesce(() => setSocketRefreshTick((t) => t + 1), { delay: 300, gap: 2000 });
    const handleRefresh = (payload) => {
      if (payload?.type === 'pin' && payload?.messageId !== undefined && payload?.is_pinned !== undefined) {
        setMessages(prev => prev.map(m => m.id === payload.messageId ? { ...m, is_pinned: payload.is_pinned } : m));
      }
      if (payload?.type === 'saved') { loadSaved(); return; }
      bump();
    };
    socket.on('chat:refresh', handleRefresh);
    socket.on('chat:reactions', bump);
    socket.on('connect', bump);
    return () => {
      bump.cancel();
      socket.off('chat:refresh', handleRefresh);
      socket.off('chat:reactions', bump);
      socket.off('connect', bump);
    };
  }, []);
  // "<name> is typing": back/realtime.js relays chat:typing. Keyed like
  // threadKey; each hint lasts 4 s unless renewed (the typist sends one ~2.5 s).
  useEffect(() => {
    const onTyping = (p) => {
      if (!p?.id || Number(p.userId) === Number(currentUser?.id)) return;
      const key = p.kind === 'user' ? `u-${p.id}`
        : p.kind === 'group' ? `g-${p.id}`
          : isAdmin ? `n-${p.id}-p-${p.userId}` : `n-${p.id}`;
      setTyping(cur => ({ ...cur, [key]: { userId: p.userId, until: Date.now() + 4000 } }));
      setTimeout(() => setTyping(cur => {
        const now = Date.now();
        const live = Object.entries(cur).filter(([, t]) => t.until > now);
        return live.length === Object.keys(cur).length ? cur : Object.fromEntries(live);
      }), 4100);
    };
    socket.on('chat:typing', onTyping);
    return () => socket.off('chat:typing', onTyping);
  }, [isAdmin, currentUser?.id]);

  // The three contact lists (3 requests) only reorder and badge the OTHER chats:
  // refreshed at most every 6 s, the open thread keeps the 2 s pace above.
  const fetchContactsRef = useRef(fetchContacts);
  fetchContactsRef.current = fetchContacts;
  const refreshContacts = useMemo(() => coalesce(() => fetchContactsRef.current(), { delay: 0, gap: 6000 }), []);
  useEffect(() => () => refreshContacts.cancel(), [refreshContacts]);
  useEffect(() => {
    if (socketRefreshTick === 0) return; // skip initial render
    refreshContacts();
  }, [socketRefreshTick, refreshContacts]);

  // Admin-only: keep the "Pending" (queued NPC messages) count/list fresh.
  // Reuses the same chat:refresh socket signal as contacts, plus a slow
  // poll fallback and an explicit tick bumped right after queue/cancel actions.
  const fetchPendingQueue = useCallback(async () => {
    if (!isAdmin || !isAuthenticated) return;
    setPendingLoading(true);
    try {
      const { data } = await api.get('/admin/chat/npc/queued');
      setPendingQueue(data.queued || []);
    } catch (e) {
      // silent fail — non-critical panel
    } finally {
      setPendingLoading(false);
    }
  }, [isAdmin, isAuthenticated]);

  useEffect(() => {
    if (!isAdmin) return;
    fetchPendingQueue();
    const interval = setInterval(fetchPendingQueue, 60000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, socketRefreshTick, pendingRefreshTick]);

  const cancelPendingMessage = async (id) => {
    try {
      await api.delete(`/admin/chat/npc/queued/${id}`);
      setPendingQueue(prev => prev.filter(m => m.id !== id));
      setMessages(prev => prev.map(m => (m.id === id && m.status === 'queued') ? { ...m, status: 'cancelled' } : m));
    } catch (e) {
      toast.error('Failed to cancel queued message.');
    }
  };

  /* Reactions (double-tap-to-like + emoji react) */
  // Double-tap-to-like is a thumbs up, not a heart: it reads as
  // acknowledgement rather than affection, which is what a tap actually means.
  const LIKE_EMOJI = '👍';
  const convEmoji = convSettings.emoji || LIKE_EMOJI;

  // The last slot is the player's own clan crest in place of the heart.
  // When an admin is in an NPC conversation (acting as that NPC), the last slot
  // displays the NPC's clan crest. Otherwise, admins have no character loaded
  // and clanless characters have no crest, falling back to the ankh.
  const mySigil = useMemo(() => {
    if (isAdmin && selectedContact?.type === 'npc') {
      const npcClan = selectedContact?.clan || npcs.find(n => n.id === selectedContact?.id)?.clan;
      return (npcClan && clanToken(npcClan)) || ANKH;
    }
    if (isAdmin) return ANKH;
    return clanToken(myChar?.clan || myChar?.sheet?.clan) || ANKH;
  }, [isAdmin, selectedContact, npcs, myChar]);
  const QUICK_REACTIONS = useMemo(
    () => ['👍', '😂', '😮', '😢', '🙏', mySigil],
    [mySigil]
  );

  // Maps selectedContact.type to the discriminator the backend expects:
  // must match ALLOWED_REACTION_TABLES / EDITABLE_MESSAGE_TABLES in back/routes/chat.js.
  // Also sent on edit/delete, since message ids collide across these tables.
  const reactionTable = selectedContact?.type === 'group'
    ? 'chat_group_messages'
    : selectedContact?.type === 'user'
      ? 'chat_messages'
      : selectedContact?.type === 'npc'
        ? 'npc_messages'
        : null;

  const [reactionsByMsgId, setReactionsByMsgId] = useState({});
  const [reactionPickerFor, setReactionPickerFor] = useState(null);
  const [fullReactionPickerFor, setFullReactionPickerFor] = useState(null);
  const [viewingReactionsMsg, setViewingReactionsMsg] = useState(null);
  const [forwardingMsg, setForwardingMsg] = useState(null);
  const [selectedReactionTab, setSelectedReactionTab] = useState('all');
  const lastTapRef = useRef({});
  const holdTimerRef = useRef(null);
  const holdFiredRef = useRef(false);
  const pillHoldTimerRef = useRef(null);
  const pillHoldFiredRef = useRef(false);

  useEffect(() => {
    if (!reactionPickerFor && !fullReactionPickerFor) return;
    const handleOutside = (e) => {
      if (e.target.closest?.('[data-reaction-ui]')) return;
      setReactionPickerFor(null);
      setFullReactionPickerFor(null);
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [reactionPickerFor, fullReactionPickerFor]);

  const toggleReaction = useCallback(async (msgId, emoji) => {
    const targetTable = reactionTable;
    const targetThreadKey = threadKey;
    if (!targetTable || String(msgId).startsWith('temp_')) return; // can't react to a message that hasn't finished sending yet
    try {
      const { data } = await api.post(`/chat/messages/${msgId}/reactions`, { table: targetTable, emoji });
      if (threadKeyRef.current === targetThreadKey) {
        setReactionsByMsgId(prev => ({ ...prev, [msgId]: data.reactions || [] }));
      }
    } catch (e) {
      // Reactions are a nice-to-have on top of chat: fail silently rather
      // than surfacing an error banner for something this minor.
    }
    if (threadKeyRef.current === targetThreadKey) {
      setReactionPickerFor(null);
      setFullReactionPickerFor(null);
    }
  }, [reactionTable, threadKey]);

  const handlePillPointerDown = useCallback((item, emoji) => {
    pillHoldFiredRef.current = false;
    pillHoldTimerRef.current = setTimeout(() => {
      pillHoldFiredRef.current = true;
      setSelectedReactionTab(emoji);
      setViewingReactionsMsg(item);
    }, 450);
  }, []);

  const handlePillPointerUp = useCallback((item, emoji) => {
    clearTimeout(pillHoldTimerRef.current);
    if (pillHoldFiredRef.current) {
      pillHoldFiredRef.current = false;
      return;
    }
    toggleReaction(item.id, emoji);
  }, [toggleReaction]);

  const handlePillPointerCancel = useCallback(() => {
    clearTimeout(pillHoldTimerRef.current);
    pillHoldFiredRef.current = false;
  }, []);

  // Works for both mouse double-click and touch double-tap: onClick fires
  // for both, so tracking tap timing here covers desktop and mobile with one
  // handler instead of relying on onDoubleClick (touch-unreliable).
  // If a hold already opened the picker we suppress the click so it doesn't
  // also count as the first half of a double-tap.
  const handleBubbleTap = useCallback((msgId) => {
    if (holdFiredRef.current) { holdFiredRef.current = false; return; }
    const now = Date.now();
    const last = lastTapRef.current[msgId] || 0;
    if (now - last < 300) {
      lastTapRef.current[msgId] = 0;
      toggleReaction(msgId, convEmoji);
    } else {
      lastTapRef.current[msgId] = now;
    }
  }, [toggleReaction, convEmoji]);

  // Long-press (500ms hold) opens the quick-reaction picker without toggling a
  // reaction. Works for both touch and mouse via the unified Pointer Events API.
  // On touch screens a hold opens the action sheet (reactions + Reply, Copy,
  // Edit, Delete...), since the hover action row never shows there.
  const [actionSheetMsg, setActionSheetMsg] = useState(null);
  const handleBubblePointerDown = useCallback((e, item) => {
    if (String(item.id).startsWith('temp_')) return;
    holdFiredRef.current = false;
    holdTimerRef.current = setTimeout(() => {
      holdFiredRef.current = true;
      if (isMobile) {
        navigator.vibrate?.(10);
        setActionSheetMsg(item);
      } else {
        setReactionPickerFor(p => (p === item.id ? null : item.id));
      }
    }, 500);
  }, [isMobile]);

  const handleBubblePointerCancel = useCallback(() => {
    clearTimeout(holdTimerRef.current);
  }, []);

  // Batch-fetch reaction summaries for whichever messages are currently
  // shown. Re-runs when the set of message ids changes (new message
  // arrived), when a socket 'chat:refresh' fires (someone else may have
  // reacted: the message content itself wouldn't have changed, so the
  // message-polling effect alone wouldn't catch that), and on its own slow
  // interval as a safety net if sockets are ever down.
  const messageIdsKey = useMemo(
    () => messages.filter(m => !String(m.id).startsWith('temp_')).map(m => m.id).join(','),
    [messages]
  );
  useEffect(() => {
    if (!reactionTable || !messageIdsKey) { setReactionsByMsgId({}); return; }
    let active = true;
    const fetchReactions = () => {
      const ids = messageIdsKey.split(',').map(Number);
      api.post('/chat/messages/reactions/batch', { table: reactionTable, ids })
        .then(({ data }) => { if (active) setReactionsByMsgId(data.reactions || {}); })
        .catch(() => { });
    };
    fetchReactions();
    if (!isTabVisible) return () => { active = false; };
    const intervalMs = socket.connected ? 90000 : 30000;
    const interval = setInterval(fetchReactions, intervalMs);
    return () => { active = false; clearInterval(interval); };
  }, [messageIdsKey, reactionTable, socketRefreshTick, isTabVisible]);

  const PAGE_SIZE = 50;
  const byTime = (a, b) => (new Date(a.created_at) - new Date(b.created_at)) || (a.id - b.id);

  // One page of the open conversation, normalised to what the list renders.
  // `qs` carries the paging params (see back/utils/chatConversation.js).
  const fetchHistory = async (qs) => {
    const c = selectedContact;
    let res;
    let msgs;
    if (c.type === 'group') {
      res = await api.get(`/chat/groups/${c.id}/history?${qs}`);
      msgs = (res.data.messages || []).map(m => ({
        id: m.id, body: m.body, created_at: m.created_at, sender_id: m.sender_id,
        sender_name: m.char_name || m.display_name, sender_clan: m.clan,
        attachment_id: m.attachment_id, edited: m.edited, emoji_size: m.emoji_size, type: m.type, reply: toReply(m), forwarded_from: m.forwarded_from,
        is_pinned: Boolean(m.is_pinned), pinned_at: m.pinned_at || null, pinned_by: m.pinned_by || null,
      }));
    } else if (c.type === 'user') {
      res = await api.get(`/chat/history/${c.id}?${qs}`);
      msgs = (res.data.messages || []).map(m => ({
        id: m.id, body: m.body, created_at: m.created_at,
        read_at: m.read_at, delivered_at: m.delivered_at,
        sender_id: m.sender_id,
        attachment_id: m.attachment_id, edited: m.edited, emoji_size: m.emoji_size, type: m.type, reply: toReply(m), forwarded_from: m.forwarded_from,
        is_pinned: Boolean(m.is_pinned), pinned_at: m.pinned_at || null, pinned_by: m.pinned_by || null,
      }));
    } else if (isAdmin) {
      res = await api.get(`/admin/chat/npc-history/${c.id}/${selectedPlayerId}?${qs}`);
      msgs = (res.data.messages || []).map(m => ({
        id: m.id, body: m.body, created_at: m.created_at, sender_id: m.from_side === 'npc' ? 'npc' : selectedPlayerId, _from: m.from_side,
        attachment_id: m.attachment_id, edited: m.edited, emoji_size: m.emoji_size, status: m.status, type: m.type, reply: toReply(m), forwarded_from: m.forwarded_from,
        is_pinned: Boolean(m.is_pinned), pinned_at: m.pinned_at || null, pinned_by: m.pinned_by || null,
      }));
    } else {
      res = await api.get(`/chat/npc-history/${c.id}?${qs}`);
      msgs = (res.data.messages || []).map(m => ({
        id: m.id, body: m.body, created_at: m.created_at,
        sender_id: m.from_side === 'user' ? currentUser.id : 'npc', _from: m.from_side,
        attachment_id: m.attachment_id, edited: m.edited, emoji_size: m.emoji_size, type: m.type, reply: toReply(m), forwarded_from: m.forwarded_from,
        is_pinned: Boolean(m.is_pinned), pinned_at: m.pinned_at || null, pinned_by: m.pinned_by || null,
      }));
    }
    msgs.sort(byTime);
    return { msgs, hasMore: !!res.data.has_more, settings: res.data.settings || null };
  };

  // Prepends messages older than what's loaded (deduplicated).
  const prependMessages = (older) => setMessages(prev => {
    const ids = new Set(prev.map(m => m.id));
    return [...older.filter(m => !ids.has(m.id)), ...prev];
  });

  // Ref, not the state: several scroll events can land before a re-render.
  const loadingOlderRef = useRef(false);
  const loadOlder = async () => {
    if (!hasMore || loadingOlderRef.current || !selectedContact) return;
    const oldest = messages.find(m => !String(m.id).startsWith('temp_'));
    if (!oldest) return;
    const seq = loadSeqRef.current;
    loadingOlderRef.current = true;
    setLoadingOlder(true);
    try {
      const page = await fetchHistory(`limit=${PAGE_SIZE}&before=${oldest.id}`);
      if (loadSeqRef.current !== seq) return;
      const el = messagesListRef.current;
      if (el) prependAnchorRef.current = { height: el.scrollHeight, top: el.scrollTop };
      prependMessages(page.msgs);
      setHasMore(page.hasMore);
    } catch (e) {
      toast.error('Could not load older messages.');
    } finally {
      loadingOlderRef.current = false;
      setLoadingOlder(false);
    }
  };

  const handleListScroll = (e) => {
    const el = e.currentTarget;
    if (!initialScrollDoneRef.current) return;
    if (Date.now() < jumpUntilRef.current) return; // our own jump animating, not the user
    const nearBottom = isNearBottom(el);
    userScrollingRef.current = !nearBottom;
    setShowScrollBtn(!isNearBottom(el, 300));
    if (el.scrollTop < 150) loadOlder();
  };

  // Active Conversation Message Polling
  useEffect(() => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }

    const load = async () => {
      if (!selectedContact) return;
      const mySeq = loadSeqRef.current;
      try {
        let msgs = [];
        let hasNewMessages = false;
        let isInitialLoad = initialSyncRef.current;

        const shouldFetchMessages = !(isAdmin && selectedContact.type === 'npc' && !selectedPlayerId);

        if (shouldFetchMessages) {
          const page = await fetchHistory(`limit=${PAGE_SIZE}`);
          msgs = page.msgs;
          if (loadSeqRef.current === mySeq) {
            if (isInitialLoad) setHasMore(page.hasMore);
            if (page.settings) {
              setConvSettings(prev => (prev.theme === page.settings.theme && prev.emoji === page.settings.emoji ? prev : page.settings));
            }
          }
          const newestTs = msgs.reduce((t, m) => Math.max(t, new Date(m.created_at).getTime()), 0);

          hasNewMessages = newestTs > lastTsRef.current;
          const sig = msgs.map(m => `${m.id}:${m.edited ? 1 : 0}:${m.status || ''}:${m.read_at ? 1 : 0}${m.delivered_at ? 1 : 0}:${m.body}`).join('|');
          const contentChanged = sig !== lastSigRef.current;

          if (loadSeqRef.current !== mySeq) return;

          const newestInbound = msgs.reduce((t, m) => (isInbound(m) ? Math.max(t, new Date(m.created_at).getTime()) : t), 0);
          if (isInitialLoad) {
            lastReadTsRef.current = newestInbound;
          } else if (newestInbound > lastReadTsRef.current && !document.hidden) {
            lastReadTsRef.current = newestInbound;
            markThreadReadRef.current(selectedContact, selectedPlayerId);
          }

          if (isInitialLoad || hasNewMessages || contentChanged) {
            lastSigRef.current = sig;
            if (hasNewMessages && !isInitialLoad) {
              const inboundNew = msgs.filter(m => new Date(m.created_at).getTime() > lastTsRef.current && isInbound(m));
              const latestIn = inboundNew[inboundNew.length - 1];
              const mute = chatPrefsRef.current.prefs[prefKey(selectedContact)]?.muted_until;
              const silenced = mute && new Date(mute) > new Date()
                && !(selectedContact.type === 'group' && myNameRef.current && String(latestIn?.body || '').toLowerCase().includes(`@${myNameRef.current.toLowerCase()}`));
              if (inboundNew.length && !silenced && (document.hidden || !pageVisibleRef.current)) {
                const latest = latestIn;
                let title = 'New Message';
                let icon = '/img/ATT-logo(1).webp';

                if (selectedContact.type === 'group') {
                  title = `${selectedContact.name}: ${latest.sender_name || 'Someone'}`;
                } else if (selectedContact.type === 'user') {
                  title = selectedContact.char_name || selectedContact.display_name;
                  icon = symlogo(selectedContact.clan) || icon;
                } else {
                  title = isAdmin && selectedPlayerId ? `${selectedContact.name} ↔ ${usersRef.current.find(u => u.id === selectedPlayerId)?.char_name || 'Kindred'}` : selectedContact.name;
                  icon = symlogo(selectedContact.clan) || icon;
                }
                const notificationBody = latest.attachment_id ? '📷 Image Attachment' : (latest.body || 'New message');
                notify(title, notificationBody, icon);
              }
            }
            lastTsRef.current = Math.max(lastTsRef.current, newestTs);
            setMessages(prev => {
              const serverIds = new Set(msgs.map(m => m.id));
              const localOnly = prev.filter(m => String(m.id).startsWith('temp_') && !serverIds.has(m.id));
              // Older pages loaded by scrolling up stay; the latest page replaces the rest.
              const first = msgs[0];
              const older = first ? prev.filter(m => !String(m.id).startsWith('temp_') && byTime(m, first) < 0) : [];
              return [...older, ...msgs, ...localOnly];
            });

            if (selectedContact.type === 'user' && !isAdmin && msgs.length > 0) {
              api.post('/chat/delivered', { sender_id: selectedContact.id }).catch(() => { });
            }
          }
        }

        // ---> Admin Roster Sync <---
        if (isAdmin && selectedContact.type === 'npc' && isAuthenticated) {
          try {
            const res = await api.get(`/admin/chat/npc-conversations/${selectedContact.id}`);
            if (loadSeqRef.current !== mySeq) return;
            const rows = (res.data?.conversations || []).map(r => ({
              user_id: r.user_id,
              display_name: r.display_name || '',
              char_name: r.char_name || '',
              last_message_at: r.last_message_at || null,
              last_incoming_at: r.last_incoming_at || null,
              unread_count: r.unread_count || 0
            }));
            // Whoever wrote to this NPC most recently goes on top.
            const lastIn = (r) => new Date(r.last_incoming_at || r.last_message_at || 0);
            rows.sort((a, b) => lastIn(b) - lastIn(a));
            setNpcConvos(rows);
          } catch (e) {
            // silent fail
          }
        }

        initialSyncRef.current = false;
      } catch (e) {
        if (loadSeqRef.current !== mySeq) return;
        if (initialSyncRef.current) {
          setError(e?.response?.status === 401 ? 'Your session expired. Please log in again.' : 'Could not load messages.');
        }
      }
    };

    load();
    if (!isTabVisible) return;
    // Slow safety net: 'chat:refresh' covers real-time delivery via WebSocket,
    // so this interval only catches edge cases or reconnects.
    const intervalMs = socket.connected ? 60000 : 15000;
    pollRef.current = setInterval(load, intervalMs);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
    // socketRefreshTick is intentionally a dependency, not used in the body:
    // bumping it re-runs this effect, which calls load() immediately: the
    // same function this effect already runs on mount/selection-change and
    // every interval tick, just triggered on-demand by the socket event
    // instead of only on a timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedContact, selectedPlayerId, isAdmin, isAuthenticated, currentUser?.id, threadKey, isInbound, notify, socketRefreshTick, isTabVisible]);

  /* --- File Handling --- */
  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/') && !file.type.startsWith('audio/')) {
      toast.error('Only images and audio files are allowed');
      return;
    }

    const MAX_MB = 50;
    const MAX_BYTES = MAX_MB * 1024 * 1024;
    if (file.size > MAX_BYTES) {
      toast.error(`File size too large (max ${MAX_MB}MB)`);
      return;
    }

    setAttachment(file);
    setPreviewUrl(prev => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });

    if (textareaRef.current) textareaRef.current.focus();
  };

  /* --- Sending Logic --- */
  // `text` sends something other than the composer (the conversation emoji).
  // Resolves true once the message is stored; a draft is only deleted then.
  const doSend = async ({ queue = false, text, emojiSize = null, withReply = true } = {}) => {
    if (!canSend) return false;
    // The conversation emoji button sends `text` on its own: the typed draft
    // and any picked attachment stay in the composer.
    const fromComposer = text == null;
    const body = (fromComposer ? newMessage : text).trim();
    const file = fromComposer ? attachment : null;

    const targetContact = selectedContact;
    const targetPlayerId = selectedPlayerId;
    const targetThreadKey = threadKey;

    if ((!body && !file) || !targetContact) return false;
    if (isAdmin && targetContact.type === 'npc' && !targetPlayerId) return false;
    if (sendingThreadsRef.current.has(targetThreadKey)) return false;

    const isSameThread = () => mountedRef.current && threadKeyRef.current === targetThreadKey;

    setThreadSending(targetThreadKey, true);
    let attachmentId = file ? (uploadedChatFiles.get(file) || null) : null;
    const quoted = withReply ? replyTo : null;
    const sig = [targetThreadKey, body, file?.name, file?.size, quoted?.id, queue, emojiSize].join('|');
    const existingKey = sendKeysRef.current.get(targetThreadKey);
    if (existingKey?.sig !== sig) sendKeysRef.current.set(targetThreadKey, { sig, key: crypto.randomUUID() });
    const idem = { headers: { 'Idempotency-Key': sendKeysRef.current.get(targetThreadKey).key } };

    // Clear text-only composer immediately so switching chats right after Send
    // never leaves the just-sent text sitting as a draft for the next switch.
    const optimisticCleared = fromComposer && !file;
    if (optimisticCleared) {
      setNewMessage('');
      setShowEmojiPicker(false);
      if (quoted) setReplyTo(null);
      setDrafts(prev => ({ ...prev, [targetThreadKey]: '' }));
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
    }

    try {
      if (file && !attachmentId) {
        setIsUploading(true);
        setUploadProgress(0);
        const formData = new FormData();
        formData.append('file', file);

        try {
          const res = await api.post('/chat/upload', formData, {
            onUploadProgress: (e) => {
              if (!isSameThread() || !e.total) return;
              const p = Math.round((e.loaded * 100) / e.total);
              setUploadProgress(p);
            }
          });
          attachmentId = res.data.id;
          if (attachmentId) uploadedChatFiles.set(file, attachmentId);
        } catch (err) {
          console.error('Upload error:', err?.response?.data || err);
          toast.error(formatApiError(err, 'Failed to upload file. Check file size and type.'));
          return false;
        }
      }

      const payload = { body, attachment_id: attachmentId, reply_to_id: quoted?.id || null, emoji_size: emojiSize };
      let newMsg = null;

      if (targetContact.type === 'group') {
        const { data } = await api.post(`/chat/groups/${targetContact.id}/messages`, payload, idem);
        if (data && data.message) {
          newMsg = { ...data.message, sender_id: currentUser.id, sender_name: 'Me' };
        } else {
          newMsg = {
            id: generateTempId(),
            body,
            created_at: new Date().toISOString(),
            sender_id: currentUser.id,
            sender_name: 'Me',
            attachment_id: attachmentId
          };
        }
        setGroups(prev => sortContacts(prev.map(g => g.id === targetContact.id ? { ...g, last_message_at: Date.now(), unread_count: 0 } : g)));
      }
      else if (targetContact.type === 'user') {
        const { data } = await api.post('/chat/messages', { recipient_id: targetContact.id, ...payload }, idem);
        if (data && data.message) {
          newMsg = data.message;
        } else {
          newMsg = {
            id: generateTempId(),
            body,
            created_at: new Date().toISOString(),
            sender_id: currentUser.id,
            attachment_id: attachmentId
          };
        }

        setUsers(prev => {
          const updated = prev.map(u =>
            u.id === targetContact.id ? { ...u, last_message_at: Date.now(), unread_count: 0 } : u
          );
          return sortContacts(updated);
        });

        api.post('/chat/read', { sender_id: targetContact.id }).catch(() => { });
      }
      else {
        if (isAdmin) {
          const { data } = await api.post('/admin/chat/npc/messages', { npc_id: targetContact.id, user_id: targetPlayerId, queue, ...payload }, idem);
          if (data && data.message) {
            newMsg = {
              id: data.message.id,
              body: data.message.body,
              created_at: data.message.created_at,
              sender_id: 'npc',
              _from: 'npc',
              attachment_id: data.message.attachment_id,
              emoji_size: data.message.emoji_size,
              status: data.message.status
            };
          } else {
            newMsg = {
              id: generateTempId(),
              body,
              created_at: new Date().toISOString(),
              sender_id: 'npc',
              _from: 'npc',
              attachment_id: attachmentId,
              status: queue ? 'queued' : 'sent'
            };
          }
          setPendingRefreshTick(t => t + 1);
        } else {
          const { data } = await api.post('/chat/npc/messages', { npc_id: targetContact.id, ...payload }, idem);
          if (data && data.message) {
            newMsg = {
              id: data.message.id,
              body: data.message.body,
              created_at: data.message.created_at,
              sender_id: currentUser.id,
              _from: 'user',
              attachment_id: data.message.attachment_id,
              emoji_size: data.message.emoji_size
            };
          } else {
            newMsg = {
              id: generateTempId(),
              body,
              created_at: new Date().toISOString(),
              sender_id: currentUser.id,
              _from: 'user',
              attachment_id: attachmentId
            };
          }

          setNpcs(prev => {
            const updated = prev.map(n =>
              n.id === targetContact.id ? { ...n, last_message_at: Date.now() } : n
            );
            return sortContacts(updated);
          });
        }
      }

      sendKeysRef.current.delete(targetThreadKey);
      setDrafts(prev => ({ ...prev, [targetThreadKey]: '' }));

      if (isSameThread()) {
        if (newMsg) {
          // Show the quote right away; the next history poll replaces this
          // with the server's own copy of the reply preview.
          if (quoted) newMsg = { ...newMsg, reply: quoted };
          // A poll or socket refresh that ran while this POST was in flight may
          // already have added the server's copy; appending again showed it twice.
          setMessages(prev => prev.some(m => m.id === newMsg.id) ? prev : [...prev, newMsg]);
          const msgTime = new Date(newMsg.created_at).getTime();
          if (msgTime > lastTsRef.current) {
            lastTsRef.current = msgTime;
          }
        }

        if (!optimisticCleared) {
          if (quoted) setReplyTo(null);
          if (fromComposer) {
            setNewMessage('');
            setShowEmojiPicker(false);
            clearAttachment();
            if (textareaRef.current) textareaRef.current.style.height = 'auto';
          }
        }
        if (fromComposer) {
          userScrollingRef.current = false;
          scrollToBottom(true);
        }
      } else {
        toast.success(`Sent to ${contactName(targetContact)}`);
      }
      return true;

    } catch (err) {
      const status = err?.response?.status;
      if (status && status < 500 && !err.response?.headers?.['x-idempotent-pending']) {
        sendKeysRef.current.delete(targetThreadKey);
      }
      if (optimisticCleared && body && mountedRef.current) {
        if (isSameThread()) {
          setNewMessage(prev => prev || body);
          if (quoted) setReplyTo(prev => prev || quoted);
        } else {
          setDrafts(prev => (prev[targetThreadKey] ? prev : { ...prev, [targetThreadKey]: body }));
        }
      }
      const errMsg = status === 401
        ? 'Your session expired. Please log in again.'
        : formatApiError(err, 'Failed to send message.');
      if (isSameThread()) {
        setError(errMsg);
      } else {
        toast.error(`Failed to send to ${contactName(targetContact)}: ${errMsg}`);
      }
      return false;
    } finally {
      if (mountedRef.current) {
        setThreadSending(targetThreadKey, false);
        if (isSameThread()) {
          setIsUploading(false);
          if (!isMobile) setTimeout(() => textareaRef.current?.focus(), 10);
        }
      }
    }
  };

  const handleSendMessage = async (e) => {
    e?.preventDefault?.();
    const editing = editingDraft;
    if (await doSend() && editing) {
      setEditingDraft(null);
      commsDrafts.remove(editing.id);
    }
  };

  /* --- Drafts --- */
  const clearComposer = () => {
    setNewMessage('');
    setDrafts(prev => ({ ...prev, [threadKey]: '' }));
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  };

  // Composer -> drawer: a new draft, or the edited one updated in place.
  // The drawer stays as it was (writing several drafts in a row shouldn't
  // keep covering the chat): the text flies into the bar instead.
  const saveDraft = async () => {
    const body = newMessage.trim();
    if (!body || !draftTarget || savingDraftRef.current) return;
    savingDraftRef.current = true;
    const from = textareaRef.current?.getBoundingClientRect();
    try {
      if (editingDraft) {
        await commsDrafts.update(editingDraft.id, { body });
        setNewMessage(editingDraft.before);
        setEditingDraft(null);
      } else {
        await commsDrafts.save({ body });
        clearComposer();
      }
      flyDraft(from, body, 'chat');
      if (attachment) toast('Drafts keep text only: the attachment stays in the composer.');
      navigator.vibrate?.(10);
      setShowEmojiPicker(false);
    } catch (err) {
      toast.error(formatApiError(err, 'Could not save the draft.'));
    } finally {
      savingDraftRef.current = false;
    }
  };

  const sendDraft = async (draft) => {
    const targetThreadKey = threadKey;
    const ok = await doSend({ text: draft.body, withReply: false });
    if (ok && mountedRef.current && threadKeyRef.current === targetThreadKey) {
      userScrollingRef.current = false;
      scrollToBottom(true);
    }
    return ok;
  };

  const sentDraft = (draft) => {
    if (editingDraft?.id === draft.id) setEditingDraft(null);
    commsDrafts.remove(draft.id);
  };

  const deleteDraft = (draft) => {
    if (editingDraft?.id === draft.id) {
      setNewMessage(editingDraft.before);
      setEditingDraft(null);
    }
    commsDrafts.discard(draft);
  };

  const editDraft = (draft) => {
    setEditingDraft(prev => ({ id: draft.id, before: prev ? prev.before : newMessage, thread: threadKey }));
    setNewMessage(draft.body);
    setReplyTo(null);
    setDraftsOpen(false);
    setTimeout(() => {
      const ta = textareaRef.current;
      if (!ta) return;
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);
    }, 50);
  };

  const cancelEditDraft = () => {
    if (!editingDraft) return;
    setNewMessage(editingDraft.before);
    setEditingDraft(null);
  };

  // Leaving the conversation closes the drawer and drops an unfinished edit:
  // the draft is untouched on the server, and that chat's composer gets back
  // what it held before the edit (not the draft text).
  useEffect(() => { setDraftsOpen(false); }, [threadKey]);
  useEffect(() => {
    if (editingDraft && editingDraft.thread !== threadKey) {
      setDrafts(prev => ({ ...prev, [editingDraft.thread]: editingDraft.before }));
      setEditingDraft(null);
    }
  }, [threadKey, editingDraft]);

  // Hold the conversation emoji to inflate it: the longer the hold the bigger
  // it's sent (1-3); see EMOJI_GROW/WARN/POP_MS for the timeline.
  const [emojiHold, setEmojiHold] = useState('idle'); // 'idle' | 'growing' | 'warning' | 'popped'
  const holdStartRef = useRef(null);
  const holdTimersRef = useRef([]);
  const clearHoldTimers = () => {
    holdTimersRef.current.forEach(clearTimeout);
    holdTimersRef.current = [];
  };
  useEffect(() => () => clearHoldTimers(), []);
  const startEmojiHold = (e) => {
    if (e.button > 0) return;
    clearHoldTimers();
    holdStartRef.current = Date.now();
    setEmojiHold('growing');
    holdTimersRef.current = [
      setTimeout(() => navigator.vibrate?.(8), EMOJI_GROW_MS),
      setTimeout(() => setEmojiHold('warning'), EMOJI_WARN_MS),
      setTimeout(() => {
        holdStartRef.current = null;
        navigator.vibrate?.([20, 40, 20]);
        setEmojiHold('popped');
        holdTimersRef.current.push(setTimeout(() => setEmojiHold('idle'), 350));
      }, EMOJI_POP_MS),
    ];
  };
  const endEmojiHold = (send) => {
    const start = holdStartRef.current;
    if (start == null) return; // popped, or never started
    clearHoldTimers();
    holdStartRef.current = null;
    setEmojiHold('idle');
    if (!send) return;
    const held = Date.now() - start;
    doSend({ text: convEmoji, emojiSize: held < 300 ? 1 : held < EMOJI_GROW_MS * 0.75 ? 2 : 3, queue: showQueueOption });
  };

  // Offline admin send button: 'holding' until SEND_NOW_HOLD_MS, then 'armed'
  // (release sends now). The ref mirrors the phase for the pointer handlers.
  const [sendHold, setSendHold] = useState('idle'); // 'idle' | 'holding' | 'armed'
  const sendHoldRef = useRef('idle');
  const sendHoldTimerRef = useRef(null);
  const setSendHoldPhase = (phase) => {
    sendHoldRef.current = phase;
    setSendHold(phase);
  };
  useEffect(() => () => clearTimeout(sendHoldTimerRef.current), []);
  useEffect(() => {
    clearHoldTimers();
    holdStartRef.current = null;
    setEmojiHold('idle');
    clearTimeout(sendHoldTimerRef.current);
    setSendHoldPhase('idle');
  }, [threadKey]);
  const startSendHold = (e) => {
    if (e.button > 0) return;
    clearTimeout(sendHoldTimerRef.current);
    setSendHoldPhase('holding');
    sendHoldTimerRef.current = setTimeout(() => {
      navigator.vibrate?.(15);
      setSendHoldPhase('armed');
    }, SEND_NOW_HOLD_MS);
  };
  const endSendHold = (send) => {
    const phase = sendHoldRef.current;
    if (phase === 'idle') return;
    clearTimeout(sendHoldTimerRef.current);
    setSendHoldPhase('idle');
    if (send) doSend({ queue: phase !== 'armed' });
  };

  // Tells the other side I'm typing (back/realtime.js), at most every 2.5 s.
  const lastTypingRef = useRef(0);
  const emitTyping = (text) => {
    if (!selectedContact || !canSend || draftMode || !text.trim()) return;
    if (selectedContact.type === 'npc' && isAdmin && !selectedPlayerId) return;
    const now = Date.now();
    if (now - lastTypingRef.current < 2500) return;
    lastTypingRef.current = now;
    socket.emit('chat:typing', { kind: selectedContact.type, id: selectedContact.id, user_id: isAdmin ? selectedPlayerId : undefined });
  };

  // @mentions in groups: '@' offers the other members; picking one writes the
  // name the server matches (it pings them even through a mute).
  const mentionMembers = useMemo(() => (selectedContact?.type === 'group'
    ? headerGroupMembers
      .filter(m => Number(m.id) !== Number(currentUser?.id) && !m.is_archived)
      .map(m => ({ id: m.id, name: m.char_name || m.display_name, clan: m.clan }))
      .filter(m => m.name)
    : []), [selectedContact, headerGroupMembers, currentUser?.id]);
  const mentionMatches = mentionQuery === null ? [] : mentionMembers.filter(m => {
    const name = m.name.toLowerCase();
    const q = mentionQuery.toLowerCase();
    return name.startsWith(q) || name.includes(` ${q}`);
  }).slice(0, 6);
  const trackMention = (text, caret) => {
    const m = mentionMembers.length ? /(?:^|\s)@([^@\n]{0,40})$/.exec(text.slice(0, caret)) : null;
    setMentionQuery(m ? m[1] : null);
  };
  const pickMention = (member) => {
    const ta = textareaRef.current;
    const caret = ta ? ta.selectionStart : newMessage.length;
    const before = newMessage.slice(0, caret).replace(/@([^@\n]{0,40})$/, `@${member.name} `);
    setNewMessage(before + newMessage.slice(caret));
    setMentionQuery(null);
    requestAnimationFrame(() => {
      if (!ta) return;
      ta.focus();
      ta.setSelectionRange(before.length, before.length);
    });
  };
  const groupMention = useMemo(() => (selectedContact?.type === 'group'
    ? mentionPattern(headerGroupMembers.map(m => m.char_name || m.display_name), myName)
    : null), [selectedContact, headerGroupMembers, myName]);

  // Unread messages that @mention me, oldest first: the catch-up banner jumps through them.
  const unreadMentions = useMemo(() => {
    if (!catchUp || catchUp.key !== threadKey || !groupMention?.me) return [];
    const since = new Date(catchUp.since).getTime();
    return messages.filter(m => m.type !== 'system' && m.sender_id !== currentUser?.id
      && new Date(m.created_at).getTime() > since
      && [...String(m.body || '').matchAll(groupMention.re)].some(x => x[1].toLowerCase() === groupMention.me));
  }, [catchUp, threadKey, groupMention, messages, currentUser?.id]);

  const jumpToMention = () => {
    const target = unreadMentions[catchUp.mentionIdx % unreadMentions.length];
    setCatchUp(p => ({ ...p, mentionIdx: p.mentionIdx + 1 }));
    scrollToMessage(target.id);
    setFlashMsgId(target.id);
    setTimeout(() => setFlashMsgId(null), 2000);
  };

  const summarizeUnread = async () => {
    const { key, since } = catchUp;
    setCatchUp(p => ({ ...p, loading: true }));
    try {
      const { data } = await api.post(`/chat/groups/${selectedContact.id}/summarize`, { since });
      setCatchUp(p => (p?.key === key ? { ...p, loading: false, summary: data.summary } : p));
    } catch (e) {
      toast.error(formatApiError(e, 'Could not summarize the unread messages.'));
      setCatchUp(p => (p?.key === key ? { ...p, loading: false } : p));
    }
  };

  const handleKeyDown = (e) => {
    if (mentionMatches.length) {
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        pickMention(mentionMatches[0]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMentionQuery(null);
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey && !IS_TOUCH) {
      e.preventDefault();
      if (draftMode) saveDraft();
      else if (editingDraft) handleSendMessage();
      else doSend({ queue: showQueueOption });
    } else if (e.key === 'Escape' && replyTo) {
      setReplyTo(null);
    } else if (e.key === 'Escape' && editingDraft) {
      cancelEditDraft();
    }
  };

  const startReply = (item) => {
    setReplyTo({
      id: item.id,
      body: item.body,
      attachment_id: item.attachment_id,
      sender_id: item.sender_id,
      sender_name: item.sender_name,
      from_side: item._from,
    });
    setEditingMsgId(null);
    setReactionPickerFor(null);
    setFullReactionPickerFor(null);
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  // Who wrote the quoted message, from the viewer's point of view.
  const replyAuthor = (r) => {
    if (!r || !selectedContact) return '';
    if (selectedContact.type === 'npc') {
      if (r.from_side === 'npc') return selectedContact.name;
      if (!isAdmin) return 'You';
      const p = users.find(u => u.id === selectedPlayerId);
      return p?.char_name || p?.display_name || 'Kindred';
    }
    if (r.sender_id === currentUser?.id) return 'You';
    if (selectedContact.type === 'user') return selectedContact.char_name || selectedContact.display_name;
    return r.sender_name || 'Someone';
  };

  const revealMessage = (id) => {
    const el = document.getElementById(`chat-msg-${id}`);
    if (!el) return false;
    userScrollingRef.current = true; // keep the auto scroll-to-bottom from undoing the jump
    jumpUntilRef.current = Date.now() + 1500;
    // Smooth only for a short hop: a long smooth scroll on a busy page starts
    // late and gets cut short, leaving the target off screen. Far = instant.
    const list = messagesListRef.current;
    const far = !list || Math.abs(el.getBoundingClientRect().top - list.getBoundingClientRect().top) > list.clientHeight;
    el.scrollIntoView({ behavior: far ? 'auto' : 'smooth', block: 'center' });
    // Once the scroll has settled, read where it really ended up.
    setTimeout(() => {
      const list = messagesListRef.current;
      if (!list || Date.now() < jumpUntilRef.current) return;
      userScrollingRef.current = !isNearBottom(list);
      setShowScrollBtn(!isNearBottom(list, 300));
    }, 1550);
    setFlashMsgId(id);
    setTimeout(() => setFlashMsgId(f => (f === id ? null : f)), 1600);
    return true;
  };

  // Scrolls to a message; when it's further back than what's loaded, first
  // loads everything between it and the oldest loaded page.
  const scrollToMessage = async (id) => {
    if (revealMessage(id)) return;
    const oldest = messages.find(m => !String(m.id).startsWith('temp_'));
    if (!oldest || !selectedContact) return;
    const seq = loadSeqRef.current;
    try {
      const page = await fetchHistory(`from=${id}&before=${oldest.id}`);
      if (loadSeqRef.current !== seq) return;
      if (!page.msgs.some(m => m.id === id)) {
        toast.error('Could not find that message.');
        return;
      }
      pendingJumpRef.current = id;
      prependMessages(page.msgs);
    } catch (e) {
      toast.error('Could not load that message.');
    }
  };

  const replySnippet = (r) => {
    if (r.missing) return <span className="italic opacity-70">Original message was deleted</span>;
    if (r.body) return renderMessageBody(r.body);
    if (r.attachment_id) {
      return (
        <span className="inline-flex items-center gap-1 italic opacity-80">
          <span className="material-symbols-outlined text-[14px]">image</span> Attachment
        </span>
      );
    }
    return null;
  };

  const handleCreateGroup = async () => {
    if (!newGroupName.trim() || !newGroupMembers.length) return;
    try {
      await api.post('/chat/groups', { name: newGroupName, members: newGroupMembers, icon: newGroupIcon });
      setCreatingGroup(false);
      setNewGroupName('');
      setNewGroupMembers([]);
      setNewGroupIcon(null);
      fetchContacts();
    } catch (e) { toast.error('Failed to create group'); }
  };

  /* --- Render & Filters --- */
  const formatTime = (ts) => formatAthensDateTime(ts);
  const formatDay = (ts) => {
    const d = new Date(ts);
    return d.toLocaleDateString('en-GB', {
      timeZone: 'Europe/Athens',
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  };

  const grouped = useMemo(() => {
    const g = [];
    let lastDay = '';
    for (const m of messages) {
      const day = formatDay(m.created_at);
      if (day !== lastDay) {
        g.push({ type: 'day', id: `day-${day}-${g.length}`, day });
        lastDay = day;
      }
      // m.type ('text'/'system') comes from the backend and would otherwise
      // collide with this array's own 'day'/'msg' discriminant key.
      g.push({ ...m, type: m.type === 'system' ? 'system' : 'msg' });
    }
    return g;
  }, [messages]);

  const filteredUsers = useMemo(() => {
    const q = filter.trim();
    const list = users || [];
    if (!q) return list;
    const ms = new MiniSearch({ fields: ['display_name', 'char_name'], searchOptions: { fuzzy: 0.2, prefix: true, combineWith: 'AND' } });
    ms.addAll(list);
    const results = ms.search(q);
    const idSet = new Set(results.map(r => r.id));
    return list.filter(u => idSet.has(u.id));
  }, [users, filter]);

  const isTilemachosUser = (u) => {
    const uid = Number(u.id);
    const cid = Number(u.char_id);
    const cn = String(u.char_name || '').toLowerCase();
    const dn = String(u.display_name || '').toLowerCase();
    return uid === 2 || cid === 34 || cn.includes('tilemachos') || cn.includes('τηλέμαχος') || dn.includes('tilemachos');
  };

  const isAdminContact = (u) => Boolean(u?.role === 'admin' || u?.is_admin || u?.permission_level === 'admin');
  const isAdminOrTilemachos = (u) => isTilemachosUser(u) || isAdminContact(u);

  const isUserActiveContact = (u) => {
    if (!u.char_id || Number(u.char_id) === 1) return false;
    if (isAdminOrTilemachos(u)) return false;
    if (u.is_active === false) return false;
    if (u.is_deceased || u.is_left || u.is_missing) return false;
    if (typeof u.is_active === 'boolean') return u.is_active;
    return true;
  };

  const isPastContact = (u) => {
    if (isAdminOrTilemachos(u)) return false;
    if (isUserActiveContact(u)) return false;
    return Boolean(u.is_archived || u.is_deceased || u.is_left || u.is_missing || u.last_message_at);
  };

  const usersWithChar = useMemo(() => filteredUsers.filter(u => isUserActiveContact(u)), [filteredUsers]);
  const usersAdminAndTilemachos = useMemo(() => filteredUsers.filter(u => isAdminOrTilemachos(u)), [filteredUsers]);
  // Retired or past characters you talked with: their old threads, read-only.
  const usersPast = useMemo(() => filteredUsers.filter(isPastContact), [filteredUsers]);
  // Chats a message can be forwarded to (ForwardPicker): players still in play,
  // groups, and a player's NPC threads (a Storyteller speaks in those per
  // player, so they aren't offered to one). Never the chat it's in.
  const forwardTargets = useMemo(() => [
    ...users.filter((u) => isUserActiveContact(u)).map((u) => ({ key: `user-${u.id}`, type: 'user', id: u.id, label: u.char_name || u.display_name })),
    ...groups.map((g) => ({ key: `group-${g.id}`, type: 'group', id: g.id, label: g.name })),
    ...(isAdmin ? [] : npcs.map((n) => ({ key: `npc-${n.id}`, type: 'npc', id: n.id, label: n.name }))),
  ].filter((t) => !(t.type === selectedContact?.type && t.id === selectedContact?.id)), [users, groups, npcs, isAdmin, selectedContact]);
  const [pastOpen, setPastOpen] = useState(false);

  const filteredNpcs = useMemo(() => {
    const q = filter.trim();
    const list = npcs || [];
    if (!q) return list;
    const ms = new MiniSearch({ fields: ['name'], searchOptions: { fuzzy: 0.2, prefix: true, combineWith: 'AND' } });
    ms.addAll(list);
    const results = ms.search(q);
    const idSet = new Set(results.map(r => r.id));
    return list.filter(n => idSet.has(n.id));
  }, [npcs, filter]);

  const filteredGroups = useMemo(() => {
    const q = filter.trim();
    const list = groups || [];
    if (!q) return list;
    const ms = new MiniSearch({ fields: ['name'], searchOptions: { fuzzy: 0.2, prefix: true, combineWith: 'AND' } });
    ms.addAll(list);
    const results = ms.search(q);
    const idSet = new Set(results.map(r => r.id));
    return list.filter(g => idSet.has(g.id));
  }, [groups, filter]);

  const adminAllPlayersFiltered = useMemo(() => {
    const q = adminPlayerFilter.trim();
    const list = (users || []).filter(u => u.is_active !== false && (!u.char_id || u.is_char_active !== 0));
    if (!q) return list;
    const ms = new MiniSearch({ fields: ['display_name', 'char_name'], searchOptions: { fuzzy: 0.2, prefix: true, combineWith: 'AND' } });
    ms.addAll(list);
    const results = ms.search(q);
    const idSet = new Set(results.map(r => r.id));
    return list.filter(u => idSet.has(u.id));
  }, [users, adminPlayerFilter]);

  const adminRecentPlayers = useMemo(() => {
    const byId = new Map((users || []).map(u => [u.id, u]));
    return (npcConvos || [])
      .filter(r => {
        const u = byId.get(r.user_id);
        return u && u.is_active !== false && (!u.char_id || u.is_char_active !== 0);
      })
      .map(r => {
        const u = byId.get(r.user_id);
        return { ...u, last_message_at: r.last_message_at, unread_count: r.unread_count };
      });
  }, [npcConvos, users]);

  const headerLabel = (() => {
    if (!selectedContact) return null;
    if (selectedContact.type === 'user') return <>{selectedContact.char_name || selectedContact.display_name}</>;
    if (selectedContact.type === 'group') return <>{selectedContact.name}</>;
    if (isAdmin && selectedContact.type === 'npc') {
      const selUser = users.find(u => u.id === selectedPlayerId);
      return selUser
        ? <>{selectedContact.name} <NPCTag /> <span className="material-symbols-outlined text-[16px] align-middle">arrow_forward</span> {selUser.char_name || selUser.display_name}</>
        : <>{selectedContact.name} <NPCTag /></>;
    }
    if (selectedContact.type === 'npc') return <>{selectedContact.name} <NPCTag /></>;
    return <>{selectedContact.name}</>;
  })();

  // The open chat lives in the URL (?c=u-12 / g-3 / n-5) so the phone's back
  // button closes it instead of leaving SchreckNet. Clicks only change the
  // URL; the effect below does the actual selection.
  const contactKey = (c) => (c ? `${c.type[0]}-${c.id}` : null);
  const openChat = (contact) => {
    const key = contactKey(contact);
    if (key === chatParam) return;
    // Switching straight from one chat to another (desktop) replaces, so
    // back doesn't walk through every chat that was ever opened.
    setSearchParams({ c: key }, { replace: !!chatParam, state: { chat: true } });
  };
  const closeChat = () => {
    // Pop the chat entry, plus the details panel entry when it's open on top.
    if (location.state?.chat) navigate(location.state?.panel ? -2 : -1);
    else setSearchParams({}, { replace: true });
  };

  // The details panel is ?p=info on top of the chat, so back closes it first.
  const detailsOpen = searchParams.get('p') === 'info';
  const openDetails = () => setSearchParams({ c: chatParam, p: 'info' }, { state: { chat: !!location.state?.chat, panel: true } });
  const closeDetails = () => {
    if (location.state?.panel) navigate(-1);
    else setSearchParams({ c: chatParam }, { replace: true, state: { chat: !!location.state?.chat } });
  };

  // Header dot/status per chat kind: the person for DMs, a Storyteller for a
  // player's NPC chat, the selected player for an admin's NPC chat, and a
  // member count for groups.
  const headerOnline = !selectedContact ? false
    : selectedContact.type === 'user' ? isUserOnline(selectedContact.id)
      : selectedContact.type === 'npc' ? (isAdmin ? !!selectedPlayerId && isUserOnline(selectedPlayerId) : storytellerOnline)
        : false;
  const headerStatus = (() => {
    if (!selectedContact) return null;
    if (selectedContact.type === 'group') {
      const on = headerGroupMembers.filter(m => isUserOnline(m.id)).length;
      return headerGroupMembers.length ? `${headerGroupMembers.length} members, ${on} online` : '';
    }
    if (selectedContact.type === 'npc' && isAdmin) {
      if (!selectedPlayerId) return 'Select a Kindred';
      return headerOnline ? 'Kindred online' : 'Kindred offline';
    }
    return headerOnline ? 'Online' : 'Offline';
  })();

  // Who is typing in the open chat, if anyone (hints expire after 4 s).
  const typingNow = typing[threadKey]?.until > Date.now() ? typing[threadKey] : null;
  const typingName = !typingNow || !selectedContact ? null
    : selectedContact.type === 'group'
      ? (() => { const m = headerGroupMembers.find(x => Number(x.id) === Number(typingNow.userId)); return m?.char_name || m?.display_name || 'Someone'; })()
      : selectedContact.type === 'user' ? contactName(selectedContact)
        : isAdmin ? (users.find(u => Number(u.id) === Number(typingNow.userId))?.char_name || 'The Kindred')
          : selectedContact.name;

  const headerStanding = (selectedContact?.type === 'user' || selectedContact?.type === 'npc')
    ? { titles: selectedContact.titles || [], court_status: selectedContact.court_status ?? null }
    : { titles: [], court_status: null };
  // Which button the composer's single slot shows. A button that is still
  // animating out keeps its old props (e.g. the text just sent), so taps on it
  // are dropped: its slot no longer matches the current one.
  const composerSlot = (newMessage.trim() || attachment) ? (draftMode ? 'draft' : showQueueOption ? 'queue' : 'send') : 'emoji';
  const composerSlotRef = useRef(composerSlot);
  composerSlotRef.current = composerSlot;
  const dropIfStale = (slot) => (e) => {
    if (slot !== composerSlotRef.current) {
      e.stopPropagation();
      e.preventDefault();
    }
  };
  const activeTheme = themeFor(convSettings.theme);
  const accent = activeTheme?.color || null;
  const bubbleTheme = accent ? { backgroundColor: accent, borderColor: accent, color: textOn(accent) } : null;

  // Identifies the open conversation to the settings / search / media endpoints.
  const convParams = !selectedContact ? null
    : selectedContact.type === 'npc' && isAdmin
      ? (selectedPlayerId ? { kind: 'npc', id: selectedContact.id, user_id: selectedPlayerId } : null)
      : { kind: selectedContact.type, id: selectedContact.id };
  const convParamsKey = convParams ? JSON.stringify(convParams) : '';
  const convParamsKeyRef = useRef(convParamsKey);
  convParamsKeyRef.current = convParamsKey;

  const saveConvSettings = async (patch) => {
    if (!convParams) return;
    const askedKey = convParamsKey;
    const prev = convSettings;
    setConvSettings(cur => ({ ...cur, ...patch }));
    setPanelPicker(null);
    try {
      await api.put('/chat/settings', { ...convParams, ...patch });
      setSocketRefreshTick(t => t + 1);
    } catch (e) {
      setConvSettings(prev);
      if (convParamsKeyRef.current === askedKey) setConvSettings(prev);
      toast.error(formatApiError(e, 'Could not save the change.'));
    }
  };

  const loadMedia = async (more = false) => {
    if (!convParams) return;
    const askedKey = convParamsKey;
    const before = more ? mediaList.items[mediaList.items.length - 1]?.id : undefined;
    try {
      const { data } = await api.get('/chat/media-list', { params: { ...convParams, before } });
      if (convParamsKeyRef.current !== askedKey) return;
      setMediaList(cur => ({ items: more ? [...cur.items, ...data.media] : data.media, hasMore: data.has_more, loaded: true }));
    } catch (e) {
      setMediaList(cur => ({ ...cur, loaded: true }));
      if (convParamsKeyRef.current === askedKey) setMediaList(cur => ({ ...cur, loaded: true }));
    }
  };

  const loadPinnedMessages = useCallback(async () => {
    if (!convParams) return;
    const askedKey = convParamsKey;
    setPinnedList(cur => ({ ...cur, loading: true }));
    try {
      const { data } = await api.get('/chat/pinned', { params: convParams });
      if (convParamsKeyRef.current !== askedKey) return;
      setPinnedList({ items: data.messages || [], loaded: true, loading: false });
    } catch (e) {
      setPinnedList(cur => ({ ...cur, loaded: true, loading: false }));
      if (convParamsKeyRef.current === askedKey) setPinnedList(cur => ({ ...cur, loaded: true, loading: false }));
    }
  }, [convParamsKey]);

  const togglePinMessage = async (item) => {
    const targetThreadKey = threadKey;
    const targetTable = reactionTable;
    if (!targetTable || String(item.id).startsWith('temp_')) return;
    const nextPinned = !item.is_pinned;
    setMessages(prev => prev.map(m => m.id === item.id ? { ...m, is_pinned: nextPinned } : m));
    setPinnedList(cur => {
      if (nextPinned) {
        if (cur.items.some(p => p.id === item.id)) return cur;
        const pinnedItem = {
          ...item,
          is_pinned: 1,
          pinned_at: new Date().toISOString(),
          pinned_by: currentUser?.id,
        };
        return { ...cur, items: [pinnedItem, ...cur.items] };
      } else {
        return { ...cur, items: cur.items.filter(p => p.id !== item.id) };
      }
    });

    try {
      await api.post(`/chat/messages/${item.id}/pin`, { table: targetTable, is_pinned: nextPinned });
      toast.success(nextPinned ? 'Message pinned' : 'Message unpinned');
    } catch (err) {
      if (threadKeyRef.current === targetThreadKey) {
        setMessages(prev => prev.map(m => m.id === item.id ? { ...m, is_pinned: !nextPinned } : m));
        loadPinnedMessages();
      }
      toast.error(formatApiError(err, 'Failed to update pin'));
    }
  };

  // Saved messages are my own bookmarks (pins are shared with the whole chat).
  const isSavedMsg = (item) => savedIds.has(`${reactionTable}:${item.id}`);
  const toggleSaved = async (item, table = reactionTable) => {
    if (!table || String(item.id).startsWith('temp_')) return;
    const saved = !savedIds.has(`${table}:${item.id}`);
    try {
      await api.post(`/chat/messages/${item.id}/save`, { table, saved });
      toast.success(saved ? 'Saved' : 'Removed from saved');
      loadSaved();
    } catch (err) {
      toast.error(formatApiError(err, 'Could not save that message.'));
    }
  };

  // Opening a saved message: open its chat (and, for a Storyteller, the
  // player's thread with that NPC), then jump once its history has loaded.
  const savedJumpRef = useRef(null);
  const openSavedMessage = (s) => {
    const list = s.kind === 'user' ? users : s.kind === 'group' ? groups : npcs;
    const contact = list.find(c => Number(c.id) === Number(s.chat_id));
    if (!contact) {
      toast.error('That chat is no longer in your list.');
      return;
    }
    const playerId = isAdmin && s.kind === 'npc' ? Number(s.player_id) : null;
    setSavedOpen(false);
    const key = buildThreadKey(contact, playerId);
    if (key === threadKey) {
      // Already open: no reload is coming, so jump now.
      setTimeout(() => {
        scrollToMessage(s.id);
        setFlashMsgId(s.id);
        setTimeout(() => setFlashMsgId(null), 2000);
      }, 80);
      return;
    }
    savedJumpRef.current = { key, id: s.id, npcId: s.kind === 'npc' ? contact.id : null, playerId, armedFor: null };
    if (contactKey(contact) !== chatParam) openChat(contact);
    else if (playerId) selectAdminTarget(playerId);
  };
  useEffect(() => {
    const jump = savedJumpRef.current;
    if (!jump) return;
    if (jump.playerId && selectedContact?.type === 'npc' && selectedContact.id === jump.npcId && selectedPlayerId !== jump.playerId) {
      selectAdminTarget(jump.playerId);
      return;
    }
    if (threadKey !== jump.key) return;
    // The first pass after a switch still sees the old chat's messages: skip it.
    if (jump.armedFor !== threadKey) { jump.armedFor = threadKey; return; }
    if (!messages.some(m => !String(m.id).startsWith('temp_'))) return;
    savedJumpRef.current = null;
    setTimeout(() => {
      scrollToMessage(jump.id);
      setFlashMsgId(jump.id);
      setTimeout(() => setFlashMsgId(null), 2000);
    }, 80);
  }, [messages, threadKey, selectedContact, selectedPlayerId]);

  const buildThreadKey = (contact, selPlayerId) => {
    if (!contact) return 'none';
    if (contact.type === 'user') return `u-${contact.id}`;
    if (contact.type === 'group') return `g-${contact.id}`;
    return isAdmin ? `n-${contact.id}-p-${selPlayerId || 'none'}` : `n-${contact.id}`;
  };

  // Marks a conversation read on the server and zeroes its local badge. Used
  // when a chat is opened and again whenever a message arrives while it's on
  // screen: it used to run only on open, so a message read live stayed unread.
  const markThreadRead = (contact, playerId) => {
    if (!contact) return;
    if (contact.type === 'user') {
      setUsers(prev => prev.map(u => u.id === contact.id ? { ...u, unread_count: 0 } : u));
      api.post('/chat/read', { sender_id: contact.id }).catch(() => { });
    } else if (contact.type === 'group') {
      setGroups(prev => prev.map(g => g.id === contact.id ? { ...g, unread_count: 0, last_read_at: new Date().toISOString() } : g));
      api.post(`/chat/groups/${contact.id}/read`).catch(() => { });
    } else if (contact.type === 'npc' && !isAdmin) {
      setNpcs(prev => prev.map(n => n.id === contact.id ? { ...n, unread_count: 0 } : n));
      api.post('/chat/read', { npc_id: contact.id }).catch(() => { });
    } else if (contact.type === 'npc' && playerId) {
      setNpcConvos(prev => prev.map(c => c.user_id === playerId ? { ...c, unread_count: 0 } : c));
      api.post('/chat/read', { npc_id: contact.id, sender_id: playerId, is_admin_reading_npc: true }).catch(() => { });
    }
  };
  const markThreadReadRef = useRef(markThreadRead);
  markThreadReadRef.current = markThreadRead;

  const selectContact = (contact) => {
    if (selectedContact?.type === contact.type && selectedContact?.id === contact.id) {
      userScrollingRef.current = false;
      scrollToBottom(true);
      return;
    }

    setDrafts(prev => ({ ...prev, [threadKey]: newMessage }));
    setSelectedContact(contact);
    setReactionPickerFor(null);
    setFullReactionPickerFor(null);

    // A player picked under one NPC means nothing under another NPC; start
    // clean so the auto-open below picks this NPC's own latest conversation.
    if (isAdmin) setSelectedPlayerId(null);

    const nextKey = buildThreadKey(contact, null);
    setNewMessage(drafts[nextKey] || '');
    setError('');
    setCatchUp(contact.type === 'group' && contact.unread_count > 0 && contact.last_read_at
      ? { key: nextKey, since: contact.last_read_at, count: contact.unread_count, mentionIdx: 0 }
      : null);
    markThreadRead(contact, null);

    if (!isMobile) window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const selectAdminTarget = (userId) => {
    if (selectedPlayerId === userId) {
      userScrollingRef.current = false;
      scrollToBottom(true);
      return;
    }

    setDrafts(prev => ({ ...prev, [threadKey]: newMessage }));
    setSelectedPlayerId(userId);
    setReactionPickerFor(null);
    setFullReactionPickerFor(null);
    const nextKey = buildThreadKey(selectedContact, userId);
    setNewMessage(drafts[nextKey] || '');
    markThreadRead(selectedContact, userId);
  };

  const handleMarkNpcUnread = async (fromMessageId = null) => {
    if (!isAdmin || selectedContact?.type !== 'npc' || !selectedPlayerId) return;
    const targetPlayerId = selectedPlayerId;
    const targetNpcId = selectedContact.id;

    // Optimistically update counts and deselect so thread is not immediately re-read
    setNpcConvos(prev => prev.map(c => c.user_id === targetPlayerId ? { ...c, unread_count: (c.unread_count > 0 ? c.unread_count : 1) } : c));
    setNpcs(prev => prev.map(n => n.id === targetNpcId ? { ...n, unread_count: (n.unread_count > 0 ? n.unread_count : 1) } : n));
    setSelectedPlayerId(null);
    setMessages([]);

    try {
      const { data } = await api.post(`/admin/chat/npc-unread/${targetNpcId}/${targetPlayerId}`, fromMessageId ? { fromMessageId } : {});
      if (data?.unread_count) {
        setNpcConvos(prev => prev.map(c => c.user_id === targetPlayerId ? { ...c, unread_count: data.unread_count } : c));
      }
      toast.success('Conversation marked unread for Storytellers');
    } catch (e) {
      toast.error('Failed to mark conversation unread');
    }
  };

  useEffect(() => {
    if (!chatParam) {
      if (selectedContact) {
        setDrafts(prev => ({ ...prev, [threadKey]: newMessage }));
        setSelectedContact(null);
        setNewMessage('');
      }
      return;
    }
    if (contactKey(selectedContact) === chatParam) return;
    const [t, id] = chatParam.split('-');
    const list = t === 'u' ? users : t === 'g' ? groups : t === 'n' ? npcs : [];
    const contact = list.find(c => String(c.id) === id);
    const jumpId = Number(searchParams.get('m'));
    if (contact && jumpId) savedJumpRef.current = { key: buildThreadKey(contact, null), id: jumpId, npcId: null, playerId: null, armedFor: null };
    if (contact) selectContact(contact);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatParam, users, groups, npcs]);

  // Details panel: first media page on open, debounced search while typing.
  useEffect(() => {
    if (detailsOpen && convParamsKey && !mediaList.loaded) loadMedia();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailsOpen, convParamsKey, mediaList.loaded]);
  useEffect(() => {
    if (convParamsKey) {
      loadPinnedMessages();
    } else {
      setPinnedList({ items: [], loaded: false, loading: false });
    }
  }, [convParamsKey, socketRefreshTick, loadPinnedMessages]);
  useEffect(() => {
    const q = searchQ.trim();
    if (!detailsOpen || !convParamsKey || q.length < 2) { setSearchResults(null); return; }
    let live = true;
    setSearching(true);
    const t = setTimeout(() => {
      api.get('/chat/search', { params: { ...JSON.parse(convParamsKey), q } })
        .then(({ data }) => { if (live) setSearchResults(data.results || []); })
        .catch(() => { if (live) setSearchResults([]); })
        .finally(() => { if (live) setSearching(false); });
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [searchQ, detailsOpen, convParamsKey]);

  // Enter (a phone's Search key) searches at once, drops the keyboard, and
  // brings the results into view: on a phone they sat hidden under the keyboard.
  const searchResultsRef = useRef(null);
  const submitSearch = async (e) => {
    e.preventDefault();
    e.currentTarget.querySelector('input')?.blur();
    const q = searchQ.trim();
    if (q.length < 2 || !convParams) return;
    const askedKey = convParamsKey;
    setSearching(true);
    try {
      const { data } = await api.get('/chat/search', { params: { ...convParams, q } });
      if (convParamsKeyRef.current !== askedKey) return;
      setSearchResults(data.results || []);
    } catch {
      if (convParamsKeyRef.current !== askedKey) return;
      setSearchResults([]);
    } finally {
      setSearching(false);
      if (convParamsKeyRef.current === askedKey) setSearching(false);
    }
    setTimeout(() => searchResultsRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 250);
    setTimeout(() => {
      if (convParamsKeyRef.current === askedKey) searchResultsRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, 250);
  };

  // Opening an NPC as admin jumps straight into its most recently active
  // conversation. Only once per NPC visit, so "Clear" doesn't immediately
  // re-select it.
  const autoPickedNpcRef = useRef(null);
  useEffect(() => {
    if (!isAdmin || selectedContact?.type !== 'npc' || selectedPlayerId || !npcConvos.length) return;
    if (autoPickedNpcRef.current === selectedContact.id) return;
    autoPickedNpcRef.current = selectedContact.id;
    const activity = (r) => Math.max(new Date(r.last_message_at || 0).getTime(), new Date(r.last_incoming_at || 0).getTime());
    const latest = npcConvos.reduce((best, r) => (activity(r) > activity(best) ? r : best), npcConvos[0]);
    selectAdminTarget(latest.user_id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [npcConvos]);
  useEffect(() => {
    if (selectedContact?.type !== 'npc') autoPickedNpcRef.current = null;
  }, [selectedContact]);

  const renderManageGroupModalTailwind = () => {
    const memberIds = currentGroupMembers.map(m => m.id);
    const nonMembers = usersWithChar.filter(u => !memberIds.includes(u.id));
    // Any member can rename, re-icon, add, or kick — only the group's
    // creator (or a global admin) can delete it outright, mirrored from the
    // backend's own guard on DELETE /api/chat/groups/:id.
    const canDelete = selectedContact?.created_by === currentUser?.id || isAdmin;

    const sectionLabel = "text-[10px] text-on-surface-variant/50 font-bold tracking-widest uppercase";

    // Portaled to <body> at z-[1100] so it sits above the sticky site nav
    // (z-[1000]) instead of sliding underneath it. Header and footer are
    // fixed; only the middle scrolls. That body is plain block layout on
    // purpose: in a height-capped flex column the emoji picker's
    // overflow-hidden wrapper gets shrunk to 0px as soon as the member list
    // overflows, so the picker "opens" invisibly.
    return createPortal(
      <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4" onClick={() => setManagingGroup(false)}>
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="manage-group-title"
          onClick={e => e.stopPropagation()}
          className="chat-overlay-surface border border-outline-variant rounded-lg w-full max-w-md max-h-[calc(100dvh-1.5rem)] sm:max-h-[90vh] flex flex-col overflow-hidden shadow-[0_0_20px_rgba(27,76,140,0.3)]"
        >
          <div className="flex items-center justify-between gap-3 pl-4 sm:pl-6 pr-2 sm:pr-3 py-2 border-b border-outline-variant/50 shrink-0">
            <h3 id="manage-group-title" className="text-xl font-headline-md text-primary tracking-tight m-0 truncate">Manage Group</h3>
            <button
              type="button"
              onClick={() => setManagingGroup(false)}
              aria-label="Close"
              className="w-11 h-11 flex items-center justify-center rounded text-on-surface-variant hover:text-primary hover:bg-surface-variant/50 transition-colors shrink-0"
            >
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 space-y-5" style={{ scrollbarWidth: 'thin' }}>
            <div>
              <label htmlFor="manage-group-name" className={`${sectionLabel} block mb-1`}>Group Name</label>
              <div className="flex items-center gap-2">
                <input
                  id="manage-group-name"
                  type="text"
                  value={renameValue}
                  onChange={e => setRenameValue(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleRenameGroup(); }}
                  maxLength={100}
                  disabled={savingGroupName}
                  className="flex-1 min-w-0 bg-surface-container-high border border-outline-variant/50 rounded px-3 py-2 text-base sm:text-sm text-on-surface focus:border-primary focus:ring-0 disabled:opacity-50"
                />
                <button
                  type="button"
                  onClick={handleRenameGroup}
                  disabled={savingGroupName || !renameValue.trim() || renameValue.trim() === selectedContact?.name}
                  className="text-xs bg-primary text-on-primary px-4 py-2.5 rounded hover:bg-primary-container transition-colors font-bold disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                >
                  {savingGroupName ? 'Saving…' : 'Save'}
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setGroupIconPickerOpen(v => !v)}
                  disabled={savingGroupIcon}
                  aria-label="Change group picture"
                  className="w-12 h-12 rounded-full bg-surface-container-high border border-outline-variant/50 flex items-center justify-center shrink-0 overflow-hidden relative hover:border-primary transition-colors disabled:opacity-50"
                >
                  <GroupIconGlyph icon={selectedContact?.icon} size={40} />
                </button>
                <div className="flex flex-col gap-1 min-w-0">
                  <span className={sectionLabel}>Group Picture</span>
                  <button
                    type="button"
                    onClick={() => setGroupIconPickerOpen(v => !v)}
                    disabled={savingGroupIcon}
                    aria-expanded={groupIconPickerOpen}
                    className="text-xs text-primary hover:text-primary-container transition-colors font-bold self-start py-1 disabled:opacity-50"
                  >
                    {savingGroupIcon ? 'Saving…' : groupIconPickerOpen ? 'Close Picker' : 'Change Picture'}
                  </button>
                </div>
              </div>
              {groupIconPickerOpen && (
                <div className="mt-3 rounded-lg overflow-hidden border border-outline-variant">
                  <React.Suspense fallback={<div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary, #888)', background: '#111', fontSize: '13px' }}>Loading emojis...</div>}>
                    <EmojiPicker
                      onEmojiClick={onGroupIconEmojiClick}
                      theme="dark"
                      width="100%"
                      height={340}
                      customEmojis={customClanEmojis}
                      categories={EMOJI_PICKER_CATEGORIES}
                    />
                  </React.Suspense>
                </div>
              )}
            </div>

            <div>
              <div className={`${sectionLabel} mb-2`}>Current Members{currentGroupMembers.length > 0 && ` (${currentGroupMembers.length})`}</div>
              {groupMembersLoading && !currentGroupMembers.length ? (
                <div className="text-sm text-on-surface-variant py-2">Loading...</div>
              ) : (
                <div className="flex flex-col gap-2">
                  {currentGroupMembers.map(m => {
                    const label = m.char_name || m.display_name || 'this member';
                    return (
                      <div key={m.id} className="flex items-center justify-between gap-2 bg-surface-container-highest pl-3 pr-2 py-2 rounded border border-outline-variant/30">
                        <span className="text-sm min-w-0 truncate">
                          {m.char_name || m.display_name}
                          {(m.is_archived || m.is_deceased) && <span className="text-on-surface-variant/60"> · {m.is_deceased ? 'Final Death' : 'gone dark'}</span>}
                        </span>
                        {m.id !== selectedContact.created_by ? (
                          <button className="text-[11px] bg-error-container/20 text-error border border-error/30 px-3 py-1.5 rounded hover:bg-error/20 transition-colors shrink-0" onClick={() => handleRemoveMemberFromGroup(m.id, label)}>Remove</button>
                        ) : (
                          <small className="text-on-surface-variant/50 shrink-0 px-1">Creator</small>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <button
                type="button"
                onClick={() => setAddMembersOpen(v => !v)}
                aria-expanded={addMembersOpen}
                className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded border border-primary/30 bg-primary/10 text-primary hover:bg-primary/20 transition-colors text-sm font-bold"
              >
                <span className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]">person_add</span>
                  Add Members
                </span>
                <span className={`material-symbols-outlined text-[20px] transition-transform ${addMembersOpen ? 'rotate-180' : ''}`}>expand_more</span>
              </button>
              {addMembersOpen && (
                <div className="flex flex-col gap-2 mt-2">
                  {nonMembers.length === 0 ? (
                    <div className="text-center text-on-surface-variant/50 text-sm py-2">Every Kindred is already in the group.</div>
                  ) : nonMembers.map(u => {
                    const label = u.char_name || u.display_name || 'this Kindred';
                    return (
                      <div key={u.id} className="flex items-center justify-between gap-2 bg-surface-container-highest pl-3 pr-2 py-2 rounded border border-outline-variant/30">
                        <span className="text-sm min-w-0 truncate">{u.char_name}</span>
                        <button className="text-[11px] bg-primary/20 text-primary border border-primary/30 px-3 py-1.5 rounded hover:bg-primary/40 transition-colors shrink-0" onClick={() => handleAddMemberToGroup(u.id, label)}>Add</button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-between items-center gap-2 px-4 sm:px-6 py-3 border-t border-outline-variant/50 shrink-0">
            {canDelete ? (
              <button onClick={handleDeleteGroup} className="text-error hover:text-error-container text-sm font-bold transition-colors py-2">Delete Group</button>
            ) : <span />}
            <button onClick={() => setManagingGroup(false)} className="bg-primary text-on-primary px-5 py-2 rounded hover:bg-primary-container transition-colors font-bold text-sm shadow-[0_0_10px_rgba(255,179,174,0.2)] shrink-0">Done</button>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  const isMine = (m) => (selectedContact?.type === 'npc' && isAdmin ? m.sender_id === 'npc' : m.sender_id === currentUser?.id);
  const messagePerms = (item) => {
    const mine = isMine(item);
    const sent = !String(item.id).startsWith('temp_');
    const createdAt = new Date(item.created_at).getTime();
    const canEditDelete = mine && sent && Date.now() - createdAt < 4 * 60 * 60 * 1000;
    // Mirrors the backend's edit lock: once the other side has sent anything
    // after this message, it's been "answered" and can no longer be edited
    // (delete stays unaffected, same as the API).
    const answeredSince = canEditDelete && messages.some(m => new Date(m.created_at).getTime() > createdAt && !isMine(m));
    return {
      mine, sent, canEditDelete,
      canEdit: canEditDelete && !answeredSince && !item.forwarded_from,
      canReply: sent && canSend && editingMsgId !== item.id,
      canForward: sent && canSend && item.type !== 'system',
    };
  };

  const handleCopyMessage = useCallback(async (text) => {
    if (!text) return;
    const ok = await copyToClipboard(text);
    if (ok) {
      toast.success('Copied to clipboard');
    } else {
      toast.error('Failed to copy');
    }
  }, []);

  const renderActionSheet = () => {
    const item = actionSheetMsg;
    const { mine, sent, canEditDelete, canEdit, canReply, canForward } = messagePerms(item);
    const close = () => setActionSheetMsg(null);
    const run = (fn) => () => { close(); fn(); };
    const actions = [
      canReply && { icon: 'reply', label: 'Reply', fn: () => startReply(item) },
      canForward && { icon: 'forward', label: 'Forward', fn: () => setForwardingMsg(item) },
      !String(item.id).startsWith('temp_') && {
        icon: item.is_pinned ? 'keep_off' : 'push_pin',
        label: item.is_pinned ? 'Unpin message' : 'Pin message',
        fn: () => togglePinMessage(item),
      },
      sent && item.type !== 'system' && {
        icon: isSavedMsg(item) ? 'bookmark_remove' : 'bookmark_add',
        label: isSavedMsg(item) ? 'Remove from saved' : 'Save message',
        fn: () => toggleSaved(item),
      },
      item.body && { icon: 'content_copy', label: 'Copy text', fn: () => handleCopyMessage(item.body) },
      reactionsByMsgId[item.id]?.length > 0 && { icon: 'groups', label: 'See reactions', fn: () => { setSelectedReactionTab('all'); setViewingReactionsMsg(item); } },
      canEdit && !editingMsgId && { icon: 'edit', label: 'Edit', fn: () => { setEditingMsgId(item.id); setEditBody(item.body); } },
      !mine && sent && isAdmin && selectedContact?.type === 'npc' && { icon: 'mark_chat_unread', label: 'Mark unread from here', fn: () => handleMarkNpcUnread(item.id) },
      canEditDelete && !editingMsgId && { icon: 'delete', label: 'Delete', danger: true, fn: () => handleDeleteMessage(item.id) },
    ].filter(Boolean);
    return createPortal(
      <div className="fixed inset-0 z-[1100] flex items-end bg-black/60" onClick={close}>
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Message actions"
          onClick={e => e.stopPropagation()}
          className="w-full chat-overlay-surface border-t border-outline-variant rounded-t-2xl pb-[max(12px,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.6)]"
        >
          <div className="w-10 h-1 rounded-full bg-outline-variant/60 mx-auto mt-2 mb-2" />
          {sent && (
            <div className="flex items-center justify-around px-2 pb-2 border-b border-outline-variant/40">
              {QUICK_REACTIONS.map(e => (
                <button key={e} type="button" onClick={run(() => toggleReaction(item.id, e))} className="w-11 h-11 flex items-center justify-center rounded-full text-[24px] leading-none active:bg-surface-variant/50">
                  <ReactionGlyph value={e} size={24} />
                </button>
              ))}
              <button type="button" aria-label="More reactions" onClick={run(() => setFullReactionPickerFor(item.id))} className="w-11 h-11 flex items-center justify-center rounded-full text-on-surface-variant active:bg-surface-variant/50">
                <span className="material-symbols-outlined text-[24px]">add_reaction</span>
              </button>
            </div>
          )}
          <div className="flex flex-col py-1">
            {actions.map(a => (
              <button key={a.label} type="button" onClick={run(a.fn)} className={`flex items-center gap-4 px-5 h-12 text-left text-[15px] active:bg-surface-variant/40 ${a.danger ? 'text-error' : 'text-on-surface'}`}>
                <span className="material-symbols-outlined text-[22px]">{a.icon}</span>
                {a.label}
              </button>
            ))}
          </div>
        </div>
      </div>,
      document.body
    );
  };

  const renderDetailsPanel = () => {
    const c = selectedContact;
    const locked = !convParams;
    const sectionLabel = 'px-4 pt-6 pb-2 text-[10px] text-on-surface-variant/60 font-bold tracking-widest uppercase';
    const row = 'w-full flex items-center gap-4 px-4 min-h-[52px] text-left text-[15px] text-on-surface hover:bg-surface-variant/20 active:bg-surface-variant/40 transition-colors disabled:opacity-40';
    // Each swatch previews the background, with the bubble colour as its mark.
    const swatch = (t) => {
      const key = t?.key || null;
      const selected = (convSettings.theme || null) === key;
      const crest = t && !t.icon && localSymlogo(t.key);
      return (
        <button key={key || 'default'} type="button" onClick={() => saveConvSettings({ theme: key })} aria-pressed={selected} className="flex flex-col items-center gap-1 min-w-0">
          <span
            className={`w-14 h-14 rounded-full border border-outline-variant/50 flex items-center justify-center ${selected ? 'ring-2 ring-offset-2 ring-offset-surface-container ring-on-surface' : ''}`}
            style={{ background: t ? t.bg : BASE_BG }}
          >
            {t?.icon && <span className="material-symbols-outlined text-[26px]" style={{ color: t.color }}>{t.icon}</span>}
            {crest && (
              <span className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: t.color }}>
                <img src={crest} alt="" className="w-5 h-5" style={{ filter: textOn(t.color) === '#fff' ? 'brightness(0) invert(1)' : 'brightness(0)' }} />
              </span>
            )}
            {!t && <span className="material-symbols-outlined text-[24px] text-on-surface-variant">format_color_reset</span>}
          </span>
          <span className="text-[10px] text-on-surface-variant truncate max-w-full">{t ? t.key : 'Default'}</span>
        </button>
      );
    };
    const searchAuthor = (r) => replyAuthor({
      sender_id: r.sender_id, from_side: r.from_side,
      sender_name: headerGroupMembers.find(m => m.id === r.sender_id)?.char_name,
    });

    return createPortal(
      <div className="fixed inset-0 z-[1100] flex justify-end bg-black/60" onClick={closeDetails}>
        <motion.aside
          role="dialog"
          aria-modal="true"
          aria-label="Conversation details"
          onClick={e => e.stopPropagation()}
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          transition={{ type: 'spring', stiffness: 380, damping: 36 }}
          className="w-full md:w-[400px] h-full chat-overlay-surface md:border-l border-outline-variant flex flex-col shadow-[-8px_0_24px_rgba(0,0,0,0.5)]"
        >
          <div className="flex items-center gap-2 px-2 h-14 border-b border-outline-variant/50 shrink-0">
            <button type="button" onClick={closeDetails} aria-label="Close details" className="w-11 h-11 flex items-center justify-center rounded text-on-surface-variant hover:text-primary">
              <span className="material-symbols-outlined text-[24px]">arrow_back</span>
            </button>
            <h3 className="text-[16px] font-semibold text-on-surface m-0">Details</h3>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pb-[max(16px,env(safe-area-inset-bottom))]">
            {/* Who */}
            <div className="flex flex-col items-center text-center px-6 pt-6 gap-1">
              <div className="relative mb-2">
                <div className={`w-20 h-20 ${c.type === 'npc' ? 'rounded-lg' : 'rounded-full'} bg-surface-container-highest border border-outline-variant/50 overflow-hidden flex items-center justify-center`}>
                  {c.type === 'user' ? (
                    <Avatar userId={c.id} hasAvatar={c.has_avatar} avatarUrl={c.avatar_url_thumb || c.avatar_url} size="100%" style={{ width: '100%', height: '100%' }} fallback={localSymlogo(c.clan) || '/img/ATT-logo(1).webp'} />
                  ) : c.type === 'npc' ? (
                    <Avatar npcId={c.id} hasAvatar={c.has_avatar} avatarUrl={c.avatar_url_thumb || c.avatar_url} size="100%" style={{ width: '100%', height: '100%', borderRadius: 0 }} fallback={localSymlogo(c.clan) || '/img/ATT-logo(1).webp'} />
                  ) : (
                    <GroupIconGlyph icon={c.icon} size={56} />
                  )}
                </div>
                <OnlineDot online={headerOnline} />
              </div>
              <div className="text-[18px] font-semibold text-on-surface">{headerLabel}</div>
              <StatusLine titles={headerStanding.titles} status={headerStanding.court_status} className="text-[12px] text-on-surface-variant justify-center" />
              <div className={`text-[12px] font-system-code ${headerOnline ? 'text-green-500' : 'text-on-surface-variant/70'}`}>{headerStatus}</div>
            </div>

            {/* Only for me: nobody else in the chat sees these */}
            <div className={sectionLabel}>Only for you</div>
            <button type="button" className={row} onClick={() => saveChatPref(c, { pinned: !isPinnedChat(c) })}>
              <span className="material-symbols-outlined text-[22px] text-on-surface-variant">{isPinnedChat(c) ? 'keep_off' : 'keep'}</span>
              <span className="flex-1">{isPinnedChat(c) ? 'Unpin from the top' : 'Pin to the top of my list'}</span>
            </button>
            <button type="button" className={row} onClick={() => setPanelPicker(v => (v === 'mute' ? null : 'mute'))} aria-expanded={panelPicker === 'mute'}>
              <span className="material-symbols-outlined text-[22px] text-on-surface-variant">{mutedUntil(c) ? 'notifications_off' : 'notifications'}</span>
              <span className="flex-1">{mutedUntil(c) ? 'Muted' : 'Mute notifications'}</span>
              {mutedUntil(c) && <span className="text-[12px] text-on-surface-variant text-right">{mutedLabel(mutedUntil(c))}</span>}
            </button>
            {panelPicker === 'mute' && (
              <div className="px-4 pb-3 flex flex-wrap gap-2">
                {MUTE_OPTIONS.map(o => (
                  <button key={o.value} type="button" onClick={() => { saveChatPref(c, { mute: o.value }); setPanelPicker(null); }} className="px-3 min-h-[40px] rounded-full border border-outline-variant text-[13px] text-on-surface hover:border-primary hover:text-primary transition-colors">
                    {o.label}
                  </button>
                ))}
                {mutedUntil(c) && (
                  <button type="button" onClick={() => { saveChatPref(c, { mute: null }); setPanelPicker(null); }} className="px-3 min-h-[40px] rounded-full border border-primary text-[13px] text-primary hover:bg-surface-variant/30 transition-colors">
                    Unmute
                  </button>
                )}
                {c.type === 'group' && (
                  <p className="w-full text-[11px] text-on-surface-variant/70 m-0">An @mention of you still comes through.</p>
                )}
              </div>
            )}
            {c.type === 'user' && !isAdminContact(c) && !isTilemachosUser(c) && !c.is_archived && (
              <button type="button" className={blockedByMe(c) ? row : row.replace('text-on-surface', 'text-error')} onClick={() => setBlocked(c, !blockedByMe(c))}>
                <span className="material-symbols-outlined text-[22px]">block</span>
                <span className="flex-1">{blockedByMe(c) ? `Unblock ${contactName(c)}` : `Block ${contactName(c)}`}</span>
              </button>
            )}

            {/* Customise (shared with everyone in the conversation) */}
            <div className={sectionLabel}>Customise</div>
            <button type="button" className={row} disabled={locked} onClick={() => setPanelPicker(v => (v === 'theme' ? null : 'theme'))} aria-expanded={panelPicker === 'theme'}>
              <span className="material-symbols-outlined text-[22px] text-on-surface-variant">palette</span>
              <span className="flex-1">Theme</span>
              <span className="flex items-center gap-2 text-[13px] text-on-surface-variant">
                {convSettings.theme || 'Default'}
                <span className="w-6 h-6 rounded-full border border-outline-variant" style={{ background: activeTheme?.bg || BASE_BG }} />
              </span>
            </button>
            {panelPicker === 'theme' && (
              <div className="px-4 py-3">
                <div className="grid grid-cols-4 gap-x-2 gap-y-4">{swatch(null)}</div>
                {THEME_GROUPS.map(g => (
                  <div key={g}>
                    <div className="text-[10px] uppercase tracking-widest text-on-surface-variant/50 mt-5 mb-2">{g}</div>
                    <div className="grid grid-cols-4 gap-x-2 gap-y-4">{CHAT_THEMES.filter(t => t.group === g).map(swatch)}</div>
                  </div>
                ))}
              </div>
            )}
            <button type="button" className={row} disabled={locked} onClick={() => setPanelPicker(v => (v === 'emoji' ? null : 'emoji'))} aria-expanded={panelPicker === 'emoji'}>
              <span className="material-symbols-outlined text-[22px] text-on-surface-variant">add_reaction</span>
              <span className="flex-1">Conversation emoji</span>
              <span className="text-[22px] leading-none"><ReactionGlyph value={convEmoji} size={22} /></span>
            </button>
            {panelPicker === 'emoji' && (
              <div className="px-4 pb-3">
                <div className="rounded-lg overflow-hidden border border-outline-variant">
                  <React.Suspense fallback={<div className="p-8 text-center text-xs text-on-surface-variant font-system-code">Loading emojis...</div>}>
                    <EmojiPicker
                      onEmojiClick={(o) => saveConvSettings({ emoji: emojiObjectToToken(o) })}
                      theme="dark"
                      width="100%"
                      height={340}
                      customEmojis={customClanEmojis}
                      categories={EMOJI_PICKER_CATEGORIES}
                    />
                  </React.Suspense>
                </div>
                {convSettings.emoji && (
                  <button type="button" onClick={() => saveConvSettings({ emoji: null })} className="mt-2 px-1 py-2 text-[13px] text-primary">Reset to default</button>
                )}
              </div>
            )}

            {/* Search */}
            <div className={sectionLabel}>Search in conversation</div>
            <form className="px-4" role="search" onSubmit={submitSearch}>
              <div className="relative">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[20px] text-on-surface-variant/60">search</span>
                <input
                  type="search"
                  enterKeyHint="search"
                  value={searchQ}
                  onChange={e => setSearchQ(e.target.value)}
                  disabled={locked}
                  placeholder="Search messages"
                  aria-label="Search messages in this conversation"
                  className="w-full bg-surface-dim border border-outline-variant/50 rounded-lg pl-10 pr-3 h-11 text-[16px] md:text-[14px] text-on-surface focus:border-primary focus:ring-0"
                />
              </div>
            </form>
            {searchQ.trim().length === 1 && (
              <div className="px-4 py-2 text-[12px] text-on-surface-variant/70">Type at least 2 letters.</div>
            )}
            {searchQ.trim().length >= 2 && (
              <div className="mt-2 scroll-mt-4" ref={searchResultsRef}>
                {searching && !searchResults && <div className="px-4 py-3 text-[13px] text-on-surface-variant">Searching...</div>}
                {searchResults && searchResults.length === 0 && <div className="px-4 py-3 text-[13px] text-on-surface-variant">No messages found.</div>}
                {searchResults?.map(r => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => { closeDetails(); setTimeout(() => scrollToMessage(r.id), 60); }}
                    className="w-full text-left px-4 py-3 border-b border-outline-variant/20 hover:bg-surface-variant/20 active:bg-surface-variant/40"
                  >
                    <div className="flex justify-between gap-2 text-[11px] text-on-surface-variant font-system-code">
                      <span className="truncate">{searchAuthor(r)}</span>
                      <span className="shrink-0">{formatTime(r.created_at)}</span>
                    </div>
                    <div className="text-[14px] text-on-surface line-clamp-2 break-words mt-0.5">{renderMessageBody(r.body)}</div>
                  </button>
                ))}
              </div>
            )}

            {/* Pinned Messages */}
            <div className={sectionLabel}>Pinned messages ({pinnedList.items.length})</div>
            {pinnedList.loading && !pinnedList.loaded ? (
              <div className="px-4 py-2 text-[13px] text-on-surface-variant">Loading pinned messages...</div>
            ) : pinnedList.items.length === 0 ? (
              <div className="px-4 py-2 text-[13px] text-on-surface-variant/70">No pinned messages in this conversation.</div>
            ) : (
              <div className="flex flex-col gap-1.5 px-4">
                {pinnedList.items.map(m => {
                  const author = m.sender_name || (m.from_side === 'npc' ? selectedContact?.char_name || selectedContact?.display_name : 'Kindred');
                  return (
                    <div
                      key={m.id}
                      className="group/pin flex items-start gap-2.5 p-3 rounded-lg bg-surface-container-high/60 border border-outline-variant/40 hover:border-primary/50 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          closeDetails();
                          setTimeout(() => {
                            scrollToMessage(m.id);
                            setFlashMsgId(m.id);
                            setTimeout(() => setFlashMsgId(null), 2000);
                          }, 80);
                        }}
                        className="flex-1 text-left min-w-0"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-[12px] font-bold text-primary font-system-code truncate">{author}</span>
                          <span className="text-[10px] text-on-surface-variant/60 font-system-code shrink-0">{formatTime(m.created_at)}</span>
                        </div>
                        {m.body && (
                          <div className="text-[13px] text-on-surface line-clamp-3 break-words">
                            {renderMessageBody(m.body)}
                          </div>
                        )}
                        {m.attachment_id && (
                          <div className="mt-1 w-16 h-16 rounded overflow-hidden bg-black/40">
                            <ChatMedia attachmentId={m.attachment_id} thumb />
                          </div>
                        )}
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            closeDetails();
                            setTimeout(() => {
                              scrollToMessage(m.id);
                              setFlashMsgId(m.id);
                              setTimeout(() => setFlashMsgId(null), 2000);
                            }, 80);
                          }}
                          title="Jump to message"
                          aria-label="Jump to message"
                          className="p-1.5 rounded text-on-surface-variant hover:text-primary hover:bg-surface-variant/40 transition-colors"
                        >
                          <span className="material-symbols-outlined text-[18px]">my_location</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => togglePinMessage(m)}
                          title="Unpin message"
                          aria-label="Unpin message"
                          className="p-1.5 rounded text-on-surface-variant/50 hover:text-error hover:bg-surface-variant/40 transition-colors"
                        >
                          <span className="material-symbols-outlined text-[18px]">keep_off</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Media */}
            <div className={sectionLabel}>Media</div>
            {mediaList.loaded && mediaList.items.length === 0 ? (
              <div className="px-4 text-[13px] text-on-surface-variant">No media shared yet.</div>
            ) : (
              <div className="grid grid-cols-3 gap-1 px-4">
                {mediaList.items.map(m => (
                  <div key={m.id} className="aspect-square rounded overflow-hidden bg-black/40">
                    <ChatMedia attachmentId={m.attachment_id} thumb />
                  </div>
                ))}
              </div>
            )}
            {mediaList.hasMore && (
              <button type="button" onClick={() => loadMedia(true)} className="mx-4 mt-2 px-3 py-2 text-[13px] text-primary">Show more</button>
            )}

            {/* Members (groups) */}
            {c.type === 'group' && (
              <>
                <div className={sectionLabel}>Members ({headerGroupMembers.length})</div>
                {headerGroupMembers.map(m => {
                  const u = users.find(x => x.id === m.id);
                  const hasAvatar = m.has_avatar ?? u?.has_avatar;
                  const avatarUrl = m.avatar_url_thumb || m.avatar_url || u?.avatar_url_thumb || u?.avatar_url;
                  return (
                    <div key={m.id} className={`flex items-center gap-3 px-4 min-h-[56px] ${(m.is_archived || m.is_deceased) ? 'opacity-60' : ''}`}>
                      <div className="relative shrink-0">
                        <div className={`w-10 h-10 rounded-full overflow-hidden border border-outline-variant/50 bg-surface-container-highest ${(m.is_archived || m.is_deceased) ? 'grayscale' : ''}`}>
                          <Avatar userId={m.id} hasAvatar={hasAvatar} avatarUrl={avatarUrl} size="100%" style={{ width: '100%', height: '100%' }} fallback={localSymlogo(m.clan) || '/img/ATT-logo(1).webp'} />
                        </div>
                        <OnlineDot online={isUserOnline(m.id)} />
                      </div>
                      <div className="min-w-0 flex-1 flex flex-col">
                        <span className="text-[15px] text-on-surface truncate">{m.char_name || m.display_name}</span>
                        {(m.is_archived || m.is_deceased)
                          ? <span className="text-[11px] text-on-surface-variant/70">{m.is_deceased ? 'Met Final Death' : 'Gone from SchreckNet'}</span>
                          : <StatusLine titles={m.titles} status={m.court_status} className="text-[11px] text-on-surface-variant/70" />}
                      </div>
                      {m.id === c.created_by && <span className="text-[11px] text-on-surface-variant/60 shrink-0">Founder</span>}
                    </div>
                  );
                })}
                <button type="button" className={`${row} mt-2`} onClick={() => openManageGroup()}>
                  <span className="material-symbols-outlined text-[22px] text-on-surface-variant">settings</span>
                  Manage group
                </button>
                {/* The creator can't leave their own group (the server rejects it);
                    they delete it from Manage instead. */}
                {c.created_by !== currentUser?.id && (
                  <button type="button" className={`${row} !text-error`} onClick={handleLeaveGroup}>
                    <span className="material-symbols-outlined text-[22px]">logout</span>
                    Leave group
                  </button>
                )}
              </>
            )}
          </div>
        </motion.aside>
      </div>,
      document.body
    );
  };

  const renderConfirmDialog = () => {
    const { title, message, preview, confirmLabel, danger } = confirmState;
    return createPortal(
      <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={() => closeConfirm(false)}>
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="chat-confirm-title"
          aria-describedby="chat-confirm-message"
          onClick={e => e.stopPropagation()}
          className={`chat-overlay-surface border rounded-lg w-full max-w-sm shadow-[0_0_24px_rgba(0,0,0,0.6)] ${danger ? 'border-error/50' : 'border-outline-variant'}`}
        >
          <div className="px-5 pt-5 pb-4 flex items-start gap-3">
            <span className={`material-symbols-outlined text-[24px] shrink-0 ${danger ? 'text-error' : 'text-primary'}`}>{danger ? 'warning' : 'help'}</span>
            <div className="min-w-0">
              <h4 id="chat-confirm-title" className="text-lg font-headline-md text-on-surface m-0">{title}</h4>
              <p id="chat-confirm-message" className="text-sm text-on-surface-variant mt-1 mb-0 break-words">{message}</p>
            </div>
          </div>
          {preview && (
            <div className="flex justify-center pb-4">
              <div className="w-16 h-16 rounded-full bg-surface-container-high border border-outline-variant/50 flex items-center justify-center overflow-hidden">
                <GroupIconGlyph icon={preview} size={52} />
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2 px-5 py-3 border-t border-outline-variant/50">
            <button
              type="button"
              autoFocus
              onClick={() => closeConfirm(false)}
              className="px-4 py-2 text-sm font-bold rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-variant/50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => closeConfirm(true)}
              className={`px-4 py-2 text-sm font-bold rounded transition-colors ${danger ? 'bg-error text-on-error hover:opacity-90' : 'bg-primary text-on-primary hover:bg-primary-container'}`}
            >
              {confirmLabel || 'Confirm'}
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  const renderCreateGroupModalTailwind = () => createPortal(
    <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="chat-overlay-surface border border-outline-variant rounded-lg w-full max-w-md p-6 flex flex-col gap-4 shadow-[0_0_20px_rgba(27,76,140,0.3)]">
        <h3 className="text-xl font-headline-md text-primary tracking-tight border-b border-outline-variant/50 pb-2">Create Group Chat</h3>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setGroupIconPickerOpen(v => !v)}
            title="Click to pick a group picture"
            className="w-12 h-12 rounded-full bg-surface-container-high border border-outline-variant/50 flex items-center justify-center shrink-0 overflow-hidden relative hover:border-primary transition-colors"
          >
            <GroupIconGlyph icon={newGroupIcon} size={40} />
          </button>
          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-on-surface-variant/50 font-bold tracking-widest uppercase">Group Picture</span>
            <button type="button" onClick={() => setGroupIconPickerOpen(v => !v)} className="text-xs text-primary hover:text-primary-container transition-colors font-bold self-start">
              {newGroupIcon ? 'Change Picture' : 'Pick Picture'}
            </button>
          </div>
        </div>
        {groupIconPickerOpen && (
          <div className="rounded-lg overflow-hidden border border-outline-variant">
            <React.Suspense fallback={<div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary, #888)', background: '#111', fontSize: '13px' }}>Loading emojis...</div>}>
              <EmojiPicker
                onEmojiClick={onGroupIconEmojiClick}
                theme="dark"
                width="100%"
                height={320}
                customEmojis={customClanEmojis}
                categories={EMOJI_PICKER_CATEGORIES}
              />
            </React.Suspense>
          </div>
        )}

        <input type="text" placeholder="Group Name" className="w-full bg-surface-dim border border-outline-variant rounded p-2 text-base md:text-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary/50 transition-colors font-system-code" value={newGroupName} onChange={e => setNewGroupName(e.target.value)} />
        <div className="flex flex-col gap-2 max-h-[40vh] overflow-y-auto pr-2" style={{ scrollbarWidth: 'thin' }}>
          {usersWithChar.map(u => (
            <label key={u.id} className="flex items-center gap-3 bg-surface-container-highest p-2 rounded border border-outline-variant/30 cursor-pointer hover:bg-surface-variant/30 transition-colors">
              <input type="checkbox" className="rounded border-outline-variant bg-surface-dim text-primary focus:ring-primary focus:ring-offset-surface-container" checked={newGroupMembers.includes(u.id)} onChange={e => {
                if (e.target.checked) setNewGroupMembers(p => [...p, u.id]);
                else setNewGroupMembers(p => p.filter(id => id !== u.id));
              }} />
              <span className="text-sm min-w-0 truncate">{u.char_name}</span>
            </label>
          ))}
        </div>
        <div className="flex justify-end gap-3 mt-4 pt-4 border-t border-outline-variant/50">
          <button onClick={() => setCreatingGroup(false)} className="text-on-surface-variant hover:text-on-surface text-sm transition-colors px-3 py-1.5">Cancel</button>
          <button onClick={handleCreateGroup} disabled={!newGroupName || !newGroupMembers.length} className="bg-primary text-on-primary px-4 py-1.5 rounded hover:bg-primary-container disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-bold text-sm shadow-[0_0_10px_rgba(255,179,174,0.2)]">Create</button>
        </div>
      </div>
    </div>,
    document.body
  );

  // My saved messages from every chat; tapping one opens its chat at it.
  const savedWhere = (s) => (s.kind === 'npc' && isAdmin && s.player_name ? `${s.chat_name} / ${s.player_name}` : s.chat_name);
  const renderSavedPanel = () => createPortal(
    <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4" onClick={() => setSavedOpen(false)}>
      <div role="dialog" aria-modal="true" aria-label="Saved messages" className="chat-overlay-surface border border-outline-variant rounded-lg w-full max-w-lg max-h-[80vh] flex flex-col shadow-[0_0_20px_rgba(0,0,0,0.6)]" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2 p-4 border-b border-outline-variant/50 shrink-0">
          <h3 className="text-lg font-headline-md text-on-surface tracking-tight flex items-center gap-2 m-0">
            <span className="material-symbols-outlined text-primary">bookmarks</span> Saved messages
          </h3>
          <button type="button" onClick={() => setSavedOpen(false)} aria-label="Close saved messages" className="w-10 h-10 flex items-center justify-center rounded text-on-surface-variant hover:text-error">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 flex flex-col gap-2">
          {!savedList.loaded ? (
            <div className="p-6 text-center text-[13px] text-on-surface-variant">Loading...</div>
          ) : savedList.items.length === 0 ? (
            <div className="p-6 text-center text-[13px] text-on-surface-variant">
              Nothing saved yet. Hold a message (or hover it on a computer) and choose Save. Only you can see what you save.
            </div>
          ) : savedList.items.map(s => (
            <div key={`${s.message_table}-${s.id}`} className="flex items-start gap-2 p-3 rounded-lg bg-surface-container-high/60 border border-outline-variant/40 hover:border-primary/50 transition-colors">
              <button type="button" onClick={() => openSavedMessage(s)} className="flex-1 min-w-0 text-left">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] text-on-surface-variant font-system-code truncate flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">{s.kind === 'group' ? 'groups' : s.kind === 'npc' ? 'theater_comedy' : 'person'}</span>
                    {savedWhere(s)}
                  </span>
                  <span className="text-[10px] text-on-surface-variant/60 font-system-code shrink-0">{formatAthensDateTime(s.created_at)}</span>
                </div>
                <div className="text-[12px] font-bold text-primary font-system-code truncate">{s.sender_name}</div>
                {s.body && <div className="text-[13px] text-on-surface line-clamp-3 break-words">{renderMessageBody(s.body)}</div>}
                {s.attachment_id && (
                  <div className="mt-1 w-16 h-16 rounded overflow-hidden bg-black/40">
                    <ChatMedia attachmentId={s.attachment_id} thumb />
                  </div>
                )}
              </button>
              <button type="button" onClick={() => toggleSaved(s, s.message_table)} title="Remove from saved" aria-label="Remove from saved" className="w-10 h-10 shrink-0 flex items-center justify-center rounded text-on-surface-variant/60 hover:text-error hover:bg-surface-variant/40 transition-colors">
                <span className="material-symbols-outlined text-[18px]">bookmark_remove</span>
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );

  /* --- Contact list rows. One renderer per kind, shared by its own section
     and by PINNED on top (pins live in /chat/prefs, mine only). --- */
  const rowClass = (isActive, extra = '') => `${isActive ? 'blood-active border-l-4' : 'text-on-surface-variant hover:bg-surface-variant/10 border-l-4 border-transparent'} px-4 py-2 flex items-center justify-between cursor-pointer transition-all ${extra}`;
  const nameClass = (isActive) => (isActive ? 'text-glow-active font-medium text-white' : '');
  const rowFlags = (c) => (
    <>
      {mutedUntil(c) && <span className="material-symbols-outlined text-[14px] text-on-surface-variant/70" title={`Muted ${mutedLabel(mutedUntil(c))}`} aria-label="Muted">notifications_off</span>}
      {blockedByMe(c) && <span className="material-symbols-outlined text-[14px] text-error/80" title="You blocked them" aria-label="Blocked">block</span>}
      {blockedMe(c) && <span className="material-symbols-outlined text-[14px] text-error/80" title="They blocked you" aria-label="Blocked you">block</span>}
    </>
  );

  const renderGroupRow = (g) => {
    const isActive = selectedContact?.type === 'group' && selectedContact?.id === g.id;
    return (
      <li key={`g-${g.id}`} onClick={() => openChat(g)} className={rowClass(isActive)}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center shrink-0 overflow-hidden">
            <GroupIconGlyph icon={g.icon} size={24} />
          </div>
          <span className={`${nameClass(isActive)} truncate`}>{g.name}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {rowFlags(g)}
          <DraftBadge count={draftSummary.countFor('group', g.id)} />
          <UnreadCount count={g.unread_count} />
        </div>
      </li>
    );
  };

  const renderActiveUserRow = (u) => {
    const isActive = selectedContact?.type === 'user' && selectedContact?.id === u.id;
    return (
      <li key={`u-${u.id}`} onClick={() => openChat(u)} className={rowClass(isActive)}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0">
            <div className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center overflow-hidden border border-outline-variant/50">
              <Avatar userId={u.id} hasAvatar={u.has_avatar} avatarUrl={u.avatar_url_thumb || u.avatar_url} size="100%" style={{ width: '100%', height: '100%' }} imgClassName="opacity-80" fallback={localSymlogo(u.clan) || '/img/ATT-logo(1).webp'} />
            </div>
            <OnlineDot online={isUserOnline(u.id)} />
          </div>
          <span className="min-w-0 flex flex-col">
            <span className={`${nameClass(isActive)} truncate`}>{u.char_name}</span>
            <StatusLine titles={u.titles} status={u.court_status} className="text-[10px] text-on-surface-variant/70" />
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {rowFlags(u)}
          <DraftBadge count={draftSummary.countFor('user', u.id)} />
          {u.clan && <span className="text-[9px] bg-surface-dim px-1 rounded border border-outline-variant/30 uppercase max-w-[40px] truncate">{u.clan.slice(0, 3)}</span>}
          <UnreadCount count={u.unread_count} />
        </div>
      </li>
    );
  };

  const renderStaffUserRow = (u) => {
    const isActive = selectedContact?.type === 'user' && selectedContact?.id === u.id;
    const crest = localSymlogo(u.clan);
    return (
      <li key={`u-${u.id}`} onClick={() => openChat(u)} className={rowClass(isActive, 'opacity-80')}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0">
            <div className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center border border-outline-variant/30 overflow-hidden">
              <Avatar userId={u.id} hasAvatar={u.has_avatar} avatarUrl={u.avatar_url_thumb || u.avatar_url} size="100%" style={{ width: '100%', height: '100%' }} imgClassName="opacity-80" fallback={crest || '/img/ATT-logo(1).webp'} />
            </div>
            <OnlineDot online={isUserOnline(u.id)} />
          </div>
          <span className={`${nameClass(isActive)} truncate min-w-0 flex flex-col`}>
            <span className="truncate">{u.char_name || u.display_name}</span>
            {u.char_name && u.char_name !== u.display_name && (
              <span className="text-[10px] text-on-surface-variant/70 truncate">{u.display_name}</span>
            )}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {rowFlags(u)}
          <DraftBadge count={draftSummary.countFor('user', u.id)} />
          {u.clan && <span className="text-[9px] bg-surface-dim px-1 rounded border border-outline-variant/30 uppercase max-w-[40px] truncate">{u.clan.slice(0, 3)}</span>}
          <UnreadCount count={u.unread_count} />
        </div>
      </li>
    );
  };

  const renderPastUserRow = (u) => {
    const isActive = selectedContact?.type === 'user' && selectedContact?.id === u.id;
    return (
      <li key={`u-${u.id}`} onClick={() => openChat(u)} className={rowClass(isActive, 'opacity-70')}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 shrink-0 rounded-full bg-surface-container flex items-center justify-center overflow-hidden border border-outline-variant/30 grayscale">
            <Avatar userId={u.id} hasAvatar={u.has_avatar} avatarUrl={u.avatar_url_thumb || u.avatar_url} size="100%" style={{ width: '100%', height: '100%' }} imgClassName="opacity-80" fallback={localSymlogo(u.clan) || '/img/ATT-logo(1).webp'} />
          </div>
          <span className={`${nameClass(isActive)} truncate`}>{u.char_name || u.display_name}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {rowFlags(u)}
          {u.is_deceased && <span className="material-symbols-outlined text-[16px]" title="Final Death" aria-label="Final Death">skull</span>}
          <UnreadCount count={u.unread_count} />
        </div>
      </li>
    );
  };

  const renderNpcRow = (n) => {
    const isActive = selectedContact?.type === 'npc' && selectedContact?.id === n.id;
    const crest = localSymlogo(n.clan);
    return (
      <li key={`n-${n.id}`} onClick={() => openChat(n)} className={rowClass(isActive)}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0">
            <div className="w-8 h-8 rounded-sm bg-surface-container-highest flex items-center justify-center overflow-hidden border border-outline-variant/50">
              <Avatar npcId={n.id} hasAvatar={n.has_avatar} avatarUrl={n.avatar_url_thumb || n.avatar_url} size="100%" style={{ width: '100%', height: '100%', borderRadius: 0 }} imgClassName="opacity-80" fallback={crest || '/img/ATT-logo(1).webp'} />
            </div>
            {!isAdmin && <OnlineDot online={storytellerOnline} />}
          </div>
          <span className="min-w-0 flex flex-col">
            <span className={`${nameClass(isActive)} truncate`}>{n.name}</span>
            <StatusLine titles={n.titles} status={n.court_status} className="text-[10px] text-on-surface-variant/70" />
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {rowFlags(n)}
          {!isAdmin && <DraftBadge count={draftSummary.countFor('npc', n.id)} />}
          <span className="text-[8px] bg-tertiary-container/20 text-tertiary px-1 rounded border border-tertiary/30 uppercase">NPC</span>
          <UnreadCount count={n.unread_count} />
        </div>
      </li>
    );
  };

  const renderUserRow = (u) => (isUserActiveContact(u) ? renderActiveUserRow(u)
    : isAdminOrTilemachos(u) ? renderStaffUserRow(u) : renderPastUserRow(u));
  const unpinned = (list) => list.filter(c => !isPinnedChat(c));
  // Pinned chats of every kind, in the order they were pinned (search applies).
  const pinnedChats = [...filteredGroups, ...filteredUsers, ...filteredNpcs]
    .filter(isPinnedChat)
    .sort((a, b) => new Date(prefOf(a).pinned_at) - new Date(prefOf(b).pinned_at));
  const renderAnyRow = (c) => (c.type === 'group' ? renderGroupRow(c) : c.type === 'npc' ? renderNpcRow(c) : renderUserRow(c));

  // Enter in "Search network" opens the top match, in the order the list shows.
  const openTopMatch = (e) => {
    e.preventDefault();
    if (!filter.trim()) return;
    const top = [...pinnedChats, ...unpinned(filteredGroups), ...unpinned(usersWithChar),
      ...unpinned(usersAdminAndTilemachos), ...unpinned(usersPast), ...unpinned(filteredNpcs)][0];
    if (!top) {
      toast.error('Nobody by that name on SchreckNet.');
      return;
    }
    e.currentTarget.querySelector('input')?.blur();
    setFilter('');
    openChat(top);
  };

  return (
    <div
      className={`${styles.commsContainer} ${selectedContact ? styles.mobileChatActive : ''}`}
      ref={containerRef}
    >
      {/* Modals */}
      {creatingGroup && renderCreateGroupModalTailwind()}
      {managingGroup && renderManageGroupModalTailwind()}
      {confirmState && renderConfirmDialog()}
      {savedOpen && renderSavedPanel()}

      {/* SideNavBar (Desktop) & Full View (Mobile when no contact selected) */}
      <motion.aside
        className={styles.userList}
        initial={{ opacity: 0, x: -30 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 25 }}
      >
        {/* Header */}
        <div className={styles.listHeader} style={{ flexDirection: 'column', alignItems: 'stretch', gap: '12px' }}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-surface-container-highest border border-outline-variant flex items-center justify-center overflow-hidden shrink-0">
              {isAdmin
                ? <span className="material-symbols-outlined text-primary text-[22px]">shield_person</span>
                : <Avatar userId={currentUser?.id} hasAvatar={currentUser?.has_avatar} avatarUrl={currentUser?.avatar_url_thumb || currentUser?.avatar_url} size="100%" style={{ width: '100%', height: '100%' }} fallback={localSymlogo(myChar?.clan) || '/img/ATT-logo(1).webp'} />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-on-surface-variant text-[10px] uppercase tracking-widest opacity-70">Writing as</div>
              <div className="font-bold text-on-surface text-[14px] truncate">{isAdmin ? 'Storyteller' : (myChar?.name || currentUser?.display_name)}</div>
            </div>
            <button
              type="button"
              onClick={() => { setSavedOpen(true); loadSaved(); }}
              title="Saved messages (only you see them)"
              aria-label={`Saved messages${savedList.items.length ? `, ${savedList.items.length}` : ''}`}
              className="relative w-11 h-11 shrink-0 flex items-center justify-center rounded text-on-surface-variant hover:text-primary hover:bg-surface-variant/20 transition-colors"
            >
              <span className="material-symbols-outlined text-[22px]">bookmarks</span>
              {savedList.items.length > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-surface-container-highest border border-outline-variant text-[9px] font-bold text-on-surface flex items-center justify-center">
                  {savedList.items.length}
                </span>
              )}
            </button>
          </div>
          {isCharActive && (
            <button onClick={() => setCreatingGroup(true)} className="w-full py-2 bg-transparent border border-outline-variant text-on-surface-variant hover:border-primary hover:text-primary hover:shadow-[0_0_8px_rgba(140,27,27,0.2)] transition-all rounded text-[12px] font-bold tracking-wider flex items-center justify-center gap-2 group">
              <span className="material-symbols-outlined text-[16px] group-hover:animate-spin">add</span>
              NEW GROUP
            </button>
          )}

          <form className="mt-4 relative" role="search" onSubmit={openTopMatch}>
            <span className="material-symbols-outlined absolute left-2 top-1/2 -translate-y-1/2 text-on-surface-variant/50 text-[16px]">search</span>
            <input
              type="search"
              enterKeyHint="go"
              aria-label="Search chats"
              className="w-full bg-surface-dim border border-outline-variant/50 rounded py-2 md:py-1.5 pl-8 pr-2 text-[16px] md:text-[12px] text-on-surface focus:border-primary focus:ring-1 focus:ring-primary/50 transition-colors"
              placeholder="Search network..."
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </form>
        </div>

        {/* Scrollable Nav */}
        <div className={`${styles.usersScroll} custom-scrollbar`}>

          {/* Pinned (mine only, any kind of chat) */}
          {pinnedChats.length > 0 && (
            <div className="mb-6">
              <div className="px-4 text-[10px] text-on-surface-variant/50 mb-2 font-bold tracking-widest flex items-center gap-1">
                <span className="material-symbols-outlined text-[13px]" aria-hidden="true">keep</span>
                PINNED
              </div>
              <ul className="flex flex-col">{pinnedChats.map(renderAnyRow)}</ul>
            </div>
          )}

          {/* Groups */}
          {unpinned(filteredGroups).length > 0 && (
            <div className="mb-6">
              <div className="px-4 text-[10px] text-on-surface-variant/50 mb-2 font-bold tracking-widest flex items-center justify-between">
                GROUPS
              </div>
              <ul className="flex flex-col">{unpinned(filteredGroups).map(renderGroupRow)}</ul>
            </div>
          )}

          {/* Players */}
          <div className="mb-6">
            <div className="px-4 text-[10px] text-on-surface-variant/50 mb-2 font-bold tracking-widest flex items-center justify-between">
              CONTACTS
            </div>
            <ul className="flex flex-col">{unpinned(usersWithChar).map(renderActiveUserRow)}</ul>
          </div>

            {/* Admins & Tilemachos Toggle */ }
          {usersAdminAndTilemachos.length > 0 && (
            <div className="mb-6">
                <button type="button" onClick={() => setAdminTilemachosOpen(!adminTilemachosOpen)} aria-expanded={adminTilemachosOpen} className="w-full px-4 text-[10px] text-on-surface-variant/50 mb-2 font-bold tracking-widest flex items-center justify-between hover:text-on-surface transition-colors">
                  <div className="flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px] transition-transform" style={{ transform: adminTilemachosOpen ? 'rotate(180deg)' : 'none' }}>expand_more</span>
                    NOT IN PLAY ({usersAdminAndTilemachos.length})
                  </div>
              </button>
              {adminTilemachosOpen && (
                <ul className="flex flex-col">{unpinned(usersAdminAndTilemachos).map(renderStaffUserRow)}</ul>
              )}
        </div>
          )}

        {/* Past contacts: retired characters, history only */}
        {usersPast.length > 0 && (
          <div className="mb-6">
            <button type="button" onClick={() => setPastOpen(!pastOpen)} aria-expanded={pastOpen} className="w-full px-4 text-[10px] text-on-surface-variant/50 mb-2 font-bold tracking-widest flex items-center gap-1 hover:text-on-surface transition-colors">
              <span className="material-symbols-outlined text-[14px] transition-transform" style={{ transform: pastOpen ? 'rotate(180deg)' : 'none' }}>expand_more</span>
              PAST CONTACTS ({usersPast.length})
            </button>
            {pastOpen && (
              <ul className="flex flex-col">{unpinned(usersPast).map(renderPastUserRow)}</ul>
            )}
          </div>
        )}

        {/* NPCs */}
        <div className="mb-6">
          <div className="px-4 text-[10px] text-on-surface-variant/50 mb-2 font-bold tracking-widest flex items-center justify-between">
            ASSETS (NPCs)
          </div>
          <ul className="flex flex-col">{unpinned(filteredNpcs).map(renderNpcRow)}</ul>
        </div>

    </div>

        {/* Footer */ }
  <div className="p-4 border-t border-outline-variant/50 flex flex-col gap-2 shrink-0">
    <div className={`flex items-center gap-3 p-1 ${connected ? 'text-on-surface-variant' : 'text-amber-400'}`}>
      <span className="material-symbols-outlined text-[16px]">{connected ? 'wifi_tethering' : 'wifi_tethering_off'}</span>
      <span className="text-[11px] font-bold tracking-widest uppercase">{connected ? 'Signal: Strong' : 'Signal: Lost'}</span>
    </div>
    <button type="button" onClick={() => setNotifPanelOpen(true)} title="Notification settings" className={`flex items-center gap-3 ${notifOn ? 'text-green-500' : 'text-on-surface-variant'} cursor-pointer p-1 rounded hover:bg-surface-variant/10 transition-colors text-left bg-transparent border-0`}>
      <span className="material-symbols-outlined text-[16px]">{notifOn ? 'notifications_active' : 'notifications_off'}</span>
      <span className="text-[11px] font-bold tracking-widest uppercase">Notifs: {notifOn ? 'On' : 'Off'}</span>
    </button>
    <NotificationSettings open={notifPanelOpen} onClose={() => setNotifPanelOpen(false)} onChange={(st) => setNotifOn(!!st.chat)} />
    {isAdmin && (
      <div onClick={() => setPendingOpen(true)} className={`flex items-center gap-3 ${pendingQueue.length > 0 ? 'text-amber-400' : 'text-on-surface-variant'} cursor-pointer p-1 rounded hover:bg-surface-variant/10 transition-colors`}>
        <span className="material-symbols-outlined text-[16px]">schedule_send</span>
        <span className="text-[11px] font-bold tracking-widest uppercase">Pending: {pendingQueue.length}</span>
      </div>
    )}
  </div>
      </motion.aside >

    {/* Pending (Queued NPC Messages) Panel */ }
  {
    pendingOpen && createPortal(
      <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4" onClick={() => setPendingOpen(false)}>
        <div className="chat-overlay-surface border border-outline-variant rounded-lg w-full max-w-lg max-h-[80vh] flex flex-col shadow-[0_0_20px_rgba(245,158,11,0.2)]" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between p-4 border-b border-outline-variant/50 shrink-0">
            <h3 className="text-lg font-headline-md text-amber-400 tracking-tight flex items-center gap-2">
              <span className="material-symbols-outlined">schedule_send</span> Pending NPC Messages
            </h3>
            <button onClick={() => setPendingOpen(false)} className="text-on-surface-variant hover:text-error"><span className="material-symbols-outlined">close</span></button>
          </div>
          {nextOpening && (
            <div className="px-4 py-2 text-[11px] font-system-code text-on-surface-variant/70 border-b border-outline-variant/30">
              Auto-sends when SchreckNet reopens: {nextOpening.formatted}
            </div>
          )}
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-2 custom-scrollbar">
            {pendingLoading && pendingQueue.length === 0 && <div className="text-on-surface-variant text-sm text-center py-6">Loading...</div>}
            {!pendingLoading && pendingQueue.length === 0 && <div className="text-on-surface-variant text-sm text-center py-6">Nothing queued.</div>}
            {pendingQueue.map(m => (
              <div key={m.id} className="bg-surface-container-highest border border-outline-variant/30 rounded p-3 flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-primary truncate">{m.npc_name} <span className="text-on-surface-variant font-normal"><span className="material-symbols-outlined text-[16px] align-middle">arrow_forward</span> {m.char_name || m.user_display_name}</span></span>
                  <button onClick={() => cancelPendingMessage(m.id)} className="text-[10px] bg-error-container/20 text-error border border-error/30 px-2 py-1 rounded hover:bg-error/20 transition-colors shrink-0">Cancel</button>
                </div>
                <p className="text-sm text-on-surface break-words">{m.body || (m.attachment_id ? <span className="inline-flex items-center gap-1 italic opacity-80"><span className="material-symbols-outlined text-[16px]">image</span> Attachment</span> : '')}</p>
                <span className="text-[10px] text-on-surface-variant/50 font-system-code">{formatTime(m.created_at)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>,
      document.body
    )
  }

  {/* Main Content (Canvas) */ }
  <motion.main
    className={styles.chatWindow}
    style={selectedContact && activeTheme ? { background: activeTheme.bg } : undefined}
    initial={{ opacity: 0, scale: 0.98 }}
    animate={{ opacity: 1, scale: 1 }}
    transition={{ type: 'spring', stiffness: 300, damping: 25, delay: 0.1 }}
  >
    {selectedContact ? (
      <>
        {/* Chat Header */}
        <header className={styles.chatHeader} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: '0 16px', height: '64px' }}>
          <div className="flex items-center gap-3 md:gap-4 min-w-0">
            {/* Mobile Back */}
            <button className="-ml-2 w-11 h-11 flex items-center justify-center md:hidden text-on-surface-variant hover:text-primary transition-colors focus:outline-none shrink-0" onClick={closeChat} aria-label="Back to contacts">
              <span className="material-symbols-outlined text-[24px]">arrow_back</span>
            </button>
            <button type="button" onClick={openDetails} aria-label="Conversation details" className="flex items-center gap-3 md:gap-4 min-w-0 text-left">
              <div className="relative shrink-0">
                <div className="w-10 h-10 rounded-sm bg-surface-container-highest overflow-hidden border border-outline-variant/50 flex items-center justify-center">
                  {selectedContact.type === 'user' ? (
                    <Avatar userId={selectedContact.id} hasAvatar={selectedContact.has_avatar} avatarUrl={selectedContact.avatar_url_thumb || selectedContact.avatar_url} size="100%" style={{ width: '100%', height: '100%', borderRadius: 0 }} imgClassName="opacity-80" fallback={localSymlogo(selectedContact.clan) || '/img/ATT-logo(1).webp'} />
                  ) : selectedContact.type === 'npc' ? (
                    <Avatar npcId={selectedContact.id} hasAvatar={selectedContact.has_avatar} avatarUrl={selectedContact.avatar_url_thumb || selectedContact.avatar_url} size="100%" style={{ width: '100%', height: '100%', borderRadius: 0 }} imgClassName="opacity-80" fallback={localSymlogo(selectedContact.clan) || '/img/ATT-logo(1).webp'} />
                  ) : (
                    <GroupIconGlyph icon={selectedContact.icon} size={28} />
                  )}
                </div>
                <OnlineDot online={headerOnline} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="font-headline-md text-[16px] md:text-[18px] font-semibold text-on-surface m-0 leading-tight truncate">{headerLabel}</h2>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] md:text-[12px] font-system-code mt-0.5 min-w-0 text-on-surface-variant/70">
                  <StatusLine titles={headerStanding.titles} status={headerStanding.court_status} />
                  {(headerStanding.titles.length > 0 || headerStanding.court_status > 0) && headerStatus && <span aria-hidden="true">{'\u00b7'}</span>}
                  <span className={`truncate ${headerOnline ? 'text-green-500' : ''}`}>{headerStatus}</span>
                </div>
              </div>
            </button>
          </div>
          <div className="flex items-center gap-2 md:gap-4 text-on-surface-variant/70 shrink-0">
            {isAdmin && selectedContact.type === 'npc' && selectedPlayerId && (
              <button
                type="button"
                onClick={() => handleMarkNpcUnread()}
                title="Mark conversation unread for other Storytellers"
                className="hover:text-primary transition-colors flex items-center justify-center gap-1 border border-outline-variant/50 h-10 min-w-10 px-2 rounded text-[10px] md:text-xs font-system-code uppercase tracking-widest bg-surface-container-low hover:bg-surface-variant/50 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">mark_chat_unread</span>
                <span className="hidden sm:inline">Mark Unread</span>
              </button>
            )}
            {/* Group manage/leave, search, media and theme live in the details panel. */}
            <button type="button" onClick={openDetails} aria-label="Conversation details" title="Details" className="w-10 h-10 flex items-center justify-center rounded hover:text-primary hover:bg-surface-variant/40 transition-colors">
              <span className="material-symbols-outlined text-[22px]">info</span>
            </button>
          </div>
        </header>

        {/* Admin Roster Banner for NPCs */}
        {isAdmin && selectedContact.type === 'npc' && (
          <div className="bg-surface-container border-b border-surface-container-highest p-2 z-10 shrink-0">
            <div className="flex flex-col md:flex-row gap-2 justify-between items-start md:items-center mb-2">
              <div className="flex bg-surface-dim rounded border border-outline-variant/50 overflow-hidden text-xs font-system-code">
                <button className={`px-3 py-1 ${adminPlayerTab === 'recent' ? 'bg-primary/20 text-primary font-bold' : 'text-on-surface-variant hover:bg-surface-variant/30'}`} onClick={() => setAdminPlayerTab('recent')}>Recent</button>
                <button className={`px-3 py-1 ${adminPlayerTab === 'all' ? 'bg-primary/20 text-primary font-bold' : 'text-on-surface-variant hover:bg-surface-variant/30'}`} onClick={() => setAdminPlayerTab('all')}>All</button>
              </div>
              {adminPlayerTab === 'all' && (
                <input className="bg-surface-dim border border-outline-variant/50 rounded px-2 py-1 text-base md:text-xs text-on-surface focus:border-primary w-full md:w-auto" placeholder="Search Kindred…" value={adminPlayerFilter} onChange={(e) => setAdminPlayerFilter(e.target.value)} />
              )}
              <div className="text-xs font-system-code flex items-center gap-2">
                {selectedPlayerId ? (
                  <>
                    <span className="text-on-surface-variant">To:</span>
                    <b className="text-primary">{users.find(u => u.id === selectedPlayerId)?.char_name || 'Unknown'}</b>
                    <button className="text-[10px] bg-outline-variant/30 px-1.5 py-0.5 rounded hover:bg-outline-variant/50 transition-colors cursor-pointer" onClick={() => setSelectedPlayerId(null)}>Clear</button>
                  </>
                ) : (
                  <span className="text-error text-[10px] uppercase tracking-widest flex items-center gap-1"><span className="material-symbols-outlined text-[14px]">warning</span> Select a Kindred</span>
                )}
              </div>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1 custom-scrollbar">
              {(adminPlayerTab === 'recent' ? adminRecentPlayers : adminAllPlayersFiltered).map(u => (
                <button key={`sel-${u.id}`} onClick={() => selectAdminTarget(u.id)} className={`flex items-center gap-2 px-3 py-1.5 rounded border shrink-0 transition-colors ${selectedPlayerId === u.id ? 'bg-primary/10 border-primary text-primary' : 'bg-surface-container-highest border-outline-variant/30 text-on-surface-variant hover:border-outline-variant'}`}>
                  {isUserOnline(u.id) && <span title="Online" className="w-2 h-2 rounded-full bg-green-500 shrink-0" />}
                  <span className="text-xs truncate max-w-[100px]">{u.char_name || u.display_name}</span>
                  <UnreadCount count={u.unread_count} />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* System Warning (Offline / No Char) */}
        {!commsEnabled ? (
          <div className="w-full bg-error-container/20 border-b border-error/50 p-2 text-center flex items-center justify-center gap-2 z-10 shrink-0">
            <span className="material-symbols-outlined text-error text-sm">warning</span>
            <span className="font-system-code text-[11px] md:text-sm text-error tracking-widest uppercase font-bold">
              {nextOpening
                ? `SCHRECKNET OFFLINE : OPENS AGAIN ${nextOpening.day.toUpperCase()} AT ${nextOpening.time} (${nextOpening.date})`
                : 'SCHRECKNET PROTOCOL OFFLINE'}
            </span>
          </div>
        ) : !isCharActive ? (
          <div className="w-full bg-error-container/20 border-b border-error/50 p-2 text-center flex items-center justify-center gap-2 z-10 shrink-0">
            <span className="material-symbols-outlined text-error text-sm">hourglass_empty</span>
            <span className="font-system-code text-[11px] md:text-sm text-error tracking-widest uppercase font-bold">Awaiting ST Approval</span>
          </div>
        ) : null}

        {/* Drafts written while SchreckNet was closed */}
        {draftTarget && (
          <DraftsDrawer
            drafts={commsDrafts.drafts}
            open={draftsOpen}
            onOpenChange={setDraftsOpen}
            commsEnabled={canSend}
            nextOpening={nextOpening}
            network="SchreckNet"
            barId="chat"
            editingId={editingDraft?.id}
            onSend={sendDraft}
            onSent={sentDraft}
            onDelete={deleteDraft}
            onEdit={editDraft}
          />
        )}

        {/* Pinned Messages Header Banner */}
        {pinnedList.items.length > 0 && (
          <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-2 bg-surface-container-high/90 border-b border-outline-variant/40 backdrop-blur z-10 shadow-sm">
            <button
              type="button"
              onClick={() => {
                const target = pinnedList.items[0];
                if (target) {
                  scrollToMessage(target.id);
                  setFlashMsgId(target.id);
                  setTimeout(() => setFlashMsgId(null), 2000);
                }
              }}
              className="flex items-center gap-2.5 min-w-0 text-left flex-1 hover:opacity-90 transition-opacity"
              title="Jump to this pinned message"
            >
              <span className="material-symbols-outlined text-[18px] text-primary shrink-0">push_pin</span>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-system-code font-bold text-primary tracking-wide flex items-center gap-2">
                  <span>Pinned message{pinnedList.items.length > 1 ? ` (1 of ${pinnedList.items.length})` : ''}</span>
                  <span className="text-[10px] text-on-surface-variant/70 font-normal">Click to jump</span>
                </div>
                <div className="text-[12px] text-on-surface truncate">
                  {pinnedList.items[0].body || (pinnedList.items[0].attachment_id ? 'Attached Media' : 'Pinned message')}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={openDetails}
              className="text-[11px] font-system-code text-on-surface-variant hover:text-primary transition-colors shrink-0 px-2 py-1 rounded bg-surface-variant/30"
              title="View all pinned messages in Details"
            >
              View all
            </button>
          </div>
        )}

        {/* Catch-up banner: AI summary of what I missed + jump to messages that mention me */}
        {catchUp?.key === threadKey && (catchUp.count >= SUMMARY_MIN_UNREAD || unreadMentions.length > 0) && (
          <div className="shrink-0 px-4 py-2 bg-surface-container-high/90 border-b border-outline-variant/40 backdrop-blur z-10 shadow-sm">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-system-code text-on-surface-variant flex-1 min-w-0 basis-[calc(100%-3rem)] sm:basis-0">
                {catchUp.count} unread since you were last here
              </span>
              <button
                type="button"
                onClick={() => setCatchUp(null)}
                className="sm:order-last text-on-surface-variant hover:text-primary transition-colors p-1.5"
                aria-label="Dismiss"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
              {unreadMentions.length > 0 && (
                <button
                  type="button"
                  onClick={jumpToMention}
                  className="flex items-center gap-1 text-[11px] font-system-code text-primary px-2.5 py-1.5 rounded bg-surface-variant/30 hover:bg-surface-variant/60 transition-colors"
                  title="Jump to the message that mentions you"
                >
                  <span className="material-symbols-outlined text-[16px]">alternate_email</span>
                  Jump to mention{unreadMentions.length > 1 ? ` (${(catchUp.mentionIdx % unreadMentions.length) + 1} of ${unreadMentions.length})` : ''}
                </button>
              )}
              {catchUp.count >= SUMMARY_MIN_UNREAD && !catchUp.summary && (
                <button
                  type="button"
                  onClick={summarizeUnread}
                  disabled={catchUp.loading}
                  className="flex items-center gap-1 text-[11px] font-system-code text-primary px-2.5 py-1.5 rounded bg-surface-variant/30 hover:bg-surface-variant/60 transition-colors disabled:opacity-60"
                >
                  <span className={`material-symbols-outlined text-[16px]${catchUp.loading ? ' animate-spin' : ''}`}>{catchUp.loading ? 'progress_activity' : 'auto_awesome'}</span>
                  {catchUp.loading ? 'Summarizing...' : 'AI Summarize'}
                </button>
              )}
            </div>
            {catchUp.summary && (
              <div className="mt-2 max-h-32 sm:max-h-48 overflow-y-auto custom-scrollbar text-[12px] text-on-surface whitespace-pre-wrap break-words">
                {catchUp.summary}
                <p className="mt-1 mb-0 text-[10px] text-on-surface-variant/60">AI-generated summary. Check the messages for details.</p>
              </div>
            )}
          </div>
        )}

        {/* Chat History Area */}
        <div className={`${styles.messageList} custom-scrollbar`} ref={messagesListRef} onScroll={handleListScroll}>
          <div className="text-center text-[10px] md:text-[12px] font-system-code text-on-surface-variant/40 my-2 min-h-[20px]">
            {loadingOlder ? 'Decrypting older transmissions...'
              : hasMore ? (
                <button type="button" onClick={loadOlder} className="text-primary/80 hover:text-primary px-3 py-2">Load older messages</button>
              ) : messages.length ? '[ START OF ENCRYPTED CHANNEL ]' : '[ CHANNEL OPEN : NO TRANSMISSIONS YET ]'}
          </div>

          {grouped.map(item => {
            if (item.type === 'day') return (
              <div key={item.id} className="flex items-center justify-center w-full my-4 opacity-50">
                <div className="h-px bg-outline-variant/50 flex-1"></div>
                <span className="font-system-code text-[10px] text-on-surface-variant px-4 bg-transparent">{item.day.toUpperCase()}</span>
                <div className="h-px bg-outline-variant/50 flex-1"></div>
              </div>
            );

            if (item.type === 'system') return (
              <div key={item.id} className="w-full text-center text-[11px] md:text-[12px] font-system-code text-on-surface-variant/60 my-2 px-4">
                {renderMessageBody(item.body)}
              </div>
            );

            const { mine, canEditDelete, canEdit, canReply, canForward } = messagePerms(item);
            const isGroupNotMine = selectedContact.type === 'group' && !mine;
            // Hold-to-grow emoji: shown bare and big, without the bubble.
            const bigEmoji = !!item.emoji_size && !!item.body && !item.attachment_id;

            return (
              <SwipeRow
                key={item.id}
                id={`chat-msg-${item.id}`}
                enabled={isMobile && canReply}
                onReply={() => startReply(item)}
                onSwipeStart={handleBubblePointerCancel}
                className={`flex gap-2 md:gap-3 max-w-[90%] md:max-w-[85%] ${mine ? 'self-end flex-row-reverse group' : 'self-start group'}`}
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 400, damping: 25 }}
              >
                {/* Avatar */}
                {!mine ? (
                  <div className="w-6 h-6 md:w-8 md:h-8 rounded-full bg-surface-container-high border border-outline-variant flex-shrink-0 flex items-center justify-center overflow-hidden blood-glow opacity-80 mt-auto md:mt-0">
                    {(() => {
                      if (selectedContact.type === 'group') {
                        const sender = currentGroupMembers.find(m => m.id === item.sender_id) || users.find(u => u.id === item.sender_id);
                        return <Avatar userId={item.sender_id} hasAvatar={sender?.has_avatar} avatarUrl={sender?.avatar_url_thumb || sender?.avatar_url} size="100%" style={{ width: '100%', height: '100%', borderRadius: 0 }} imgClassName="" fallback={localSymlogo(item.sender_clan || sender?.clan) || '/img/ATT-logo(1).webp'} />;
                      } else if (item.sender_id === 'npc') {
                        return <Avatar npcId={selectedContact.id} hasAvatar={selectedContact.has_avatar} avatarUrl={selectedContact.avatar_url_thumb || selectedContact.avatar_url} size="100%" style={{ width: '100%', height: '100%', borderRadius: 0 }} imgClassName="" fallback={localSymlogo(selectedContact.clan) || '/img/ATT-logo(1).webp'} />;
                      } else {
                        const sender = (selectedContact.type === 'user' && selectedContact.id === item.sender_id) ? selectedContact : users.find(u => u.id === item.sender_id);
                        return <Avatar userId={item.sender_id} hasAvatar={sender?.has_avatar} avatarUrl={sender?.avatar_url_thumb || sender?.avatar_url} size="100%" style={{ width: '100%', height: '100%', borderRadius: 0 }} imgClassName="" fallback={localSymlogo(selectedContact.clan) || '/img/ATT-logo(1).webp'} />;
                      }
                    })()}
                  </div>
                ) : (
                  <div className="hidden md:flex w-8 h-8 rounded-full opacity-0 shrink-0"></div>
                )}

                {/* Bubble Container */}
                <div className={`flex flex-col gap-1 min-w-0 ${mine ? 'items-end' : 'items-start'}`}>

                  {/* Sender Name for Groups */}
                  {isGroupNotMine && (
                    <div className="text-[11px] md:text-[12px] font-bold font-system-code ml-1" style={{ color: '#fff' }}>
                      {item.sender_name}
                    </div>
                  )}

                  {editingMsgId === item.id ? (
                    <div className="bg-surface-container-high p-3 rounded-lg border border-primary/50 shadow-[0_0_15px_rgba(255,179,174,0.1)] w-full max-w-sm">
                      <textarea value={editBody} onChange={e => setEditBody(e.target.value)} className="w-full bg-surface-dim border border-outline-variant rounded p-2 text-on-surface text-base md:text-sm focus:border-primary focus:ring-0 resize-none font-system-code" rows={3} />
                      <div className="flex justify-end gap-2 mt-2">
                        <button onClick={() => setEditingMsgId(null)} className="text-xs text-on-surface-variant hover:text-on-surface px-2 py-1">Cancel</button>
                        <button onClick={submitEditMessage} className="text-xs bg-primary text-on-primary px-3 py-1 rounded font-bold hover:bg-primary-container">Save</button>
                      </div>
                    </div>
                  ) : (
                    <div
                      onClick={() => handleBubbleTap(item.id)}
                      onPointerDown={(e) => handleBubblePointerDown(e, item)}
                      onPointerUp={handleBubblePointerCancel}
                      onPointerLeave={handleBubblePointerCancel}
                      onPointerCancel={handleBubblePointerCancel}
                      onContextMenu={(e) => e.preventDefault()}
                      style={mine && bubbleTheme && !bigEmoji ? bubbleTheme : undefined}
                      className={bigEmoji
                        ? `relative w-fit max-w-full select-none leading-none rounded ${flashMsgId === item.id ? 'ring-2 ring-primary' : ''}`
                        : `relative chat-glass p-2 md:p-3 w-fit max-w-full shadow-[0_4px_12px_rgba(0,0,0,0.5)] select-none transition-shadow duration-300 ${flashMsgId === item.id ? 'ring-2 ring-primary' : ''} ${mine ? 'text-white rounded-l-lg rounded-br-lg bubble-right border-l border-t border-b border-[#b01423]' : 'bg-surface-container-high border-r border-t border-b border-outline-variant/30 text-on-surface rounded-r-lg rounded-bl-lg bubble-left'}`}
                    >

                      {/* Pinned indicator on the message itself */}
                      {item.is_pinned && (
                        <div className={`flex items-center gap-1 text-[10px] font-system-code font-bold mb-1 ${mine ? 'text-white/90 justify-end' : 'text-primary'}`}>
                          <span className="material-symbols-outlined text-[13px]">push_pin</span>
                          <span>Pinned</span>
                        </div>
                      )}

                      {/* Forwarded copy: its original author, named by the server */}
                      {item.forwarded_from && (
                        <span className={`flex items-center gap-1 mb-1 text-[11px] italic ${mine ? 'text-white/75' : 'text-on-surface-variant'}`}>
                          <span className="material-symbols-outlined text-[14px] not-italic" aria-hidden="true">forward</span>
                          Forwarded from {item.forwarded_from}
                        </span>
                      )}

                      {/* Quoted message this one replies to */}
                      {item.reply && (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); if (!item.reply.missing) scrollToMessage(item.reply.id); }}
                          onPointerDown={(e) => e.stopPropagation()}
                          title={item.reply.missing ? undefined : 'Jump to the original message'}
                          className={`block w-full text-left mb-2 px-2 py-1 rounded border-l-2 text-[12px] md:text-[13px] leading-snug ${mine ? 'bg-black/25 border-white/60' : 'bg-surface-container-highest/80 border-primary'} ${item.reply.missing ? 'cursor-default' : 'cursor-pointer hover:brightness-125'}`}
                        >
                          <span className={`block text-[10px] font-bold font-system-code truncate ${mine ? 'text-white/80' : 'text-primary'}`}>{replyAuthor(item.reply)}</span>
                          <span className="line-clamp-2 break-words opacity-90">{replySnippet(item.reply)}</span>
                        </button>
                      )}

                      {/* Attachment */}
                      {item.attachment_id && (
                        <div className="mb-2 relative rounded overflow-hidden border border-outline-variant/50 bg-black/50 group/img cursor-pointer w-fit max-w-full">
                          <ChatMedia attachmentId={item.attachment_id} />
                          <div className="absolute inset-0 bg-blood-accent/10 pointer-events-none mix-blend-overlay"></div>
                        </div>
                      )}

                      {/* Body */}
                      {item.body && (bigEmoji ? (
                        <span className="block py-1" style={{ fontSize: EMOJI_PX[item.emoji_size] }}>
                          <ReactionGlyph value={item.body} size={EMOJI_PX[item.emoji_size]} />
                        </span>
                      ) : (
                        <p className="text-[14px] md:text-[15px] leading-relaxed whitespace-pre-wrap break-words">{renderMessageBody(item.body, groupMention)}</p>
                      ))}
                    </div>
                  )}

                  {/* Reactions */}
                  {!String(item.id).startsWith('temp_') && (reactionsByMsgId[item.id]?.length > 0 || reactionPickerFor === item.id) && (
                    <div className={`flex items-center gap-1 flex-wrap ${mine ? 'justify-end' : 'justify-start'}`}>
                      {(reactionsByMsgId[item.id] || []).map(r => {
                        const isReactedByMe = (r.users || []).includes(currentUser?.id);
                        const reactorNames = (r.reactors || []).map(u => u.name).filter(Boolean);
                        const tooltip = reactorNames.length > 0
                          ? `${reactorNames.join(', ')}: ${r.emoji}`
                          : (isReactedByMe ? 'Remove your reaction' : 'React');
                        return (
                          <button
                            key={r.emoji}
                            type="button"
                            onPointerDown={() => handlePillPointerDown(item, r.emoji)}
                            onPointerUp={() => handlePillPointerUp(item, r.emoji)}
                            onPointerLeave={handlePillPointerCancel}
                            onPointerCancel={handlePillPointerCancel}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              setSelectedReactionTab(r.emoji);
                              setViewingReactionsMsg(item);
                            }}
                            title={tooltip}
                            className={`text-[12px] md:text-[11px] leading-none px-2 py-1 md:px-1.5 md:py-0.5 rounded-full border transition-colors flex items-center gap-1 cursor-pointer select-none ${isReactedByMe ? 'bg-primary/20 border-primary text-primary' : 'bg-surface-container-highest border-outline-variant/40 text-on-surface-variant hover:border-primary/50'}`}
                          >
                            <ReactionGlyph value={r.emoji} size={12} />
                            <span className="font-system-code">{r.count}</span>
                          </button>
                        );
                      })}
                      {reactionPickerFor === item.id && (
                        <div data-reaction-ui="true" className="flex items-center gap-1 bg-surface-container-highest border border-outline-variant/40 rounded-full px-1.5 py-0.5 shadow-lg">
                          {QUICK_REACTIONS.map(e => (
                            <button
                              key={e}
                              type="button"
                              onClick={() => toggleReaction(item.id, e)}
                              className="text-[14px] leading-none hover:scale-125 transition-transform"
                            >
                              <ReactionGlyph value={e} size={15} />
                            </button>
                          ))}
                          <div className="w-px h-3.5 bg-outline-variant/40 mx-0.5" />
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setFullReactionPickerFor(item.id);
                            }}
                            className="text-on-surface-variant hover:text-primary transition-colors flex items-center justify-center p-0.5 rounded-full hover:bg-white/10"
                            title="More reactions"
                            aria-label="More reactions"
                          >
                            <span className="material-symbols-outlined text-[15px] leading-none">add_reaction</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Meta Line (Time, Status, Actions) */}
                  <div className={`flex items-center gap-2 mt-0.5 ${mine ? 'mr-1 flex-row-reverse' : 'ml-1'}`}>
                    <span className="font-system-code text-[9px] md:text-[10px] text-on-surface-variant/60">{formatTime(item.created_at)}</span>

                    {!!item.edited && <span className="font-system-code text-[9px] text-on-surface-variant/40">(edited)</span>}

                    {item.status === 'queued' && (
                      <span className="font-system-code text-[9px] text-amber-400 uppercase tracking-widest flex items-center gap-0.5">
                        <span className="material-symbols-outlined text-[11px]">schedule_send</span> Pending
                      </span>
                    )}

                    {mine && (
                      <span className="text-[12px] md:text-[14px] text-primary flex items-center">
                        <StatusIcon msg={item} />
                      </span>
                    )}

                    {/* Action Buttons (Hover) */}
                    <div className="hidden md:flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      {canReply && (
                        <button type="button" onClick={() => startReply(item)} className="text-[10px] text-on-surface-variant hover:text-primary transition-colors">Reply</button>
                      )}
                      {canForward && (
                        <button type="button" onClick={() => setForwardingMsg(item)} className="text-[10px] text-on-surface-variant hover:text-primary transition-colors">Forward</button>
                      )}
                      {!String(item.id).startsWith('temp_') && (
                        <button
                          type="button"
                          onClick={() => togglePinMessage(item)}
                          title={item.is_pinned ? 'Unpin message' : 'Pin message'}
                          className={`text-[10px] transition-colors flex items-center gap-0.5 ${item.is_pinned ? 'text-primary' : 'text-on-surface-variant hover:text-primary'}`}
                        >
                          <span className="material-symbols-outlined text-[11px]">{item.is_pinned ? 'keep_off' : 'push_pin'}</span>
                          {item.is_pinned ? 'Unpin' : 'Pin'}
                        </button>
                      )}
                      {!String(item.id).startsWith('temp_') && item.type !== 'system' && (
                        <button
                          type="button"
                          onClick={() => toggleSaved(item)}
                          title={isSavedMsg(item) ? 'Remove from saved' : 'Save message (only you see it)'}
                          className={`text-[10px] transition-colors flex items-center gap-0.5 ${isSavedMsg(item) ? 'text-primary' : 'text-on-surface-variant hover:text-primary'}`}
                        >
                          <span className="material-symbols-outlined text-[11px]">{isSavedMsg(item) ? 'bookmark_remove' : 'bookmark_add'}</span>
                          {isSavedMsg(item) ? 'Saved' : 'Save'}
                        </button>
                      )}
                      {!String(item.id).startsWith('temp_') && (
                        <button
                          type="button"
                          data-reaction-ui="true"
                          onClick={() => setReactionPickerFor(p => p === item.id ? null : item.id)}
                          title="React"
                          className="text-[10px] text-on-surface-variant hover:text-primary transition-colors"
                        >
                          React
                        </button>
                      )}
                      {item.body && (
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(item.body)}
                          title="Copy text"
                          className="text-[10px] text-on-surface-variant hover:text-primary transition-colors"
                        >
                          Copy
                        </button>
                      )}
                      {!String(item.id).startsWith('temp_') && reactionsByMsgId[item.id]?.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedReactionTab('all');
                            setViewingReactionsMsg(item);
                          }}
                          title="Reactions"
                          className="text-[10px] text-on-surface-variant hover:text-primary transition-colors"
                        >
                          Reactions
                        </button>
                      )}
                      {canEditDelete && !editingMsgId && (
                        <>
                          {canEdit && (
                            <button type="button" onClick={() => { setEditingMsgId(item.id); setEditBody(item.body); }} className="text-[10px] text-on-surface-variant hover:text-primary transition-colors">Edit</button>
                          )}
                          <button type="button" onClick={() => handleDeleteMessage(item.id)} className="text-[10px] text-on-surface-variant hover:text-error transition-colors">Del</button>
                        </>
                      )}
                      {!mine && isAdmin && selectedContact?.type === 'npc' && !String(item.id).startsWith('temp_') && (
                        <button
                          type="button"
                          onClick={() => handleMarkNpcUnread(item.id)}
                          title="Mark unread from this message"
                          className="text-[10px] text-on-surface-variant hover:text-primary transition-colors flex items-center gap-0.5 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[11px]">mark_chat_unread</span>
                          Unread
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Quick action buttons beside the bubble (desktop; mobile swipes or holds instead) */}
                <div className="hidden md:flex items-center gap-0.5 self-center shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                  {canReply && (
                    <button
                      type="button"
                      onClick={() => startReply(item)}
                      title="Reply"
                      aria-label="Reply to this message"
                      className="w-8 h-8 flex items-center justify-center rounded-full text-on-surface-variant hover:text-primary hover:bg-surface-variant/40 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[20px]">reply</span>
                    </button>
                  )}
                  {canForward && (
                    <button
                      type="button"
                      onClick={() => setForwardingMsg(item)}
                      title="Forward"
                      aria-label="Forward this message"
                      className="w-8 h-8 flex items-center justify-center rounded-full text-on-surface-variant hover:text-primary hover:bg-surface-variant/40 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[20px]">forward</span>
                    </button>
                  )}
                  {!String(item.id).startsWith('temp_') && (
                    <button
                      type="button"
                      onClick={() => togglePinMessage(item)}
                      title={item.is_pinned ? 'Unpin message' : 'Pin message'}
                      aria-label={item.is_pinned ? 'Unpin this message' : 'Pin this message'}
                      className={`w-8 h-8 flex items-center justify-center rounded-full transition-colors ${item.is_pinned ? 'text-primary bg-primary/10' : 'text-on-surface-variant hover:text-primary hover:bg-surface-variant/40'}`}
                    >
                      <span className="material-symbols-outlined text-[18px]">{item.is_pinned ? 'keep_off' : 'push_pin'}</span>
                    </button>
                  )}
                  {!String(item.id).startsWith('temp_') && item.type !== 'system' && (
                    <button
                      type="button"
                      onClick={() => toggleSaved(item)}
                      title={isSavedMsg(item) ? 'Remove from saved' : 'Save message (only you see it)'}
                      aria-label={isSavedMsg(item) ? 'Remove this message from saved' : 'Save this message'}
                      className={`w-8 h-8 flex items-center justify-center rounded-full transition-colors ${isSavedMsg(item) ? 'text-primary' : 'text-on-surface-variant hover:text-primary hover:bg-surface-variant/40'}`}
                    >
                      <span className="material-symbols-outlined text-[18px]">{isSavedMsg(item) ? 'bookmark_remove' : 'bookmark_add'}</span>
                    </button>
                  )}
                  {item.body && (
                    <button
                      type="button"
                      onClick={() => handleCopyMessage(item.body)}
                      title="Copy text"
                      aria-label="Copy text"
                      className="w-8 h-8 flex items-center justify-center rounded-full text-on-surface-variant hover:text-primary hover:bg-surface-variant/40 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px]">content_copy</span>
                    </button>
                  )}
                </div>
              </SwipeRow>
            );
          })}

          {/* Invisible element to scroll to */}
          <div ref={messagesEndRef} className="h-4"></div>
        </div>

        {showScrollBtn && (
          <button
            type="button"
            className="absolute bottom-24 right-6 w-10 h-10 rounded-full bg-surface-container-highest border border-outline-variant text-primary shadow-[0_0_15px_rgba(0,0,0,0.8)] flex items-center justify-center z-20 hover:bg-surface-variant transition-colors"
            onClick={() => {
              userScrollingRef.current = false;
              scrollToBottom(true);
            }}
          >
            <span className="material-symbols-outlined">arrow_downward</span>
          </button>
        )}

          {/* Bottom Input Area. A retired, out of play, or administrative contact thread is history only. */ }
            {(selectedContact?.type === 'user' && (blockedByMe(selectedContact) || blockedMe(selectedContact) || selectedContact?.is_archived || selectedContact?.is_deceased || selectedContact?.is_left || selectedContact?.is_missing || selectedContact?.is_active === false || isTilemachosUser(selectedContact) || (!isAdmin && isAdminContact(selectedContact)))) ? (
          <div className={`${styles.messageInputForm} relative`} style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
            {blockedByMe(selectedContact) || blockedMe(selectedContact) ? (
              <p className="max-w-4xl mx-auto w-full flex flex-wrap items-center gap-2 text-xs font-system-code text-error/90">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">block</span>
                {blockedByMe(selectedContact) ? (
                  <>
                    You blocked {contactName(selectedContact)}. Neither of you can write until you unblock them.
                    <button type="button" onClick={() => setBlocked(selectedContact, false)} className="ml-1 px-2 py-1 rounded border border-outline-variant text-on-surface hover:border-primary hover:text-primary transition-colors">
                      Unblock
                    </button>
                  </>
                ) : (
                  <>{contactName(selectedContact)} has blocked you. Your old messages remain, but you cannot write to them.</>
                )}
              </p>
            ) : (
            <p className="max-w-4xl mx-auto w-full flex items-center gap-2 text-xs font-system-code text-on-surface-variant/70">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">lock</span>
              {selectedContact.char_name || selectedContact.display_name}
              {selectedContact.is_deceased
                ? ' has passed into Final Death and is no longer on SchreckNet. Only their words remain.'
                : isTilemachosUser(selectedContact)
                  ? ' is an automated system entity and messaging is disabled. Only previous messages remain.'
                  : isAdminContact(selectedContact)
                    ? ' is an administrative channel and direct messaging is disabled. Only previous messages remain.'
                    : ' has gone dark and is no longer on SchreckNet. Only their words remain.'}
            </p>
            )}
          </div>
        ) : (
          <div className={`${styles.messageInputForm} relative`} style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))', flexDirection: 'column', alignItems: 'stretch' }}>
            {/* "<name> is typing", floating just above the composer */}
            <div className="absolute bottom-full left-0 right-0 pointer-events-none px-3 pb-1" aria-live="polite">
              {typingName && (
                <div className="max-w-4xl mx-auto w-full">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full chat-overlay-surface border border-outline-variant/40 text-[11px] font-system-code italic text-on-surface-variant">
                    {typingName} is typing
                    <span aria-hidden="true" className="inline-flex items-end"><span className="chat-typing-dot" /><span className="chat-typing-dot" /><span className="chat-typing-dot" /></span>
                  </span>
                </div>
              )}
            </div>
            {/* Emoji Picker */}
            {showEmojiPicker && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-transparent"
                  onClick={() => setShowEmojiPicker(false)}
                />
                <div className="absolute bottom-[100%] left-1/2 -translate-x-1/2 md:left-auto md:right-4 md:translate-x-0 z-50 mb-2 shadow-[0_0_20px_rgba(0,0,0,0.8)] rounded-lg overflow-hidden border border-outline-variant w-[min(92vw,320px)]">
                  <React.Suspense fallback={
                    <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary, #888)', background: '#111', fontSize: '13px' }}>
                      Loading emojis...
                    </div>
                  }>
                    <EmojiPicker
                      onEmojiClick={onEmojiClick}
                      theme="dark"
                      searchDisabled={false}
                      width="100%"
                      customEmojis={customClanEmojis}
                      categories={EMOJI_PICKER_CATEGORIES}
                    />
                  </React.Suspense>
                </div>
              </>
            )}

            <div className="max-w-4xl mx-auto w-full relative flex flex-col bg-surface-container-lowest border border-outline-variant rounded-md focus-within:border-primary focus-within:shadow-[0_0_8px_rgba(180,15,31,0.2)] transition-all">
              {/* @mention: the group's other members matching what follows '@' */}
              {mentionMatches.length > 0 && (
                <ul role="listbox" aria-label="Mention a member" className="absolute bottom-full left-0 mb-2 w-full max-w-xs chat-overlay-surface border border-outline-variant rounded-lg shadow-[0_0_16px_rgba(0,0,0,0.6)] overflow-hidden z-50 py-1">
                  {mentionMatches.map((m, i) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={i === 0}
                        onMouseDown={e => e.preventDefault()}
                        onClick={() => pickMention(m)}
                        className={`w-full flex items-center gap-2.5 px-3 min-h-[44px] text-left text-[14px] text-on-surface hover:bg-surface-variant/40 ${i === 0 ? 'bg-surface-variant/20' : ''}`}
                      >
                        {localSymlogo(m.clan)
                          ? <img src={localSymlogo(m.clan)} alt="" className="w-5 h-5 shrink-0" style={{ filter: 'brightness(0) invert(1)' }} />
                          : <span className="material-symbols-outlined text-[18px] text-on-surface-variant shrink-0">alternate_email</span>}
                        <span className="truncate">{m.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {replyTo && (
                <div className="flex items-center gap-2 mx-1.5 md:mx-2 mt-1.5 md:mt-2 pl-2 pr-1 py-1.5 rounded bg-surface-container-high border-l-2 border-primary">
                  <span className="material-symbols-outlined text-[18px] text-primary shrink-0">reply</span>
                  <button
                    type="button"
                    onClick={() => scrollToMessage(replyTo.id)}
                    className="flex-1 min-w-0 text-left"
                    title="Jump to the message you're replying to"
                  >
                    <span className="block text-[10px] font-bold font-system-code text-primary truncate">Replying to {replyAuthor(replyTo)}</span>
                    <span className="block text-[12px] text-on-surface-variant truncate">{replySnippet(replyTo)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReplyTo(null)}
                    aria-label="Cancel reply"
                    title="Cancel reply (Esc)"
                    className="w-9 h-9 shrink-0 flex items-center justify-center rounded text-on-surface-variant hover:text-error hover:bg-surface-variant/40 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[18px]">close</span>
                  </button>
                </div>
              )}
              {editingDraft && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 34 }}
                  className="flex items-center gap-2 mx-1.5 md:mx-2 mt-1.5 md:mt-2 pl-2 pr-1 py-1.5 rounded bg-surface-container-high border-l-2 border-amber-400"
                >
                  <span className="material-symbols-outlined text-[18px] text-amber-400 shrink-0">edit_note</span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[10px] font-bold font-system-code text-amber-400 truncate uppercase tracking-wider">Editing draft</span>
                    <span className="block text-[11px] text-on-surface-variant truncate">
                      {draftMode ? 'Save keeps it in the drawer' : 'Send delivers it now, or keep it as a draft'}
                    </span>
                  </span>
                  {!draftMode && (
                    <button
                      type="button"
                      onClick={saveDraft}
                      onMouseDown={(e) => e.preventDefault()}
                      disabled={!newMessage.trim()}
                      className="h-9 px-2.5 shrink-0 flex items-center gap-1 rounded text-[11px] font-system-code uppercase tracking-wider text-amber-300 border border-amber-500/40 hover:bg-amber-500/15 transition-colors disabled:opacity-30"
                    >
                      <span className="material-symbols-outlined text-[16px]">save</span>Keep
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={cancelEditDraft}
                    aria-label="Stop editing the draft"
                    title="Stop editing (Esc): the draft stays as it was"
                    className="w-9 h-9 shrink-0 flex items-center justify-center rounded text-on-surface-variant hover:text-error hover:bg-surface-variant/40 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[18px]">close</span>
                  </button>
                </motion.div>
              )}
              <div className="flex items-end gap-2 p-1.5 md:p-2">

                {/* Attachments & Previews */}
                {/* Backend upload endpoint only accepts image/audio (see handleFileSelect) — video
                    is deliberately left out of the OS picker so it never gets offered just to be
                    rejected. ChatMedia can still render a video attachment if one exists from
                    elsewhere; this only narrows what a user can select here. */}
                <input type="file" ref={fileInputRef} style={{ display: 'none' }} accept="image/*,audio/*" onChange={handleFileSelect} />

                <button type="button" onClick={() => fileInputRef.current?.click()} disabled={!isCharActive || !canSend} aria-label="Attach file" className="w-10 h-10 flex items-center justify-center text-on-surface-variant hover:text-primary transition-colors shrink-0 rounded hover:bg-surface-variant/30 disabled:opacity-30">
                  <span className="material-symbols-outlined text-[22px]">attach_file</span>
                </button>

                <div className="flex-1 flex flex-col min-w-0">
                  {attachment && (
                    <div className="absolute bottom-full left-0 mb-2 p-2 chat-overlay-surface border border-primary/20 rounded shadow-lg flex items-center gap-3 w-full">
                      {attachment.type.startsWith('image/') ? (
                        <img src={previewUrl} alt="Preview" className="h-12 w-12 object-cover rounded" />
                      ) : (
                        <div className="h-12 w-12 bg-surface-dim flex items-center justify-center rounded text-on-surface-variant">
                          <span className="material-symbols-outlined">attach_file</span>
                        </div>
                      )}
                      <div className="flex flex-col gap-1 flex-1 min-w-0">
                        <span className="text-xs truncate text-primary" title={attachment.name}>{attachment.name}</span>
                        <span className="text-[10px] text-on-surface-variant">{(attachment.size / 1024).toFixed(1)} KB</span>
                        {isUploading && (
                          <div className="w-full bg-surface-dim h-1 rounded overflow-hidden">
                            <div className="h-full bg-primary transition-all duration-200" style={{ width: `${uploadProgress}%` }}></div>
                          </div>
                        )}
                      </div>
                      {!isUploading && (
                        <button type="button" onClick={clearAttachment} className="ml-2 text-on-surface-variant hover:text-error p-1 rounded-full transition-colors" title="Remove attachment">
                          <span className="material-symbols-outlined text-sm">close</span>
                        </button>
                      )}
                    </div>
                  )}
                  <textarea
                    ref={textareaRef}
                    value={newMessage}
                    onChange={e => {
                      setNewMessage(e.target.value);
                      emitTyping(e.target.value);
                      trackMention(e.target.value, e.target.selectionStart);
                    }}
                    onKeyDown={handleKeyDown}
                    enterKeyHint={IS_TOUCH ? 'enter' : 'send'}
                    placeholder={showQueueOption ? "SchreckNet offline : send queues it, hold send to deliver now" : draftMode ? (nextOpening ? `SchreckNet offline : write a draft, send it after ${nextOpening.day} ${nextOpening.time}` : 'SchreckNet offline : write a draft, send it later') : !canSend ? (nextOpening ? `SchreckNet offline : Opens again ${nextOpening.day} at ${nextOpening.time}` : "System Offline...") : (!isCharActive ? "Waiting for ST approval..." : "Transmit response...")}
                    className="w-full bg-transparent border-none text-on-surface font-system-code text-[16px] md:text-[14px] placeholder-on-surface-variant/40 focus:ring-0 resize-none py-2 px-1 max-h-32 custom-scrollbar break-words"
                    rows={1}
                    style={{ minHeight: '40px' }}
                    disabled={!(canSend || draftMode) || !isCharActive || (isAdmin && selectedContact?.type === 'npc' && !selectedPlayerId)}
                  />
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowEmojiPicker(val => !val)}
                    disabled={!isCharActive || !(canSend || draftMode)}
                    className={`w-10 h-10 items-center justify-center transition-colors rounded hover:bg-surface-variant/30 flex disabled:opacity-30 ${showEmojiPicker ? 'text-primary bg-surface-variant/40' : 'text-on-surface-variant hover:text-primary'}`}
                    title="Add emoji"
                    aria-label="Add emoji"
                  >
                    <span className="material-symbols-outlined text-[22px]">mood</span>
                  </button>
                  {/* One slot, like Messenger: the conversation emoji while the
                      composer is empty, the send button once there's a draft.
                      onMouseDown preventDefault keeps the textarea focused, so a
                      phone keyboard stays open between messages. */}
                  <div className="relative w-10 h-10 shrink-0">
                    <AnimatePresence initial={false}>
                      {/* Crossfade the emoji and send buttons in the same spot:
                          one spins and shrinks out while the other grows in. */}
                      <motion.div
                        key={composerSlot}
                        onClickCapture={dropIfStale(composerSlot)}
                        onPointerDownCapture={dropIfStale(composerSlot)}
                        onPointerUpCapture={dropIfStale(composerSlot)}
                        className="absolute inset-0 flex items-center justify-center"
                        initial={{ opacity: 0, scale: 0.4, rotate: -45 }}
                        animate={{ opacity: 1, scale: 1, rotate: 0 }}
                        exit={{ opacity: 0, scale: 0.4, rotate: 45 }}
                        transition={{ type: 'spring', stiffness: 520, damping: 30 }}
                      >
                        {(newMessage.trim() || attachment) ? (
                          draftMode ? (
                            <button
                              type="button"
                              onClick={saveDraft}
                              onMouseDown={(e) => e.preventDefault()}
                              disabled={!newMessage.trim()}
                              title={editingDraft ? 'Save the draft' : 'Keep as a draft: you send it yourself once SchreckNet opens'}
                              aria-label={editingDraft ? 'Save the draft' : 'Keep as a draft'}
                              className="flex items-center justify-center h-10 w-10 rounded border bg-amber-500/10 text-amber-400 border-amber-500/30 hover:bg-amber-500/20 transition-colors disabled:opacity-30"
                            >
                              <span className="material-symbols-outlined text-[22px]">{editingDraft ? 'save' : 'edit_note'}</span>
                            </button>
                          ) : showQueueOption ? (
                            <button
                              type="button"
                              onClick={(e) => { if (e.detail === 0) doSend({ queue: true }); }}
                              onMouseDown={(e) => e.preventDefault()}
                              onPointerDown={startSendHold}
                              onPointerUp={() => endSendHold(true)}
                              onPointerLeave={() => endSendHold(false)}
                              onPointerCancel={() => endSendHold(false)}
                              onContextMenu={(e) => e.preventDefault()}
                              disabled={!isCharActive || sendingThreads.has(threadKey) || !selectedPlayerId}
                              title="Tap: queue until SchreckNet reopens. Hold: send now"
                              aria-label={sendHold === 'armed' ? 'Release to send now' : 'Queue until SchreckNet reopens, hold to send now'}
                              style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
                              className={`relative flex items-center justify-center h-10 w-10 rounded border select-none transition-colors disabled:opacity-30 ${sendHold === 'armed' ? 'bg-primary text-on-primary border-primary' : 'bg-amber-500/10 text-amber-400 border-amber-500/30 hover:bg-amber-500/20'}`}
                            >
                              {sendHold === 'holding' && (
                                <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 40 40" aria-hidden="true">
                                  <motion.circle
                                    cx="20" cy="20" r="17" fill="none" stroke="currentColor" strokeWidth="2.5"
                                    initial={{ pathLength: 0 }}
                                    animate={{ pathLength: 1 }}
                                    transition={{ duration: SEND_NOW_HOLD_MS / 1000, ease: 'linear' }}
                                  />
                                </svg>
                              )}
                              <span className="material-symbols-outlined text-[22px]">{sendHold === 'armed' ? 'send' : 'schedule_send'}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={handleSendMessage}
                              onMouseDown={(e) => e.preventDefault()}
                              disabled={!canSend || !isCharActive || sendingThreads.has(threadKey) || (isAdmin && selectedContact?.type === 'npc' && !selectedPlayerId)}
                              title="Send"
                              aria-label="Send"
                              className="p-2 bg-primary/10 text-primary border border-primary/30 hover:bg-primary hover:text-on-primary transition-colors rounded shadow-[0_0_8px_rgba(255,179,174,0.1)] group flex items-center justify-center h-10 w-10 disabled:opacity-30 disabled:hover:bg-primary/10 disabled:hover:text-primary"
                            >
                              <span className="material-symbols-outlined text-[22px] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform">send</span>
                              <span className={`material-symbols-outlined text-[22px] ${sendingThreads.has(threadKey) ? 'animate-spin' : 'group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform'}`}>
                                {sendingThreads.has(threadKey) ? 'progress_activity' : 'send'}
                              </span>
                            </button>
                          )
                        ) : (
                          /* Conversation emoji (Messenger's like button): tap sends it,
                             hold to inflate it, hold too long and it pops. onClick only
                             covers keyboard activation (detail 0). */
                          <button
                            type="button"
                            onClick={(e) => { if (e.detail === 0) doSend({ text: convEmoji, emojiSize: 1, queue: showQueueOption }); }}
                            onMouseDown={(e) => e.preventDefault()}
                            onPointerDown={startEmojiHold}
                            onPointerUp={() => endEmojiHold(true)}
                            onPointerLeave={() => endEmojiHold(false)}
                            onPointerCancel={() => endEmojiHold(false)}
                            onContextMenu={(e) => e.preventDefault()}
                            disabled={!canSend || !isCharActive || sendingThreads.has(threadKey) || (isAdmin && selectedContact?.type === 'npc' && !selectedPlayerId)}
                            aria-label="Send the conversation emoji, hold to make it bigger"
                            title="Tap to send, hold to make it bigger"
                            style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
                            className="relative flex items-center justify-center h-10 w-10 rounded text-[22px] leading-none select-none hover:bg-surface-variant/30 transition-colors disabled:opacity-30"
                          >
                            <motion.span
                              className="relative z-10 inline-block leading-none"
                              style={{ originX: 1, originY: 1 }}
                              animate={
                                emojiHold === 'growing' ? { scale: 3.2, rotate: 0, opacity: 1 }
                                  : emojiHold === 'warning' ? { scale: 3.2, rotate: [0, -10, 10, -10, 10, 0], opacity: 1 }
                                    : emojiHold === 'popped' ? { scale: 0, rotate: 0, opacity: 0 }
                                      : { scale: 1, rotate: 0, opacity: 1 }
                              }
                              transition={
                                emojiHold === 'growing' ? { duration: EMOJI_GROW_MS / 1000, ease: 'easeOut' }
                                  : emojiHold === 'warning' ? { rotate: { duration: 0.35, repeat: Infinity }, scale: { duration: 0 } }
                                    : { type: 'spring', stiffness: 500, damping: 22 }
                              }
                            >
                              <ReactionGlyph value={convEmoji} size={22} />
                            </motion.span>
                          </button>
                        )}
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </div>
              </div>
            </div>

            {(!isMobile || !connected) && (
              <div className="max-w-4xl mx-auto flex justify-between mt-2 px-1">
                <span className="text-[10px] font-system-code text-on-surface-variant/40 hidden md:inline">Enter to send, Shift+Enter for new line</span>
                {connected ? (
                  <span className="text-[10px] font-system-code text-green-500/60 flex items-center gap-1 ml-auto">
                    <span className="w-1.5 h-1.5 bg-green-500 rounded-full" />
                    Uplink stable
                  </span>
                ) : (
                  <span className="text-[10px] font-system-code text-amber-400 flex items-center gap-1 ml-auto">
                    <span className="material-symbols-outlined text-[14px]">wifi_tethering_off</span>
                    Uplink lost, reconnecting
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </>
    ) : (
      <div className="flex-1 flex flex-col items-center justify-center text-on-surface-variant/50 p-6 text-center z-10">
        <span className="material-symbols-outlined text-[64px] mb-4 opacity-20">terminal</span>
        <p className="font-system-code text-sm tracking-widest uppercase mb-2 text-glow-active">SchreckNet</p>
        <p className="text-xs max-w-md">Pick a contact, group or NPC to open a conversation.</p>
      </div>
    )}

    {error && (
      <div className="absolute top-20 left-1/2 -translate-x-1/2 bg-error-container text-on-error-container px-4 py-2 rounded shadow-lg z-50 flex items-center gap-2 border border-error/50">
        <span className="material-symbols-outlined text-sm">error</span>
        <span className="text-sm font-bold">{error}</span>
        <button onClick={() => setError('')} className="ml-2 hover:opacity-80"><span className="material-symbols-outlined text-sm">close</span></button>
      </div>
    )}

    {/* Message Reactions Modal */}
    {forwardingMsg && (
      <ForwardPicker
        forwardOf={{ kind: { user: 'dm', group: 'group', npc: 'npc' }[selectedContact?.type], id: forwardingMsg.id }}
        targets={forwardTargets}
        onClose={() => setForwardingMsg(null)}
      />
    )}
    {viewingReactionsMsg && createPortal(
      <div
        className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        onClick={() => setViewingReactionsMsg(null)}
      >
        <div
          className="chat-overlay-surface border border-outline-variant rounded-lg w-full max-w-sm max-h-[75vh] flex flex-col shadow-[0_0_25px_rgba(0,0,0,0.8)]"
          onClick={e => e.stopPropagation()}
        >
          <div className="flex items-center justify-between p-3 border-b border-outline-variant/40 shrink-0">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-primary">thumb_up</span>
              Message Reactions
            </h3>
            <button
              type="button"
              onClick={() => setViewingReactionsMsg(null)}
              className="text-on-surface-variant hover:text-white p-1 rounded transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>

          {/* Reaction filter tabs */}
          <div className="flex items-center gap-1.5 p-2.5 border-b border-outline-variant/30 overflow-x-auto custom-scrollbar shrink-0 bg-surface-container-high/40">
            <button
              type="button"
              onClick={() => setSelectedReactionTab('all')}
              className={`px-2.5 py-1 rounded-full text-xs font-system-code transition-colors flex items-center gap-1 ${selectedReactionTab === 'all'
                  ? 'bg-primary text-on-primary font-bold'
                  : 'bg-surface-container-highest text-on-surface-variant hover:text-white'
                }`}
            >
              <span>All</span>
              <span className="opacity-80">
                {(reactionsByMsgId[viewingReactionsMsg.id] || []).reduce((acc, r) => acc + (r.count || 0), 0)}
              </span>
            </button>
            {(reactionsByMsgId[viewingReactionsMsg.id] || []).map(r => (
              <button
                key={r.emoji}
                type="button"
                onClick={() => setSelectedReactionTab(r.emoji)}
                className={`px-2.5 py-1 rounded-full text-xs font-system-code transition-colors flex items-center gap-1.5 ${selectedReactionTab === r.emoji
                    ? 'bg-primary text-on-primary font-bold'
                    : 'bg-surface-container-highest text-on-surface-variant hover:text-white'
                  }`}
              >
                <ReactionGlyph value={r.emoji} size={13} />
                <span>{r.count}</span>
              </button>
            ))}
          </div>

          {/* Reactors list */}
          <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2 custom-scrollbar">
            {(() => {
              const reactions = reactionsByMsgId[viewingReactionsMsg.id] || [];
              const filtered = selectedReactionTab === 'all'
                ? reactions.flatMap(r => (r.reactors || []).map(u => ({ ...u, emoji: r.emoji })))
                : (reactions.find(r => r.emoji === selectedReactionTab)?.reactors || []).map(u => ({ ...u, emoji: selectedReactionTab }));

              if (!filtered.length) {
                return (
                  <div className="text-center py-6 text-on-surface-variant/60 text-xs font-system-code">
                    No reactions recorded
                  </div>
                );
              }

              return filtered.map((u, idx) => (
                <div
                  key={`${u.id}:${u.emoji}:${idx}`}
                  className="flex items-center justify-between p-2 rounded bg-surface-container-highest/50 border border-outline-variant/20 hover:border-outline-variant/40 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-full bg-surface-container flex items-center justify-center overflow-hidden border border-outline-variant/30 shrink-0">
                      <Avatar userId={u.npcId ? null : u.id} npcId={u.npcId} size="100%" style={{ width: '100%', height: '100%' }} fallback={localSymlogo(u.clan) || '/img/ATT-logo(1).webp'} />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-bold text-white truncate">{u.name}</span>
                      {u.clan && (
                        <span className="text-[10px] text-primary/80 uppercase font-system-code truncate">{u.clan}</span>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 pl-2">
                    <ReactionGlyph value={u.emoji} size={18} />
                  </div>
                </div>
              ));
            })()}
          </div>
        </div>
      </div>,
      document.body
    )}

    {/* Full Emoji Reaction Picker Modal */}
    {fullReactionPickerFor && createPortal(
      <div
        className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        onClick={() => setFullReactionPickerFor(null)}
      >
        <div
          data-reaction-ui="true"
          className="chat-overlay-surface border border-outline-variant rounded-lg w-full max-w-[350px] shadow-[0_0_30px_rgba(0,0,0,0.9)] overflow-hidden flex flex-col"
          onClick={e => e.stopPropagation()}
        >
          <div className="flex items-center justify-between p-3 border-b border-outline-variant/40 shrink-0 bg-surface-container-highest">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-primary">add_reaction</span>
              Add Reaction
            </h3>
            <button
              type="button"
              onClick={() => setFullReactionPickerFor(null)}
              className="text-on-surface-variant hover:text-white transition-colors"
              aria-label="Close"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
          <div className="p-1">
            <React.Suspense fallback={<div className="p-8 text-center text-xs text-on-surface-variant font-system-code">Loading emojis...</div>}>
              <EmojiPicker
                theme="dark"
                onEmojiClick={(emojiData) => {
                  const clanTag = emojiData.isCustom && emojiData.names && emojiData.names[0]
                    ? emojiData.names[0].replace(/\s+/g, '_')
                    : (emojiData.unified || 'unknown');
                  const token = emojiData.isCustom ? `:${clanTag}:` : emojiData.emoji;
                  toggleReaction(fullReactionPickerFor, token);
                  setFullReactionPickerFor(null);
                  setReactionPickerFor(null);
                }}
                customEmojis={customClanEmojis}
                categories={EMOJI_PICKER_CATEGORIES}
                searchDisabled={false}
                width="100%"
                height={380}
              />
            </React.Suspense>
          </div>
        </div>
      </div>,
      document.body
    )}
    {actionSheetMsg && renderActionSheet()}
    {detailsOpen && selectedContact && renderDetailsPanel()}
  </motion.main>
    </div >
  );
}