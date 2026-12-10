// src/components/admin/AdminMasterTab.jsx
import FaGlyph from '../../ui/FaGlyph';
import React, { useState, useEffect, useContext, useMemo } from 'react';
import api, { formatApiError } from '../../core/api';
import { formatAthensDateTime } from '../../utils/dateFormatter';
import styles from '../../styles/Admin.module.css';
import { Skeleton } from 'boneyard-js/react';
import { Link } from 'react-router-dom';
import { AuthCtx } from '../../core/AuthContext';
import { socket } from '../../api/liveSession';
import { CLAN_NAMES, symlogo, textlogo, symlogoWhite, fileify } from '../../data/clans';

// The schedule this calendar edits is keyed and evaluated entirely in
// Europe/Athens calendar days (see resolveCommsSchedule in back/routes/comms.js).
// Anchoring the initial month view to the browser's local "now" instead would
// open the wrong month for an admin outside that timezone right around a
// month boundary. Every day cell's own date string is still built from the
// displayed day number, so this only affects which month the calendar opens
// to by default.
const getAthensYearMonth = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Athens',
    year: 'numeric',
    month: '2-digit'
  }).formatToParts(new Date());
  const year = Number(parts.find(p => p.type === 'year')?.value);
  const month = Number(parts.find(p => p.type === 'month')?.value); // 1-12
  return { year, month };
};

export default function AdminMasterTab({ characters: propChars = null, users: propUsers = null }) {
  const { me, setMe } = useContext(AuthCtx);
  // The master switch (services/commsState.js): it shows the live state and
  // follows the calendar on its own. Flipping it is an emergency override that
  // lasts until the calendar next changes, then the calendar takes over again.
  const [comms, setComms] = useState({ enabled: true, calendar: true, override: null, nextOpening: null, nextClosing: null });
  const applyCommsStatus = (data) => {
    if (!data || typeof data.comms_enabled !== 'boolean') return;
    setComms({
      enabled: data.comms_enabled,
      calendar: data.calendar_enabled ?? data.comms_enabled,
      override: data.override || null,
      nextOpening: data.next_opening || null,
      nextClosing: data.next_closing || null,
    });
  };
  // The calendar (or an override running out) flips comms while this tab is open.
  useEffect(() => {
    socket.on('comms:status', applyCommsStatus);
    return () => socket.off('comms:status', applyCommsStatus);
  }, []);
  // null until loaded from the server: toggling sends the WHOLE list, so a
  // toggle from a guessed list would silently re-enable every other clan.
  const [disabledClans, setDisabledClans] = useState(null);
  const [clanSaving, setClanSaving] = useState(false);
  const [chatSchedule, setChatSchedule] = useState({});
  const [currentMonth, setCurrentMonth] = useState(() => {
    const { year, month } = getAthensYearMonth();
    return new Date(year, month - 1, 1);
  });
  const [bannerEnabled, setBannerEnabled] = useState(false);
  const [snowEnabled, setSnowEnabled] = useState(false);
  const [bannerMessage, setBannerMessage] = useState('');
  const [bannerCountdown, setBannerCountdown] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [ntfyTopic, setNtfyTopic] = useState('');
  const [availableNpcs, setAvailableNpcs] = useState([]);
  const [subscribedNpcs, setSubscribedNpcs] = useState([]);
  const [subscribeErrors, setSubscribeErrors] = useState(false);
  const [subscribeDowntimes, setSubscribeDowntimes] = useState(false);
  const [subscribeNotes, setSubscribeNotes] = useState(false);
  const [bannerSettings, setBannerSettings] = useState({ enabled: 0, title: '', message: '', type: 'info', dismissable: 1 });

  // Danger Zone state
  const [dangerOpen, setDangerOpen] = useState(false);
  const [dangerLoading, setDangerLoading] = useState(false);
  const [dangerPin, setDangerPin] = useState('');

  // UI Drawer states
  const [uiToolsOpen, setUiToolsOpen] = useState(true);
  const [sysToolsOpen, setSysToolsOpen] = useState(false);
  const [fetchedCharacters, setFetchedCharacters] = useState([]);

  // Migration Runner state
  const [migrationRunning, setMigrationRunning] = useState(false);
  const [migrationLogs, setMigrationLogs] = useState([]);
  const [migrationProgress, setMigrationProgress] = useState(0);
  const [migrationTotal, setMigrationTotal] = useState(1);
  const [migrationDone, setMigrationDone] = useState(false);

  // Media Migration Runner state
  const [mediaMigrationRunning, setMediaMigrationRunning] = useState(false);
  const [mediaMigrationLogs, setMediaMigrationLogs] = useState([]);
  const [mediaMigrationProgress, setMediaMigrationProgress] = useState(0);
  const [mediaMigrationTotal, setMediaMigrationTotal] = useState(1);
  const [mediaMigrationDone, setMediaMigrationDone] = useState(false);

  // Avatar Thumbnail Backfill Runner state
  const [avatarThumbRunning, setAvatarThumbRunning] = useState(false);
  const [avatarThumbLogs, setAvatarThumbLogs] = useState([]);
  const [avatarThumbProgress, setAvatarThumbProgress] = useState(0);
  const [avatarThumbTotal, setAvatarThumbTotal] = useState(1);
  const [avatarThumbDone, setAvatarThumbDone] = useState(false);

  // Avatar BLOB-to-CDN Cleanup Runner state
  const [avatarCdnRunning, setAvatarCdnRunning] = useState(false);
  const [avatarCdnLogs, setAvatarCdnLogs] = useState([]);
  const [avatarCdnProgress, setAvatarCdnProgress] = useState(0);
  const [avatarCdnTotal, setAvatarCdnTotal] = useState(1);
  const [avatarCdnDone, setAvatarCdnDone] = useState(false);

  // Database Backup state
  const [backupRunning, setBackupRunning] = useState(false);
  const [backupLogs, setBackupLogs] = useState([]);
  const [backupProgress, setBackupProgress] = useState(0);
  const [backupTotal, setBackupTotal] = useState(1);
  const [backupDone, setBackupDone] = useState(false);
  const [backupList, setBackupList] = useState([]);

  // Schema version state
  const [schema, setSchema] = useState(null);


  const loadBackups = async () => {
    try {
      const { data } = await api.get('/admin/backups');
      setBackupList(data.backups || []);
    } catch (e) {
      setBackupList([]);
    }
  };

  const loadSchema = async () => {
    try {
      const { data } = await api.get('/admin/schema-versions');
      setSchema(data);
    } catch (e) {
      setSchema(null);
    }
  };

  const [schemaRunning, setSchemaRunning] = useState(false);
  const [schemaRunMsg, setSchemaRunMsg] = useState(null);

  const runSchemaMigrations = async () => {
    if (!window.confirm(`Apply ${schema?.pending || 0} pending migration(s) to the database now? Take a backup first if you haven't.`)) return;
    setSchemaRunning(true);
    setSchemaRunMsg(null);
    try {
      const { data } = await api.post('/admin/schema-versions/run', {}, { timeout: 0 });
      setSchemaRunMsg({ ok: true, text: data.ran.length ? `Applied: ${data.ran.join(', ')}` : 'Nothing to apply.' });
    } catch (e) {
      const d = e?.response?.data;
      const ran = d?.ran?.length ? ` (applied before the failure: ${d.ran.join(', ')})` : '';
      setSchemaRunMsg({ ok: false, text: `${d?.error || 'Migration run failed'}${ran}` });
    } finally {
      setSchemaRunning(false);
      loadSchema();
    }
  };

  useEffect(() => { loadBackups(); loadSchema(); }, []);

  // `full` includes the image BLOB tables (~400MB). The default omits them
  // (~2.4MB): see back/scripts/backup-db.js for why they dominate the size.
  const runBackup = (full) => {
    const what = full
      ? 'Take a FULL backup? This includes every image stored in the database and can be several hundred MB.'
      : 'Take a backup of the game data? Images stored in the database are omitted, so this is small and quick.';
    if (!window.confirm(what)) return;

    setBackupRunning(true);
    setBackupLogs([]);
    setBackupProgress(0);
    setBackupTotal(1);
    setBackupDone(false);

    const baseUrl = api.defaults.baseURL || import.meta.env.VITE_API_URL || '';
    const es = new EventSource(`${baseUrl}/admin/backup/stream?full=${full ? 'true' : 'false'}`, { withCredentials: true });

    es.addEventListener('start', (e) => {
      const data = JSON.parse(e.data);
      setBackupTotal(data.total || 1);
    });

    es.addEventListener('progress', (e) => {
      const data = JSON.parse(e.data);
      setBackupProgress(data.current);
    });

    es.addEventListener('log', (e) => {
      let data = e.data;
      try { data = JSON.parse(e.data); } catch (err) {}
      setBackupLogs(prev => [...prev, data]);
    });

    es.addEventListener('done', (e) => {
      const data = JSON.parse(e.data);
      setBackupLogs(prev => [...prev, `[System] ${data.message}`]);
      setBackupDone(true);
      setBackupRunning(false);
      es.close();
      loadBackups();
    });

    es.onerror = () => {
      setBackupLogs(prev => [...prev, `[Error] Connection lost or failed to stream.`]);
      setBackupRunning(false);
      es.close();
      loadBackups();
    };
  };

  const formatBytes = (n) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);
  const runMigrations = () => {
    if(!window.confirm("Are you sure you want to run all system migrations?")) return;
    setMigrationRunning(true);
    setMigrationLogs([]);
    setMigrationProgress(0);
    setMigrationDone(false);

    const baseUrl = api.defaults.baseURL || import.meta.env.VITE_API_URL || '';
    // Auth rides along as the httpOnly session cookie: never put a session
    // token in a URL (it leaks into access logs, proxy logs, browser history).
    const es = new EventSource(`${baseUrl}/admin/run-migrations/stream`, { withCredentials: true });

    es.addEventListener('start', (e) => {
      const data = JSON.parse(e.data);
      setMigrationTotal(data.total);
      setMigrationLogs(prev => [...prev, `[System] Found ${data.total} migration scripts.`]);
    });

    es.addEventListener('progress', (e) => {
      const data = JSON.parse(e.data);
      setMigrationProgress(data.current);
    });

    es.addEventListener('log', (e) => {
      const data = JSON.parse(e.data);
      setMigrationLogs(prev => [...prev, data]);
    });

    es.addEventListener('done', (e) => {
      const data = JSON.parse(e.data);
      setMigrationLogs(prev => [...prev, `[System] ${data.message}`]);
      setMigrationDone(true);
      setMigrationRunning(false);
      es.close();
    });

    es.onerror = (err) => {
      setMigrationLogs(prev => [...prev, `[Error] Connection lost or failed to stream.`]);
      setMigrationRunning(false);
      es.close();
    };
  };

  const runMediaMigration = (repair = false) => {
    const msg = repair
      ? "Are you sure you want to scan and repair broken or mislabeled CDN media from preserved DB BLOBs?"
      : "Are you sure you want to run the media migration? This will upload blobs to the image service.";
    if(!window.confirm(msg)) return;
    setMediaMigrationRunning(true);
    setMediaMigrationLogs([]);
    setMediaMigrationProgress(0);
    setMediaMigrationDone(false);

    const baseUrl = api.defaults.baseURL || import.meta.env.VITE_API_URL || '';
    const es = new EventSource(`${baseUrl}/admin/migrate-media/stream${repair ? '?repair=1' : ''}`, { withCredentials: true });

    es.addEventListener('start', (e) => {
      const data = JSON.parse(e.data);
      setMediaMigrationTotal(data.total);
      setMediaMigrationLogs(prev => [...prev, `[System] Starting ${repair ? 'media repair' : 'media migration'}.`]);
    });

    es.addEventListener('progress', (e) => {
      const data = JSON.parse(e.data);
      setMediaMigrationProgress(data.current);
    });

    es.addEventListener('log', (e) => {
      let data = e.data;
      try { data = JSON.parse(e.data); } catch(err) {}
      setMediaMigrationLogs(prev => [...prev, data]);
    });

    es.addEventListener('done', (e) => {
      const data = JSON.parse(e.data);
      setMediaMigrationLogs(prev => [...prev, `[System] ${data.message}`]);
      setMediaMigrationDone(true);
      setMediaMigrationRunning(false);
      es.close();
    });

    es.onerror = (err) => {
      setMediaMigrationLogs(prev => [...prev, `[Error] Connection lost or failed to stream.`]);
      setMediaMigrationRunning(false);
      es.close();
    };
  };

  const runAvatarThumbBackfill = () => {
    if(!window.confirm("Are you sure you want to backfill avatar thumbnails? This uploads a small extra image to the CDN for every existing avatar.")) return;
    setAvatarThumbRunning(true);
    setAvatarThumbLogs([]);
    setAvatarThumbProgress(0);
    setAvatarThumbDone(false);

    const baseUrl = api.defaults.baseURL || import.meta.env.VITE_API_URL || '';
    const es = new EventSource(`${baseUrl}/admin/backfill-avatar-thumbs/stream`, { withCredentials: true });

    es.addEventListener('start', (e) => {
      const data = JSON.parse(e.data);
      setAvatarThumbTotal(data.total);
      setAvatarThumbLogs(prev => [...prev, `[System] Starting avatar thumbnail backfill.`]);
    });

    es.addEventListener('progress', (e) => {
      const data = JSON.parse(e.data);
      setAvatarThumbProgress(data.current);
    });

    es.addEventListener('log', (e) => {
      let data = e.data;
      try { data = JSON.parse(e.data); } catch(err) {}
      setAvatarThumbLogs(prev => [...prev, data]);
    });

    es.addEventListener('done', (e) => {
      const data = JSON.parse(e.data);
      setAvatarThumbLogs(prev => [...prev, `[System] ${data.message}`]);
      setAvatarThumbDone(true);
      setAvatarThumbRunning(false);
      es.close();
    });

    es.onerror = (err) => {
      setAvatarThumbLogs(prev => [...prev, `[Error] Connection lost or failed to stream.`]);
      setAvatarThumbRunning(false);
      es.close();
    };
  };

  const runAvatarCdnCleanup = () => {
    if(!window.confirm("Are you sure you want to migrate leftover avatar BLOBs to the CDN and clear them? This is a one-way cleanup.")) return;
    setAvatarCdnRunning(true);
    setAvatarCdnLogs([]);
    setAvatarCdnProgress(0);
    setAvatarCdnDone(false);

    const baseUrl = api.defaults.baseURL || import.meta.env.VITE_API_URL || '';
    const es = new EventSource(`${baseUrl}/admin/migrate-avatars-to-cdn/stream`, { withCredentials: true });

    es.addEventListener('start', (e) => {
      const data = JSON.parse(e.data);
      setAvatarCdnTotal(data.total);
      setAvatarCdnLogs(prev => [...prev, `[System] Starting avatar BLOB-to-CDN cleanup.`]);
    });

    es.addEventListener('progress', (e) => {
      const data = JSON.parse(e.data);
      setAvatarCdnProgress(data.current);
    });

    es.addEventListener('log', (e) => {
      let data = e.data;
      try { data = JSON.parse(e.data); } catch(err) {}
      setAvatarCdnLogs(prev => [...prev, data]);
    });

    es.addEventListener('done', (e) => {
      const data = JSON.parse(e.data);
      setAvatarCdnLogs(prev => [...prev, `[System] ${data.message}`]);
      setAvatarCdnDone(true);
      setAvatarCdnRunning(false);
      es.close();
    });

    es.onerror = (err) => {
      setAvatarCdnLogs(prev => [...prev, `[Error] Connection lost or failed to stream.`]);
      setAvatarCdnRunning(false);
      es.close();
    };
  };


  useEffect(() => { loadConfig(); }, []);

  const loadConfig = async () => {
    setLoading(true);
    try {
      const [commsRes, bannerRes, ntfyRes, npcsRes, clansRes, charsRes] = await Promise.all([
        api.get('/admin/comms/config'),
        api.get('/system/banner'),
        api.get('/admin/ntfy').catch(() => ({ data: { topic: '', subscribed_npcs: [] } })),
        api.get('/admin/npcs').catch(() => ({ data: { npcs: [] } })),
        api.get('/clans/config').catch(() => ({ data: null })),
        api.get('/admin/characters').catch(() => ({ data: { characters: [] } }))
      ]);
      applyCommsStatus(commsRes.data);
      setChatSchedule(commsRes.data.schedule || {});
      setBannerEnabled(bannerRes.data.banner_enabled);
      setBannerMessage(bannerRes.data.banner_message || '');
      setBannerCountdown(bannerRes.data.banner_countdown || '');
      setNtfyTopic(ntfyRes.data.topic || '');
      setSubscribedNpcs(ntfyRes.data.subscribed_npcs || []);
      setSubscribeErrors(ntfyRes.data.subscribe_errors || false);
      setSubscribeDowntimes(ntfyRes.data.subscribe_downtimes || false);
      setSubscribeNotes(ntfyRes.data.subscribe_notes || false);
      setBannerSettings(bannerRes.data);
      setSnowEnabled(bannerRes.data.snow_enabled === true);
      setAvailableNpcs(npcsRes.data.npcs || []);
      setDisabledClans(clansRes.data?.disabledClans ?? null);
      if (charsRes?.data?.characters) {
        setFetchedCharacters(charsRes.data.characters);
      }
    } catch (e) {
      console.error('[AdminMasterTab] Failed to load settings', e);
      setErr(formatApiError(e, 'Failed to load Master Settings'));
    } finally { setLoading(false); }
  };

  // Clan population distribution (excluding NPCs, excluding test accounts, excluding deceased/departed/retired)
  const effectiveCharacters = (propChars && propChars.length > 0) ? propChars : fetchedCharacters;

  const isExcludedEntity = (userId, charId) => {
    const uid = Number(userId);
    const cid = Number(charId);
    return uid === 2 || cid === 34; // Tilemachos test user
  };

  const clanCounts = useMemo(() => {
    const counts = {};
    if (!Array.isArray(effectiveCharacters)) return counts;
    const validChars = effectiveCharacters.filter(c => {
      if (!c || !c.clan) return false;
      if (isExcludedEntity(c.user_id, c.id)) return false;
      if (c.is_deceased || c.is_left || c.is_missing || c.retired_user_id) return false;
      return true;
    });
    validChars.forEach(c => {
      const clan = c.clan.trim();
      counts[clan] = (counts[clan] || 0) + 1;
    });
    return counts;
  }, [effectiveCharacters]);

  const sortedClanCounts = useMemo(() => {
    const entries = Object.entries(clanCounts)
      .filter(([_, count]) => count > 0)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

    if (entries.length === 0) return [];

    const counts = entries.map(e => e[1]);
    const maxCount = Math.max(...counts);
    const minCount = Math.min(...counts);

    return entries.map(([clan, count]) => {
      // Red for most (t = 1, hue = 0), green for least (t = 0, hue = 120), yellow for middle
      const t = maxCount === minCount ? 0 : (count - minCount) / (maxCount - minCount);
      const hue = Math.round((1 - t) * 120);
      const color = `hsl(${hue}, 88%, 56%)`;
      return { clan, count, color, hue };
    });
  }, [clanCounts]);

  const totalKindredCount = useMemo(() => sortedClanCounts.reduce((acc, c) => acc + c.count, 0), [sortedClanCounts]);

  const toggleClanAvailability = async (clanName) => {
    if (clanSaving || !disabledClans) return;
    const next = disabledClans.includes(clanName)
      ? disabledClans.filter(c => c !== clanName)
      : [...disabledClans, clanName];
    setClanSaving(true); setMsg(''); setErr('');
    try {
      const { data } = await api.post('/admin/clans/config', { disabledClans: next });
      setDisabledClans(data.disabledClans);
      setMsg(`${clanName} is now ${next.includes(clanName) ? 'unavailable' : 'available'} for character creation.`);
      setTimeout(() => setMsg(''), 3000);
    } catch (e) { setErr('Failed to update clan availability.'); } finally { setClanSaving(false); }
  };

  // body: { comms_enabled } flips the switch, { follow_calendar: true } drops the override.
  const setCommsSwitch = async (body) => {
    if (actionLoading) return;
    setActionLoading(true); setMsg(''); setErr('');
    try {
      const { data } = await api.post('/admin/comms/status', body);
      applyCommsStatus(data);
      setMsg(data.override
        ? `Override: comms forced ${data.override.state ? 'ONLINE' : 'OFFLINE'} until the calendar next changes.`
        : `Following the calendar: comms are ${data.comms_enabled ? 'ONLINE' : 'OFFLINE'} right now.`);
      setTimeout(() => setMsg(''), 4000);
    } catch (e) { setErr(formatApiError(e, 'Failed to update status.')); } finally { setActionLoading(false); }
  };
  const toggleComms = () => setCommsSwitch({ comms_enabled: !comms.enabled });

  const saveSchedule = async (customSchedule = null) => {
    const targetSchedule = customSchedule && typeof customSchedule === 'object' && !customSchedule.nativeEvent ? customSchedule : chatSchedule;
    setActionLoading(true); setMsg(''); setErr('');
    try {
      const { data } = await api.post('/admin/comms/schedule', { schedule: targetSchedule });
      applyCommsStatus(data);
      setMsg('Comms schedule saved.');
      setTimeout(() => setMsg(''), 3000);
    } catch (e) { setErr('Failed to save comms schedule.'); } finally { setActionLoading(false); }
  };

  const toggleDay = (dateStr) => {
    setChatSchedule(prev => {
      const next = { ...prev };
      if (next[dateStr] === undefined) {
        next[dateStr] = '17:00';
      } else if (next[dateStr] === '17:00') {
        next[dateStr] = false;
      } else if (next[dateStr] === false) {
        next[dateStr] = true;
      } else if (next[dateStr] === true) {
        next[dateStr] = 'event';
      } else {
        delete next[dateStr];
      }
      return next;
    });
  };

  const applyEventWeek = async (weekIndex, eventDaysCount = 1) => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const startDayOffset = (firstDay + 6) % 7;

    const weekDateStrs = [];
    let alreadyEvent = true;

    for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
      const d = new Date(year, month, 1 - startDayOffset + (weekIndex * 7) + dayOffset);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const dayNum = String(d.getDate()).padStart(2, '0');
      const dateStr = `${y}-${m}-${dayNum}`;
      weekDateStrs.push(dateStr);

      const expected = (dayOffset === 5 || (dayOffset === 6 && eventDaysCount === 2)) ? 'event' : false;
      if (chatSchedule[dateStr] !== expected) {
        alreadyEvent = false;
      }
    }

    const next = { ...chatSchedule };
    if (alreadyEvent) {
      for (const dateStr of weekDateStrs) {
        delete next[dateStr];
      }
    } else {
      for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
        const dateStr = weekDateStrs[dayOffset];
        if (dayOffset === 5) {
          next[dateStr] = 'event';
        } else if (dayOffset === 6 && eventDaysCount === 2) {
          next[dateStr] = 'event';
        } else {
          next[dateStr] = false;
        }
      }
    }
    setChatSchedule(next);
    await saveSchedule(next);
  };

  const applyDefaultHoursForWeek = async (weekIndex) => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const startDayOffset = (firstDay + 6) % 7;

    const weekDefaults = [
      false,    // Mon: Force OFF
      false,    // Tue: Force OFF
      true,     // Wed: 00:01 to 24:00 (Midnight Start)
      false,    // Thu: Force OFF
      '17:00',  // Fri: from 5pm
      '17:00',  // Sat: all day (active through night from Fri 5pm)
      false     // Sun: up until 5pm (active until 5pm from Sat 5pm, then Force OFF)
    ];

    const weekDateStrs = [];
    let alreadyDefault = true;

    for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
      const d = new Date(year, month, 1 - startDayOffset + (weekIndex * 7) + dayOffset);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const dayNum = String(d.getDate()).padStart(2, '0');
      const dateStr = `${y}-${m}-${dayNum}`;
      weekDateStrs.push(dateStr);

      if (chatSchedule[dateStr] !== weekDefaults[dayOffset]) {
        alreadyDefault = false;
      }
    }

    const next = { ...chatSchedule };
    if (alreadyDefault) {
      for (const dateStr of weekDateStrs) {
        delete next[dateStr];
      }
    } else {
      for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
        next[weekDateStrs[dayOffset]] = weekDefaults[dayOffset];
      }
    }
    setChatSchedule(next);
    await saveSchedule(next);
  };

  const applyDefaultHoursForMonth = async () => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const startDayOffset = (firstDay + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalDays = startDayOffset + daysInMonth;
    const totalWeeks = Math.ceil(totalDays / 7);

    const weekDefaults = [
      false,    // Mon: Force OFF
      false,    // Tue: Force OFF
      true,     // Wed: 00:01 to 24:00 (Midnight Start)
      false,    // Thu: Force OFF
      '17:00',  // Fri: from 5pm
      '17:00',  // Sat: all day
      false     // Sun: up until 5pm
    ];

    const allDates = [];
    let allAlreadyDefault = true;

    for (let w = 0; w < totalWeeks; w++) {
      for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
        const d = new Date(year, month, 1 - startDayOffset + (w * 7) + dayOffset);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const dayNum = String(d.getDate()).padStart(2, '0');
        const dateStr = `${y}-${m}-${dayNum}`;
        allDates.push({ dateStr, expected: weekDefaults[dayOffset] });
        if (chatSchedule[dateStr] !== weekDefaults[dayOffset]) {
          allAlreadyDefault = false;
        }
      }
    }

    const next = { ...chatSchedule };
    if (allAlreadyDefault) {
      for (const item of allDates) {
        delete next[item.dateStr];
      }
    } else {
      for (const item of allDates) {
        next[item.dateStr] = item.expected;
      }
    }
    setChatSchedule(next);
    await saveSchedule(next);
  };

  const renderCalendar = () => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const startDayOffset = (firstDay + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const days = [];
    for (let i = 0; i < startDayOffset; i++) days.push(null);
    for (let i = 1; i <= daysInMonth; i++) days.push(i);
    while (days.length % 7 !== 0) days.push(null);

    const weeks = [];
    for (let i = 0; i < days.length; i += 7) {
      weeks.push(days.slice(i, i + 7));
    }

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <button className={styles.btn} onClick={() => setCurrentMonth(new Date(year, month - 1, 1))}>&lt; Prev</button>
            <button className={styles.btn} onClick={() => setCurrentMonth(new Date(year, month + 1, 1))}>Next &gt;</button>
          </div>
          <div style={{ fontWeight: 'bold', fontSize: '1.2rem', color: 'var(--text-primary)' }}>
            {currentMonth.toLocaleString('default', { month: 'long', year: 'numeric' })}
          </div>
          <button
            className={`${styles.btn} ${styles.btnSecondary}`}
            onClick={applyDefaultHoursForMonth}
            disabled={actionLoading}
            style={{ fontSize: '0.8rem', padding: '0.5rem 0.9rem' }}
            title="Apply default hours to all weeks in this month"
          >
            Apply Default Hours to Month
          </button>
        </div>
        <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(145px, 175px) repeat(7, minmax(40px, 1fr))', gap: '8px', textAlign: 'center', minWidth: '660px' }}>
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              Action
            </div>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => (
              <div key={d} style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>{d}</div>
            ))}
            {weeks.map((weekDays, weekIdx) => (
              <React.Fragment key={weekIdx}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', height: '100%', justifyContent: 'center' }}>
                  <button
                    type="button"
                    className={styles.btn}
                    onClick={() => applyDefaultHoursForWeek(weekIdx)}
                    disabled={actionLoading}
                    title="Apply default hours for this week"
                    style={{
                      fontSize: '0.72rem',
                      padding: '4px 6px',
                      borderRadius: '4px',
                      background: 'rgba(157, 124, 255, 0.08)',
                      border: '1px solid rgba(157, 124, 255, 0.25)',
                      color: 'var(--accent-purple)',
                      cursor: actionLoading ? 'not-allowed' : 'pointer',
                      opacity: actionLoading ? 0.5 : 1,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      textAlign: 'center',
                      lineHeight: 1.2,
                      whiteSpace: 'nowrap',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    Default Hours
                  </button>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
                    <button
                      type="button"
                      className={styles.btn}
                      onClick={() => applyEventWeek(weekIdx, 1)}
                      disabled={actionLoading}
                      title="Set whole week OFF with Saturday as Event"
                      style={{
                        fontSize: '0.68rem',
                        padding: '3px 4px',
                        borderRadius: '4px',
                        background: 'rgba(255, 179, 0, 0.1)',
                        border: '1px solid rgba(255, 179, 0, 0.35)',
                        color: '#ffb300',
                        cursor: actionLoading ? 'not-allowed' : 'pointer',
                        opacity: actionLoading ? 0.5 : 1,
                        whiteSpace: 'nowrap',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '2px',
                        lineHeight: 1.1
                      }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '11px' }}>event</span>
                      Event: Sat
                    </button>
                    <button
                      type="button"
                      className={styles.btn}
                      onClick={() => applyEventWeek(weekIdx, 2)}
                      disabled={actionLoading}
                      title="Set whole week OFF with Saturday and Sunday as Event"
                      style={{
                        fontSize: '0.68rem',
                        padding: '3px 4px',
                        borderRadius: '4px',
                        background: 'rgba(255, 179, 0, 0.1)',
                        border: '1px solid rgba(255, 179, 0, 0.35)',
                        color: '#ffb300',
                        cursor: actionLoading ? 'not-allowed' : 'pointer',
                        opacity: actionLoading ? 0.5 : 1,
                        whiteSpace: 'nowrap',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '2px',
                        lineHeight: 1.1
                      }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '11px' }}>event</span>
                      Sat+Sun
                    </button>
                  </div>
                </div>
                {weekDays.map((d, dayIdx) => {
                  if (!d) return <div key={dayIdx} />;
                  const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                  const state = chatSchedule[dateStr];
                  let bg = 'var(--glass-inset)';
                  let border = '1px solid var(--glass-border)';
                  let color = 'var(--text-primary)';
                  let label = d;
                  if (state === true) {
                    bg = 'rgba(0, 230, 118, 0.15)';
                    border = '1px solid var(--color-success)';
                    color = 'var(--color-success)';
                  } else if (state === '17:00') {
                    bg = 'rgba(0, 150, 255, 0.15)';
                    border = '1px solid #0096FF';
                    color = '#0096FF';
                    label = <>{d}<br/><span style={{fontSize: '0.7rem'}}>5pm</span></>;
                  } else if (state === false) {
                    bg = 'rgba(255, 77, 77, 0.15)';
                    border = '1px solid var(--color-error)';
                    color = 'var(--color-error)';
                  } else if (state === 'event') {
                    bg = 'rgba(255, 179, 0, 0.18)';
                    border = '1px solid #ffb300';
                    color = '#ffb300';
                    label = (
                      <>
                        {d}
                        <br/>
                        <span style={{ fontSize: '0.66rem', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                          <span className="material-symbols-outlined" style={{ fontSize: '11px' }}>event</span>
                          EVENT
                        </span>
                      </>
                    );
                  }
                  return (
                    <div 
                      key={dayIdx} 
                      onClick={() => toggleDay(dateStr)}
                      style={{
                        background: bg, border: border, color: color,
                        padding: '10px 0', borderRadius: '4px', cursor: 'pointer',
                        userSelect: 'none', transition: 'all 0.2s', fontWeight: state !== undefined ? 'bold' : 'normal',
                        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center'
                      }}
                    >
                      {label}
                    </div>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </div>
        <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={saveSchedule} disabled={actionLoading} style={{ marginTop: '1rem', padding: '1rem' }}>
          {actionLoading ? 'Saving...' : 'Save Schedule'}
        </button>
      </div>
    );
  };

  const saveBanner = async () => {
    setActionLoading(true); setMsg(''); setErr('');
    try {
      await api.post('/admin/system/banner', { banner_enabled: bannerEnabled, banner_message: bannerMessage, banner_countdown: bannerCountdown || null });
      setMsg(`Global Banner configuration saved.`);
      setTimeout(() => setMsg(''), 3000);
    } catch (e) { setErr('Failed to save banner config.'); } finally { setActionLoading(false); }
  };

  // Saves on click (no Save button): the site picks it up live over the banner SSE stream.
  const toggleSnow = async () => {
    if (actionLoading) return;
    const next = !snowEnabled;
    setActionLoading(true); setMsg(''); setErr('');
    try {
      await api.post('/admin/system/banner', { snow_enabled: next });
      setSnowEnabled(next);
      setMsg(`Snowfall is now ${next ? 'ON' : 'OFF'} for everyone.`);
      setTimeout(() => setMsg(''), 3000);
    } catch (e) { setErr(formatApiError(e, 'Failed to update snowfall.')); } finally { setActionLoading(false); }
  };

  const generateNtfyKey = async () => {
    setActionLoading(true); setMsg(''); setErr('');
    try {
      const res = await api.post('/admin/ntfy/generate');
      setNtfyTopic(res.data.topic);
      setMsg(`New Ntfy key generated successfully.`);
      setTimeout(() => setMsg(''), 3000);
    } catch (e) { setErr('Failed to generate Ntfy key.'); } finally { setActionLoading(false); }
  };

  const testNtfy = async () => {
    setActionLoading(true); setMsg(''); setErr('');
    try {
      await api.post('/admin/ntfy/test');
      setMsg(`Test notification sent! Check your device.`);
      setTimeout(() => setMsg(''), 3000);
    } catch (e) { setErr('Failed to send test notification. Do you have a topic?'); } finally { setActionLoading(false); }
  };

  const saveNtfyPrefs = async () => {
    setActionLoading(true); setErr(''); setMsg('');
    try {
      await api.post('/admin/ntfy/prefs', { 
        npc_ids: subscribedNpcs, 
        subscribe_errors: subscribeErrors,
        subscribe_downtimes: subscribeDowntimes,
        subscribe_notes: subscribeNotes
      });
      setMsg(`Preferences saved.`);
      setTimeout(() => setMsg(''), 3000);
    } catch (e) { setErr('Failed to save NPC preferences.'); } finally { setActionLoading(false); }
  };

  const toggleNpcSub = (npcId) => {
    setSubscribedNpcs(prev => 
      prev.includes(npcId) ? prev.filter(id => id !== npcId) : [...prev, npcId]
    );
  };

  const dangerWipeDowntimes = async () => {
    const input = window.prompt('This will permanently delete all RESOLVED downtimes older than 30 days.\n\nType DELETE to confirm:');
    if (input !== 'DELETE') return;
    setDangerLoading(true); setMsg(''); setErr('');
    try {
      const { data } = await api.delete('/admin/downtimes/resolved');
      setMsg(`Wiped ${data.deleted || 0} resolved downtime(s) older than 30 days.`);
      setTimeout(() => setMsg(''), 5000);
    } catch (e) { setErr(formatApiError(e, 'Failed to wipe downtimes.')); }
    finally { setDangerLoading(false); }
  };

  const dangerClearDice = async () => {
    const input = window.prompt('This will permanently DELETE ALL dice roll history for all users.\n\nThis cannot be undone. Type DELETE to confirm:');
    if (input !== 'DELETE') return;
    setDangerLoading(true); setMsg(''); setErr('');
    try {
      const { data } = await api.delete('/admin/dice/rolls/all');
      setMsg(`Cleared ${data.deleted || 0} dice roll record(s).`);
      setTimeout(() => setMsg(''), 5000);
    } catch (e) { setErr(formatApiError(e, 'Failed to clear dice logs.')); }
    finally { setDangerLoading(false); }
  };

  const isOnline = comms.enabled;
  const overridden = !!comms.override;
  const untilText = comms.override?.until ? formatAthensDateTime(comms.override.until) : null;
  const nextChange = comms.enabled ? comms.nextClosing : comms.nextOpening;
  const themeColor = isOnline ? 'var(--color-success)' : 'var(--color-error)';
  const bgColor = isOnline ? 'rgba(0, 230, 118, 0.05)' : 'rgba(255, 77, 77, 0.05)';
  const isBannerOnline = bannerEnabled;
  const bannerColor = isBannerOnline ? 'var(--accent-purple)' : 'var(--glass-border)';

  return (
    <Skeleton loading={loading && !msg && !err} name="admin-master-tab">
      <div style={{ maxWidth: '900px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      
      {msg && <div className={`${styles.alert} ${styles.alertInfo}`}>{msg}</div>}
      {err && <div className={`${styles.alert} ${styles.alertError}`}>{err}</div>}

      {/* PERSONAL ADMIN PREFS */}
      <div style={{ background: 'var(--glass-bg)', backdropFilter: 'var(--glass-blur)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--glass-border)', padding: '2rem', boxShadow: 'var(--glass-shadow)' }}>
        <div style={{ borderBottom: '1px solid var(--glass-border)', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
          <h4 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-color)' }}><FaGlyph name="fa-screwdriver-wrench" size={22} style={{ marginRight: '0.5rem', verticalAlign: '-0.15em' }} />Personal Admin Preferences</h4>
          <p style={{ margin: '5px 0 0 0', color: 'var(--text-secondary)' }}>Settings that only apply to your own account.</p>
        </div>
        <button 
          className={styles.btnGhost}
          onClick={async () => {
            const newVal = me?.ui_sounds_enabled === false ? true : false;
            setMe(prev => ({ ...prev, ui_sounds_enabled: newVal }));
            try {
              await api.patch('/users/me/ui_sounds', { ui_sounds_enabled: newVal });
              import('cuelume').then(({ setEnabled, play }) => {
                setEnabled(newVal);
                if (newVal) play('toggle');
              });
            } catch (e) {
              setErr('Failed to save UI sounds setting');
            }
          }}
          style={{
            border: `1px solid ${me?.ui_sounds_enabled !== false ? 'var(--tint)' : 'var(--glass-border)'}`,
            color: me?.ui_sounds_enabled !== false ? 'var(--tint)' : 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '12px 16px',
            fontSize: '1rem'
          }}
          data-cuelume-press
          data-cuelume-hover
        >
          <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>
            {me?.ui_sounds_enabled !== false ? 'volume_up' : 'volume_off'}
          </span>
          UI Sounds {me?.ui_sounds_enabled !== false ? 'ON' : 'OFF'}
        </button>
      </div>

      {/* COMMS KILLSWITCH */}
      <div style={{ background: 'var(--glass-bg)', backdropFilter: 'var(--glass-blur)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--glass-border)', padding: '2rem', boxShadow: 'var(--glass-shadow)' }}>
        <div style={{ borderBottom: '1px solid var(--glass-border)', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
          <h4 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-color)' }}><FaGlyph name="fa-gear" size={22} style={{ marginRight: '0.5rem', verticalAlign: '-0.15em' }} />Network Infrastructure</h4>
          <p style={{ margin: '5px 0 0 0', color: 'var(--text-secondary)' }}>Global overrides for the SchreckNet communications grid.</p>
        </div>

        <div onClick={toggleComms} style={{ background: 'var(--glass-inset)', border: `2px solid ${themeColor}`, borderRadius: 'var(--radius-md)', padding: '1.5rem', cursor: actionLoading ? 'wait' : 'pointer', transition: 'all 0.3s ease', display: 'flex', flexDirection: 'column', gap: '1.5rem', boxShadow: `0 0 20px ${isOnline ? 'rgba(0,230,118,0.1)' : 'rgba(255,77,77,0.1)'}`, opacity: actionLoading ? 0.7 : 1 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
              <div style={{ width: '12px', height: '12px', borderRadius: '50%', background: themeColor, boxShadow: `0 0 15px ${themeColor}`, animation: isOnline ? 'pulseGlow 2s infinite' : 'none' }} />
              <h3 style={{ margin: 0, fontSize: '1.4rem', color: 'var(--text-color)' }}>SchreckNet Comms</h3>
            </div>
            <div style={{ position: 'relative', width: '60px', height: '32px', background: isOnline ? 'var(--color-success)' : 'var(--glass-border)', borderRadius: '32px', transition: 'background 0.3s ease' }}>
              <div style={{ position: 'absolute', top: '4px', left: isOnline ? '32px' : '4px', width: '24px', height: '24px', background: 'var(--text-color)', borderRadius: '50%', transition: 'left 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)' }} />
            </div>
          </div>
          <div style={{ background: bgColor, borderRadius: '8px', padding: '15px', borderLeft: `4px solid ${themeColor}` }}>
            <h4 style={{ margin: '0 0 4px 0', color: overridden ? '#ffb300' : 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '1px', display: 'flex', alignItems: 'center', gap: 6 }}>
              <FaGlyph name={overridden ? 'fa-triangle-exclamation' : 'fa-calendar-days'} size={13} />
              {overridden ? `Emergency override: forced ${comms.override.state ? 'ON' : 'OFF'}` : 'Following the calendar'}
            </h4>
            <h4 style={{ margin: '0 0 8px 0', color: themeColor, fontSize: '1.1rem', textTransform: 'uppercase', letterSpacing: '1px' }}>{isOnline
              ? <><FaGlyph name="fa-circle-check" size={18} style={{ marginRight: '0.5rem', verticalAlign: '-0.15em' }} />Comms are Online right now</>
              : <><FaGlyph name="fa-circle-xmark" size={18} style={{ marginRight: '0.5rem', verticalAlign: '-0.15em' }} />Comms are Offline right now</>}</h4>
            <p style={{ margin: 0, color: 'var(--text-primary)', lineHeight: '1.5' }}>{isOnline ? "All players and administrators can freely send and receive messages, create groups, and upload media across the network." : "Players can log in and read their chat history, but all inputs are disabled."}</p>
            <p style={{ margin: '10px 0 0 0', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              {overridden
                ? <>The calendar says <b>{comms.calendar ? 'ON' : 'OFF'}</b>. {untilText ? <>The override ends when the calendar next changes, on <b>{untilText}</b>; after that the calendar is in charge again.</> : 'The calendar has no change coming up, so this holds until you return to the calendar.'}</>
                : <>The switch flips on its own with the calendar below. {nextChange ? <>Next change: <b>{isOnline ? 'closes' : 'opens'} {nextChange.formatted}</b>.</> : 'No change scheduled.'} Click it for an emergency override.</>}
            </p>
          </div>
        </div>
        {overridden && (
          <button
            type="button"
            onClick={() => setCommsSwitch({ follow_calendar: true })}
            disabled={actionLoading}
            className={styles.btnGhost}
            style={{ marginTop: '1rem', display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px', border: '1px solid #ffb300', color: '#ffb300' }}
          >
            <FaGlyph name="fa-calendar-days" size={16} />
            Back to calendar (comms {comms.calendar ? 'ON' : 'OFF'})
          </button>
        )}
      </div>

      {/* COMMS SCHEDULE */}
      <div style={{ background: 'var(--glass-bg)', backdropFilter: 'var(--glass-blur)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--glass-border)', padding: '2rem', boxShadow: 'var(--glass-shadow)' }}>
        <div style={{ borderBottom: '1px solid var(--glass-border)', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
          <h4 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-color)' }}><FaGlyph name="fa-calendar-days" size={22} style={{ marginRight: '0.5rem', verticalAlign: '-0.15em' }} />Comms Schedule</h4>
          <p style={{ margin: '5px 0 0 0', color: 'var(--text-secondary)' }}>Click days to toggle exceptions: <span style={{ color: '#0096FF' }}>Blue = 5PM Start</span>, <span style={{ color: 'var(--color-error)' }}>Red = Force OFF</span>, <span style={{ color: 'var(--color-success)' }}>Green = Midnight Start</span>, <span style={{ color: '#ffb300' }}>Amber = Event (OFF)</span>. Blank days are OFF. The switch above follows this calendar on its own.</p>
        </div>
        {renderCalendar()}
      </div>

      {/* BANNER CONTROLS */}
      <div style={{ background: 'var(--glass-bg)', backdropFilter: 'var(--glass-blur)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--glass-border)', padding: '2rem', boxShadow: 'var(--glass-shadow)' }}>
        <div style={{ borderBottom: '1px solid var(--glass-border)', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
          <h4 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-color)' }}><FaGlyph name="fa-bullhorn" size={22} style={{ marginRight: '0.5rem', verticalAlign: '-0.15em' }} />Global Announcement Banner</h4>
          <p style={{ margin: '5px 0 0 0', color: 'var(--text-secondary)' }}>Displays a site-wide banner at the absolute top of the portal. Use this for critical event countdowns.</p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div onClick={() => setBannerEnabled(!bannerEnabled)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', background: 'var(--glass-inset)', padding: '1.2rem 1.5rem', borderRadius: 'var(--radius-md)', borderLeft: `4px solid ${bannerColor}`, border: '1px solid var(--glass-border)' }}>
            <h3 style={{ margin: 0, fontSize: '1.2rem', color: isBannerOnline ? 'var(--accent-purple)' : 'var(--text-secondary)' }}>Enable Banner System</h3>
            <div style={{ position: 'relative', width: '60px', height: '32px', background: isBannerOnline ? 'var(--accent-purple)' : 'var(--glass-border)', borderRadius: '32px', transition: 'background 0.3s ease' }}>
              <div style={{ position: 'absolute', top: '4px', left: isBannerOnline ? '32px' : '4px', width: '24px', height: '24px', background: 'var(--text-color)', borderRadius: '50%', transition: 'left 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)' }} />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', opacity: isBannerOnline ? 1 : 0.5, pointerEvents: isBannerOnline ? 'auto' : 'none', transition: 'opacity 0.3s' }}>
            <label className={styles.labeledInput}>
              <span>Banner Message (Supports HTML)</span>
              <input type="text" className={styles.input} placeholder="e.g. <b>Server Maintenance:</b> Reboot in 2 hours." value={bannerMessage} onChange={e => setBannerMessage(e.target.value)} />
            </label>
            <label className={styles.labeledInput}>
              <span>Attach a Countdown Timer (Optional)</span>
              <input type="datetime-local" className={styles.input} value={bannerCountdown} onChange={e => setBannerCountdown(e.target.value)} />
            </label>
          </div>

          <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={saveBanner} disabled={actionLoading} style={{ padding: '1rem', fontSize: '1.05rem', marginTop: '1rem' }}>
            {actionLoading ? 'Saving...' : 'Save Banner Configuration'}
          </button>
        </div>
      </div>

      {/* SNOWFALL */}
      <div style={{ background: 'var(--glass-bg)', backdropFilter: 'var(--glass-blur)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--glass-border)', padding: '2rem', boxShadow: 'var(--glass-shadow)' }}>
        <div style={{ borderBottom: '1px solid var(--glass-border)', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
          <h4 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-color)' }}><span className="material-symbols-outlined" style={{ fontSize: 26, marginRight: '0.5rem', verticalAlign: '-0.2em' }}>ac_unit</span>Snowfall</h4>
          <p style={{ margin: '5px 0 0 0', color: 'var(--text-secondary)' }}>Snow drifting down over the whole portal, for the Christmas spirit. Players can switch it off for themselves with the snowflake button on their homepage. It is skipped for anyone who has reduced motion turned on.</p>
        </div>
        <div onClick={toggleSnow} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: actionLoading ? 'wait' : 'pointer', background: 'var(--glass-inset)', padding: '1.2rem 1.5rem', borderRadius: 'var(--radius-md)', border: `1px solid ${snowEnabled ? 'var(--accent-purple)' : 'var(--glass-border)'}`, opacity: actionLoading ? 0.7 : 1 }}>
          <h3 style={{ margin: 0, fontSize: '1.2rem', color: snowEnabled ? 'var(--accent-purple)' : 'var(--text-secondary)' }}>Let it snow</h3>
          <div style={{ position: 'relative', width: '60px', height: '32px', background: snowEnabled ? 'var(--accent-purple)' : 'var(--glass-border)', borderRadius: '32px', transition: 'background 0.3s ease' }}>
            <div style={{ position: 'absolute', top: '4px', left: snowEnabled ? '32px' : '4px', width: '24px', height: '24px', background: 'var(--text-color)', borderRadius: '50%', transition: 'left 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)' }} />
          </div>
        </div>
      </div>

      {/* MY NPCS: which NPCs push to this admin's devices (normal web push, with the player's avatar) */}
      <div style={{ background: 'var(--glass-bg)', backdropFilter: 'var(--glass-blur)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--glass-border)', padding: '2rem', boxShadow: 'var(--glass-shadow)' }}>
        <div style={{ borderBottom: '1px solid var(--glass-border)', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
          <h4 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-color)' }}><FaGlyph name="fa-user" size={22} style={{ marginRight: '0.5rem', verticalAlign: '-0.15em' }} />My NPCs</h4>
          <p style={{ margin: '5px 0 0 0', color: 'var(--text-secondary)' }}>
            Tick the NPCs you play. When a player messages one of them you get a push notification titled with the NPC's name and showing the player's avatar. Requires chat notifications enabled on this device.
          </p>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '10px', maxHeight: '220px', overflowY: 'auto', background: 'rgba(0,0,0,0.2)', padding: '10px', borderRadius: '4px' }}>
          {availableNpcs.map(npc => (
            <label key={npc.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', color: 'var(--text-color)', fontSize: '0.9rem' }}>
              <input
                type="checkbox"
                checked={subscribedNpcs.includes(npc.id)}
                onChange={() => toggleNpcSub(npc.id)}
                disabled={actionLoading}
              />
              {npc.name}
            </label>
          ))}
          {availableNpcs.length === 0 && <span style={{ color: 'var(--text-secondary)' }}>No NPCs found.</span>}
        </div>
        <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={saveNtfyPrefs} disabled={actionLoading} style={{ marginTop: '15px' }}>
          <FaGlyph name="fa-floppy-disk" size={15} style={{ marginRight: '0.5rem', verticalAlign: '-0.15em' }} />Save My NPCs
        </button>
      </div>

      {/* NTFY PUSH NOTIFICATIONS */}
      <div style={{ background: 'var(--glass-bg)', backdropFilter: 'var(--glass-blur)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--glass-border)', padding: '2rem', boxShadow: 'var(--glass-shadow)' }}>
        <div style={{ borderBottom: '1px solid var(--glass-border)', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
          <h4 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-color)' }}><FaGlyph name="fa-mobile-screen" size={22} style={{ marginRight: '0.5rem', verticalAlign: '-0.15em' }} />Admin Push Notifications (Ntfy)</h4>
          <p style={{ margin: '5px 0 0 0', color: 'var(--text-secondary)' }}>Receive critical system alerts and logs directly to your phone/desktop.</p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {ntfyTopic ? (
            <div style={{ background: 'rgba(0, 230, 118, 0.05)', borderLeft: '4px solid var(--color-success)', padding: '1rem', borderRadius: 'var(--radius-md)' }}>
              <div style={{ fontWeight: 700, color: 'var(--color-success)', marginBottom: '10px' }}><FaGlyph name="fa-circle-check" size={15} style={{ marginRight: '0.5rem', verticalAlign: '-0.15em' }} />Your Push Topic is Active</div>
              <div style={{ color: 'var(--text-primary)', marginBottom: '10px', fontSize: '1.1rem' }}>
                Topic Key: <strong style={{ userSelect: 'all', background: '#000', padding: '2px 8px', borderRadius: '4px', fontFamily: 'monospace' }}>{ntfyTopic}</strong>
              </div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: '1.4' }}>
                1. Download the <a href="https://ntfy.sh" target="_blank" rel="noreferrer" style={{ color: 'var(--accent-purple)' }}>Ntfy app</a> (iOS/Android) or use the web app.<br/>
                2. Tap "+" to subscribe to a new topic.<br/>
                3. Enter your unique Topic Key above. You will now receive system crashes and logs.
              </p>
              
              <div style={{ display: 'flex', gap: '10px', marginTop: '15px' }}>
                <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={testNtfy} disabled={actionLoading}>
                  <FaGlyph name="fa-bell" size={15} style={{ marginRight: '0.5rem', verticalAlign: '-0.15em' }} />Send Test Ping
                </button>
                <button className={`${styles.btn}`} onClick={generateNtfyKey} disabled={actionLoading} style={{ background: 'var(--glass-border)', color: 'var(--text-color)' }}>
                  <FaGlyph name="fa-rotate" size={15} style={{ marginRight: '0.5rem', verticalAlign: '-0.15em' }} />Regenerate Key
                </button>
              </div>

              <div style={{ marginTop: '20px', borderTop: '1px solid var(--glass-border)', paddingTop: '15px' }}>
                <h5 style={{ margin: '0 0 10px 0', color: 'var(--text-primary)' }}>System Subscriptions</h5>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', color: 'var(--text-color)', fontSize: '0.9rem' }}>
                  <input 
                    type="checkbox" 
                    checked={subscribeErrors} 
                    onChange={(e) => setSubscribeErrors(e.target.checked)} 
                    disabled={actionLoading}
                  />
                  Receive push notifications for API errors and crashes
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', color: 'var(--text-color)', fontSize: '0.9rem', marginTop: '8px' }}>
                  <input 
                    type="checkbox" 
                    checked={subscribeDowntimes} 
                    onChange={(e) => setSubscribeDowntimes(e.target.checked)} 
                    disabled={actionLoading}
                  />
                  Receive push notifications when players read downtimes
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', color: 'var(--text-color)', fontSize: '0.9rem', marginTop: '8px' }}>
                  <input
                    type="checkbox"
                    checked={subscribeNotes}
                    onChange={(e) => setSubscribeNotes(e.target.checked)}
                    disabled={actionLoading}
                  />
                  Receive push notifications when players read anonymous notes
                </label>
                
                <button className={`${styles.btn}`} onClick={saveNtfyPrefs} disabled={actionLoading} style={{ marginTop: '15px', background: 'var(--accent-purple)', color: '#fff', border: 'none' }}>
                  <FaGlyph name="fa-floppy-disk" size={15} style={{ marginRight: '0.5rem', verticalAlign: '-0.15em' }} />Save Ntfy Preferences
                </button>
              </div>
            </div>
          ) : (
            <div style={{ background: 'var(--glass-inset)', borderLeft: '4px solid var(--accent-purple)', padding: '1rem', borderRadius: 'var(--radius-md)' }}>
              <h4 style={{ margin: '0 0 10px 0', color: 'var(--text-primary)' }}>No Ntfy Key Configured</h4>
              <p style={{ margin: '0 0 15px 0', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Generate a unique key to start receiving backend server error logs and notifications on your mobile device.</p>
              <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={generateNtfyKey} disabled={actionLoading}>
                <FaGlyph name="fa-wand-magic-sparkles" size={15} style={{ marginRight: '0.5rem', verticalAlign: '-0.15em' }} />Generate Push Key
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ASSET TESTING AND ALLOWED CLANS SECTION */}
      <div style={{ background: 'var(--glass-bg)', backdropFilter: 'var(--glass-blur)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--glass-border)', padding: '2rem', boxShadow: 'var(--glass-shadow)' }}>
        <div
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', paddingBottom: uiToolsOpen ? '1.5rem' : 0, borderBottom: uiToolsOpen ? '1px solid var(--glass-border)' : 'none', marginBottom: uiToolsOpen ? '1.5rem' : 0, transition: 'all 0.3s' }}
          onClick={() => setUiToolsOpen(o => !o)}
        >
          <div>
            <h4 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-color)' }}><FaGlyph name="fa-palette" size={22} style={{ marginRight: '0.5rem', verticalAlign: '-0.15em' }} />Asset Testing and Allowed Clans</h4>
            <p style={{ margin: '5px 0 0 0', color: 'var(--text-secondary)' }}>Test character builders and view visual assets.</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <Link to="/make?test=1" className={`${styles.btn} ${styles.btnPrimary}`} style={{ textDecoration: 'none' }} onClick={(e) => e.stopPropagation()}>
              Test Character Build
            </Link>
            <span style={{ color: 'var(--text-secondary)', fontSize: '1.4rem', transition: 'transform 0.3s', transform: uiToolsOpen ? 'rotate(180deg)' : 'none' }}>▼</span>
          </div>
        </div>

        {uiToolsOpen && (
          <>
            {/* Live Clan Player Counts Row */}
            <div style={{
              background: 'var(--glass-inset)',
              border: '1px solid var(--glass-border)',
              borderRadius: 'var(--radius-md)',
              padding: '1.1rem 1.25rem',
              marginBottom: '1.75rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.85rem'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <FaGlyph name="fa-users" size={14} style={{ color: 'var(--accent-purple)' }} />
                  Clan Player Distribution
                </span>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Total: {totalKindredCount} player characters, excluding NPCs
                </span>
              </div>

              <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '0.65rem'
              }}>
                {sortedClanCounts.map(({ clan, count, color, hue }) => {
                  const logoUrl = symlogoWhite(clan);
                  return (
                    <div
                      key={clan}
                      onClick={() => {
                        const target = document.getElementById(`clan-row-${fileify(clan)}`);
                        if (target) {
                          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          target.style.transition = 'box-shadow 0.3s ease, border-color 0.3s ease';
                          target.style.boxShadow = `0 0 15px hsla(${hue}, 88%, 56%, 0.45)`;
                          target.style.borderColor = color;
                          setTimeout(() => {
                            target.style.boxShadow = '';
                            target.style.borderColor = '';
                          }, 1600);
                        }
                      }}
                      title={`${clan}: ${count} player characters`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.55rem',
                        background: 'rgba(255, 255, 255, 0.04)',
                        border: '1px solid rgba(255, 255, 255, 0.09)',
                        borderRadius: '24px',
                        padding: '0.35rem 0.75rem 0.35rem 0.5rem',
                        cursor: 'pointer',
                        boxShadow: '0 2px 6px rgba(0, 0, 0, 0.25)',
                        transition: 'transform 0.15s ease, background 0.15s ease, border-color 0.15s ease'
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.transform = 'translateY(-2px)';
                        e.currentTarget.style.borderColor = `${color}aa`;
                        e.currentTarget.style.background = 'rgba(255, 255, 255, 0.08)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.transform = 'translateY(0)';
                        e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.09)';
                        e.currentTarget.style.background = 'rgba(255, 255, 255, 0.04)';
                      }}
                    >
                      <img
                        src={logoUrl}
                        alt={clan}
                        style={{
                          width: '26px',
                          height: '26px',
                          objectFit: 'contain',
                          filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.6))'
                        }}
                      />
                      <span
                        style={{
                          fontSize: '1.15rem',
                          fontWeight: 800,
                          color: color,
                          textShadow: `0 0 10px hsla(${hue}, 88%, 56%, 0.35)`,
                          fontVariantNumeric: 'tabular-nums',
                          lineHeight: 1
                        }}
                      >
                        {count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <h5 style={{ color: 'var(--text-primary)', marginBottom: '0.25rem', fontSize: '1.2rem' }}>Clan Logos &amp; Availability</h5>
            <p style={{ margin: '0 0 1rem 0', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              Toggle which clans players can select in the character creator.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1.1fr repeat(4, 1fr) auto', gap: '1rem', alignItems: 'center', padding: '0 1rem', marginBottom: '0.5rem', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              <div>Clan</div>
              <div style={{ textAlign: 'center' }}>Symbol</div>
              <div style={{ textAlign: 'center' }}>Inverted</div>
              <div style={{ textAlign: 'center' }}>Text</div>
              <div style={{ textAlign: 'center' }}>Text Inverted</div>
              <div style={{ textAlign: 'center', minWidth: '70px' }}>Creator</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {CLAN_NAMES.map(clan => {
                const isDisabled = (disabledClans || []).includes(clan);
                return (
                  <div key={clan} id={`clan-row-${fileify(clan)}`} style={{ display: 'grid', gridTemplateColumns: '1.1fr repeat(4, 1fr) auto', gap: '1rem', alignItems: 'center', background: 'var(--glass-inset)', padding: '1rem', borderRadius: 'var(--radius-md)', border: `1px solid ${isDisabled ? 'rgba(255,82,82,0.35)' : 'var(--glass-border)'}` }}>
                    <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '1.05rem' }}>{clan}</div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '10px' }}>Symbol</div>
                      <img src={symlogo(clan)} alt={clan} style={{ width: '64px', height: '64px', objectFit: 'contain', opacity: isDisabled ? 0.4 : 1 }} />
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '10px' }}>Symbol (Inverted)</div>
                      <img src={symlogo(clan)} alt={clan} style={{ width: '64px', height: '64px', objectFit: 'contain', filter: 'invert(1)', opacity: isDisabled ? 0.4 : 1 }} />
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '10px' }}>Text</div>
                      <img src={textlogo(clan)} alt={`${clan} Text`} style={{ width: '100px', height: '64px', objectFit: 'contain', opacity: isDisabled ? 0.4 : 1 }} />
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '10px' }}>Text (Inverted)</div>
                      <img src={textlogo(clan)} alt={`${clan} Text`} style={{ width: '100px', height: '64px', objectFit: 'contain', filter: 'invert(1)', opacity: isDisabled ? 0.4 : 1 }} />
                    </div>

                    {/* Clan Creation Availability Toggle */}
                    <button
                      type="button"
                      onClick={() => toggleClanAvailability(clan)}
                      disabled={clanSaving || !disabledClans}
                      title={isDisabled ? `Enable ${clan} for character creation` : `Disable ${clan} for character creation`}
                      style={{
                        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', minWidth: '70px',
                        background: 'transparent', border: 'none', cursor: clanSaving ? 'wait' : 'pointer', padding: 0
                      }}
                    >
                      <div style={{ position: 'relative', width: '46px', height: '26px', background: isDisabled ? 'var(--glass-border)' : 'var(--color-success)', borderRadius: '26px', transition: 'background 0.3s ease' }}>
                        <div style={{ position: 'absolute', top: '3px', left: isDisabled ? '3px' : '23px', width: '20px', height: '20px', background: 'var(--text-color)', borderRadius: '50%', transition: 'left 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)' }} />
                      </div>
                      <span style={{ fontSize: '0.72rem', color: isDisabled ? 'var(--color-error)' : 'var(--color-success)', fontWeight: 700 }}>
                        {isDisabled ? 'Disabled' : 'Enabled'}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* System Tools */}
      <div style={{ background: 'var(--glass-bg)', backdropFilter: 'var(--glass-blur)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--glass-border)', padding: '2rem', boxShadow: 'var(--glass-shadow)', marginBottom: '2rem' }}>
        <div
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', paddingBottom: sysToolsOpen ? '1.5rem' : 0, borderBottom: sysToolsOpen ? '1px solid var(--glass-border)' : 'none', marginBottom: sysToolsOpen ? '1.5rem' : 0, transition: 'all 0.3s' }}
          onClick={() => setSysToolsOpen(o => !o)}
        >
          <div>
            <h4 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--text-color)' }}><FaGlyph name="fa-screwdriver-wrench" size={22} style={{ marginRight: '0.5rem', verticalAlign: '-0.15em' }} />System Tools</h4>
            <p style={{ margin: '5px 0 0 0', color: 'var(--text-secondary)' }}>Execute legacy background scripts and migrations.</p>
          </div>
          <span style={{ color: 'var(--text-secondary)', fontSize: '1.4rem', transition: 'transform 0.3s', transform: sysToolsOpen ? 'rotate(180deg)' : 'none' }}>▼</span>
        </div>
        
        {sysToolsOpen && (
          <>
            <div style={{ background: 'var(--glass-inset)', padding: '1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--text-primary)' }}>Run Database Migrations</div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '4px' }}>Execute legacy background scripts (avatars, retainers, rumors) to update schema or data structures.</div>
                </div>
                <button
                  onClick={runMigrations}
                  disabled={migrationRunning}
                  className={styles.btn}
                  style={{ background: 'var(--color-primary)', color: '#fff', border: 'none', fontWeight: 700 }}
                >
                  {migrationRunning ? 'Running...' : 'Run Migrations'}
                </button>
              </div>

              {(migrationRunning || migrationLogs.length > 0) && (
                <div style={{ marginTop: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    <span>Progress: {migrationProgress} / {migrationTotal}</span>
                    <span>{Math.round((migrationProgress / migrationTotal) * 100)}%</span>
                  </div>
                  <div style={{ width: '100%', height: '8px', background: 'var(--bg-lighter)', borderRadius: '4px', overflow: 'hidden', marginBottom: '1rem' }}>
                    <div style={{ height: '100%', background: migrationDone ? 'var(--color-success)' : 'var(--color-primary)', width: `${(migrationProgress / migrationTotal) * 100}%`, transition: 'width 0.3s ease' }} />
                  </div>
                  
                  <div style={{ 
                    background: '#0d1117', 
                    color: '#c9d1d9', 
                    fontFamily: 'monospace', 
                    fontSize: '0.85rem', 
                    padding: '1rem', 
                    borderRadius: '6px',
                    height: '200px',
                    overflowY: 'auto',
                    whiteSpace: 'pre-wrap',
                    border: '1px solid #30363d'
                  }}>
                    {migrationLogs.map((log, i) => (
                      <div key={i} style={{ color: log.includes('[ERROR]') || log.includes('[FATAL]') ? '#ff7b72' : log.includes('---') ? '#79c0ff' : 'inherit' }}>
                        {log}
                      </div>
                    ))}
                    {migrationRunning && <div style={{ color: '#8b949e', marginTop: '10px' }}>&gt; waiting for output...<span style={{ animation: 'blink 1s step-end infinite' }}>_</span></div>}
                  </div>
                </div>
              )}
            </div>

            {/* Media Migration Runner */}
            <div style={{ background: 'var(--glass-inset)', padding: '1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)', marginTop: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--text-primary)' }}>Run Media Migration</div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '4px' }}>Upload all legacy image BLOBs to the new media service while preserving original BLOBs.</div>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => runMediaMigration(false)}
                    disabled={mediaMigrationRunning}
                    className={styles.btn}
                    style={{ background: 'var(--color-primary)', color: '#fff', border: 'none', fontWeight: 700 }}
                  >
                    {mediaMigrationRunning ? 'Running...' : 'Run Media Migration'}
                  </button>
                  <button
                    onClick={() => runMediaMigration(true)}
                    disabled={mediaMigrationRunning}
                    className={styles.btn}
                    style={{ background: 'var(--accent-purple)', color: '#fff', border: 'none', fontWeight: 700 }}
                  >
                    {mediaMigrationRunning ? 'Running...' : 'Repair Broken CDN Media'}
                  </button>
                </div>
              </div>

              {(mediaMigrationRunning || mediaMigrationLogs.length > 0) && (
                <div style={{ marginTop: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    <span>Progress: {mediaMigrationProgress} / {mediaMigrationTotal}</span>
                    <span>{Math.round((mediaMigrationProgress / mediaMigrationTotal) * 100)}%</span>
                  </div>
                  <div style={{ width: '100%', height: '8px', background: 'var(--bg-lighter)', borderRadius: '4px', overflow: 'hidden', marginBottom: '1rem' }}>
                    <div style={{ height: '100%', background: mediaMigrationDone ? 'var(--color-success)' : 'var(--color-primary)', width: `${(mediaMigrationProgress / mediaMigrationTotal) * 100}%`, transition: 'width 0.3s ease' }} />
                  </div>
                  
                  <div style={{ 
                    background: '#0d1117', 
                    color: '#c9d1d9', 
                    fontFamily: 'monospace', 
                    fontSize: '0.85rem', 
                    padding: '1rem', 
                    borderRadius: '6px',
                    height: '200px',
                    overflowY: 'auto',
                    whiteSpace: 'pre-wrap',
                    border: '1px solid #30363d'
                  }}>
                    {mediaMigrationLogs.map((log, i) => (
                      <div key={i} style={{ color: typeof log === 'string' && (log.includes('[ERROR]') || log.includes('[FATAL]')) ? '#ff7b72' : typeof log === 'string' && log.includes('---') ? '#79c0ff' : 'inherit' }}>
                        {log}
                      </div>
                    ))}
                    {mediaMigrationRunning && <div style={{ color: '#8b949e', marginTop: '10px' }}>&gt; waiting for output...<span style={{ animation: 'blink 1s step-end infinite' }}>_</span></div>}
                  </div>
                </div>
              )}
            </div>

            {/* Avatar Thumbnail Backfill Runner */}
            <div style={{ background: 'var(--glass-inset)', padding: '1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)', marginTop: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--text-primary)' }}>Backfill Avatar Thumbnails</div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '4px' }}>Generate a small CDN image for every existing avatar that doesn't have one yet, so mobile pages stop downloading the full-size image for tiny avatars.</div>
                </div>
                <button
                  onClick={runAvatarThumbBackfill}
                  disabled={avatarThumbRunning}
                  className={styles.btn}
                  style={{ background: 'var(--color-primary)', color: '#fff', border: 'none', fontWeight: 700 }}
                >
                  {avatarThumbRunning ? 'Running...' : 'Backfill Thumbnails'}
                </button>
              </div>

              {(avatarThumbRunning || avatarThumbLogs.length > 0) && (
                <div style={{ marginTop: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    <span>Progress: {avatarThumbProgress} / {avatarThumbTotal}</span>
                    <span>{Math.round((avatarThumbProgress / avatarThumbTotal) * 100)}%</span>
                  </div>
                  <div style={{ width: '100%', height: '8px', background: 'var(--bg-lighter)', borderRadius: '4px', overflow: 'hidden', marginBottom: '1rem' }}>
                    <div style={{ height: '100%', background: avatarThumbDone ? 'var(--color-success)' : 'var(--color-primary)', width: `${(avatarThumbProgress / avatarThumbTotal) * 100}%`, transition: 'width 0.3s ease' }} />
                  </div>

                  <div style={{
                    background: '#0d1117',
                    color: '#c9d1d9',
                    fontFamily: 'monospace',
                    fontSize: '0.85rem',
                    padding: '1rem',
                    borderRadius: '6px',
                    height: '200px',
                    overflowY: 'auto',
                    whiteSpace: 'pre-wrap',
                    border: '1px solid #30363d'
                  }}>
                    {avatarThumbLogs.map((log, i) => (
                      <div key={i} style={{ color: typeof log === 'string' && (log.includes('[ERROR]') || log.includes('[FATAL]')) ? '#ff7b72' : typeof log === 'string' && log.includes('---') ? '#79c0ff' : 'inherit' }}>
                        {log}
                      </div>
                    ))}
                    {avatarThumbRunning && <div style={{ color: '#8b949e', marginTop: '10px' }}>&gt; waiting for output...<span style={{ animation: 'blink 1s step-end infinite' }}>_</span></div>}
                  </div>
                </div>
              )}
            </div>

            {/* Avatar BLOB-to-CDN Cleanup Runner */}
            <div style={{ background: 'var(--glass-inset)', padding: '1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)', marginTop: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--text-primary)' }}>Migrate Avatar BLOBs to CDN</div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '4px' }}>Upload any avatar still stored as raw bytes in the database to the image CDN, then clear those bytes. Avatars no longer fall back to database storage: CDN only, going forward.</div>
                </div>
                <button
                  onClick={runAvatarCdnCleanup}
                  disabled={avatarCdnRunning}
                  className={styles.btn}
                  style={{ background: 'var(--color-primary)', color: '#fff', border: 'none', fontWeight: 700 }}
                >
                  {avatarCdnRunning ? 'Running...' : 'Migrate to CDN'}
                </button>
              </div>

              {(avatarCdnRunning || avatarCdnLogs.length > 0) && (
                <div style={{ marginTop: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    <span>Progress: {avatarCdnProgress} / {avatarCdnTotal}</span>
                    <span>{Math.round((avatarCdnProgress / avatarCdnTotal) * 100)}%</span>
                  </div>
                  <div style={{ width: '100%', height: '8px', background: 'var(--bg-lighter)', borderRadius: '4px', overflow: 'hidden', marginBottom: '1rem' }}>
                    <div style={{ height: '100%', background: avatarCdnDone ? 'var(--color-success)' : 'var(--color-primary)', width: `${(avatarCdnProgress / avatarCdnTotal) * 100}%`, transition: 'width 0.3s ease' }} />
                  </div>

                  <div style={{
                    background: '#0d1117',
                    color: '#c9d1d9',
                    fontFamily: 'monospace',
                    fontSize: '0.85rem',
                    padding: '1rem',
                    borderRadius: '6px',
                    height: '200px',
                    overflowY: 'auto',
                    whiteSpace: 'pre-wrap',
                    border: '1px solid #30363d'
                  }}>
                    {avatarCdnLogs.map((log, i) => (
                      <div key={i} style={{ color: typeof log === 'string' && (log.includes('[ERROR]') || log.includes('[FATAL]')) ? '#ff7b72' : typeof log === 'string' && log.includes('---') ? '#79c0ff' : 'inherit' }}>
                        {log}
                      </div>
                    ))}
                    {avatarCdnRunning && <div style={{ color: '#8b949e', marginTop: '10px' }}>&gt; waiting for output...<span style={{ animation: 'blink 1s step-end infinite' }}>_</span></div>}
                  </div>
                </div>
              )}
            </div>
            {/* Database Backup */}
            <div style={{ background: 'var(--glass-inset)', padding: '1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)', marginTop: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', gap: '1rem', flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--text-primary)' }}>Database Backup</div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '4px' }}>Writes a gzipped SQL dump you can re-import through phpMyAdmin. <b>Game data</b> skips the image tables and takes seconds; <b>full</b> includes every stored image and is far larger. Take a full one before anything risky.</div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    onClick={() => runBackup(false)}
                    disabled={backupRunning}
                    className={styles.btn}
                    style={{ background: 'var(--color-primary)', color: '#fff', border: 'none', fontWeight: 700, whiteSpace: 'nowrap' }}
                  >
                    {backupRunning ? 'Running...' : 'Backup game data'}
                  </button>
                  <button
                    onClick={() => runBackup(true)}
                    disabled={backupRunning}
                    className={styles.btn}
                    style={{ whiteSpace: 'nowrap' }}
                  >
                    Full backup
                  </button>
                </div>
              </div>

              {(backupRunning || backupLogs.length > 0) && (
                <div style={{ marginTop: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    <span>Tables: {backupProgress} / {backupTotal}</span>
                    <span>{Math.round((backupProgress / backupTotal) * 100)}%</span>
                  </div>
                  <div style={{ width: '100%', height: '8px', background: 'var(--bg-lighter)', borderRadius: '4px', overflow: 'hidden', marginBottom: '1rem' }}>
                    <div style={{ height: '100%', background: backupDone ? 'var(--color-success)' : 'var(--color-primary)', width: `${(backupProgress / backupTotal) * 100}%`, transition: 'width 0.3s ease' }} />
                  </div>

                  <div style={{
                    background: '#0d1117',
                    color: '#c9d1d9',
                    fontFamily: 'monospace',
                    fontSize: '0.85rem',
                    padding: '1rem',
                    borderRadius: '6px',
                    height: '200px',
                    overflowY: 'auto',
                    whiteSpace: 'pre-wrap',
                    border: '1px solid #30363d'
                  }}>
                    {backupLogs.map((log, i) => (
                      <div key={i} style={{ color: typeof log === 'string' && (log.includes('[Error]') || log.includes('[FATAL]')) ? '#ff7b72' : typeof log === 'string' && log.includes('---') ? '#79c0ff' : 'inherit' }}>
                        {log}
                      </div>
                    ))}
                    {backupRunning && <div style={{ color: '#8b949e', marginTop: '10px' }}>&gt; waiting for output...<span style={{ animation: 'blink 1s step-end infinite' }}>_</span></div>}
                  </div>
                </div>
              )}

              {backupList.length > 0 && (
                <div style={{ marginTop: '1.25rem' }}>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>Available backups (newest first)</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    {backupList.slice(0, 8).map((b) => (
                      <div key={b.file} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', background: 'var(--bg-lighter)', borderRadius: '6px', padding: '0.6rem 0.9rem', fontSize: '0.85rem' }}>
                        <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <span style={{ fontFamily: 'monospace' }}>{b.file}</span>
                          {b.partial && <span title="Images stored in the database are not included" style={{ marginLeft: '8px', color: 'var(--color-warning, #d29922)', fontSize: '0.75rem', fontWeight: 700 }}>PARTIAL</span>}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', whiteSpace: 'nowrap' }}>
                          <span style={{ color: 'var(--text-secondary)' }}>{formatBytes(b.size)}</span>
                          <span style={{ color: 'var(--text-secondary)' }}>{formatAthensDateTime(b.created_at)}</span>
                          <a
                            href={`${api.defaults.baseURL || import.meta.env.VITE_API_URL || ''}/admin/backups/${encodeURIComponent(b.file)}`}
                            style={{ color: 'var(--color-primary)', fontWeight: 700, textDecoration: 'none' }}
                          >
                            Download
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Schema Versions */}
            <div style={{ background: 'var(--glass-inset)', padding: '1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)', marginTop: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--text-primary)' }}>Schema Versions</div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '4px' }}>
                    Every change made to the database structure, in order, with the date it was applied. This is the same record stored in the <code>schema_migrations</code> table, so you can also read it directly in phpMyAdmin.
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button
                    onClick={runSchemaMigrations}
                    className={styles.btn}
                    style={{ whiteSpace: 'nowrap' }}
                    disabled={schemaRunning || !schema?.pending}
                    title="Apply every PENDING migration below, in order (same as npm run migrate)"
                  >
                    {schemaRunning ? 'Running...' : `Run pending${schema?.pending ? ` (${schema.pending})` : ''}`}
                  </button>
                  <button onClick={loadSchema} className={styles.btn} style={{ whiteSpace: 'nowrap' }}>Refresh</button>
                </div>
              </div>

              {schemaRunMsg && (
                <div style={{ marginTop: '0.75rem', fontSize: '0.85rem', color: schemaRunMsg.ok ? 'var(--color-success)' : 'var(--color-error)' }}>
                  {schemaRunMsg.text}
                </div>
              )}

              {schema && (
                <div style={{ marginTop: '1rem' }}>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.6rem' }}>
                    Database <b>{schema.database}</b>: {schema.versions.filter(v => v.applied).length} applied
                    {schema.pending > 0 && <span style={{ color: 'var(--color-warning, #d29922)', fontWeight: 700 }}>, {schema.pending} pending</span>}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: '320px', overflowY: 'auto' }}>
                    {schema.versions.map((v) => (
                      <div key={v.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', background: 'var(--bg-lighter)', borderRadius: '6px', padding: '0.55rem 0.9rem', fontSize: '0.85rem' }}>
                        <span style={{ fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.name}</span>
                        {v.applied ? (
                          <span style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{formatAthensDateTime(v.applied_at)}</span>
                        ) : (
                          <span style={{ color: 'var(--color-warning, #d29922)', fontWeight: 700, whiteSpace: 'nowrap' }}>PENDING</span>
                        )}
                      </div>
                    ))}
                    {schema.orphaned.map((o) => (
                      <div key={o.name} title="Recorded as applied, but the migration file is no longer in the codebase" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', background: 'var(--bg-lighter)', borderRadius: '6px', padding: '0.55rem 0.9rem', fontSize: '0.85rem', opacity: 0.65 }}>
                        <span style={{ fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {o.name} <span style={{ fontStyle: 'italic' }}>(no file)</span>
                        </span>
                        <span style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{formatAthensDateTime(o.applied_at)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* DANGER ZONE */}
      <div style={{ background: 'rgba(255, 82, 82, 0.04)', backdropFilter: 'var(--glass-blur)', borderRadius: 'var(--radius-lg)', border: '2px solid rgba(255,82,82,0.3)', padding: '2rem', boxShadow: '0 0 30px rgba(255,82,82,0.08)' }}>
        <div
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', paddingBottom: dangerOpen ? '1.5rem' : 0, borderBottom: dangerOpen ? '1px solid rgba(255,82,82,0.2)' : 'none', marginBottom: dangerOpen ? '1.5rem' : 0, transition: 'all 0.3s' }}
          onClick={() => setDangerOpen(o => !o)}
        >
          <div>
            <h4 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--color-error)' }}><FaGlyph name="fa-triangle-exclamation" size={22} style={{ marginRight: '0.5rem', verticalAlign: '-0.15em' }} />Danger Zone</h4>
            <p style={{ margin: '5px 0 0 0', color: 'var(--text-secondary)', fontSize: '0.88rem' }}>Destructive operations. Each action requires confirmation.</p>
          </div>
          <span style={{ color: 'var(--color-error)', fontSize: '1.4rem', transition: 'transform 0.3s', transform: dangerOpen ? 'rotate(180deg)' : 'none' }}>▼</span>
        </div>

        {dangerOpen && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ background: 'var(--glass-inset)', padding: '1rem', borderRadius: 'var(--radius-md)', border: '1px solid rgba(255,82,82,0.2)' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Enter PIN to unlock destructive actions:</span>
                <input 
                  type="password" 
                  className={styles.input} 
                  style={{ maxWidth: '200px' }}
                  value={dangerPin} 
                  onChange={e => setDangerPin(e.target.value)} 
                  placeholder="PIN" 
                />
              </label>
            </div>

            {/* Wipe Resolved Downtimes */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--glass-inset)', borderRadius: 'var(--radius-md)', padding: '1.2rem 1.5rem', border: '1px solid rgba(255,82,82,0.2)' }}>
              <div>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}><FaGlyph name="fa-trash" size={15} style={{ marginRight: '0.5rem', verticalAlign: '-0.15em' }} />Wipe Resolved Downtimes</div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Permanently deletes all downtimes with status "resolved" or "Resolved in scene" older than 30 days.</div>
              </div>
              <button
                type="button"
                className={styles.btn}
                style={{ background: 'rgba(255,82,82,0.15)', border: '1px solid var(--color-error)', color: 'var(--color-error)', fontWeight: 700, minWidth: '140px', flexShrink: 0, opacity: dangerPin !== '2151' ? 0.5 : 1, cursor: dangerPin !== '2151' ? 'not-allowed' : 'pointer' }}
                onClick={dangerWipeDowntimes}
                disabled={dangerLoading || dangerPin !== '2151'}
              >
                {dangerLoading ? '…' : 'Wipe Records'}
              </button>
            </div>

            {/* Clear Dice Logs */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--glass-inset)', borderRadius: 'var(--radius-md)', padding: '1.2rem 1.5rem', border: '1px solid rgba(255,82,82,0.2)' }}>
              <div>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '4px' }}><FaGlyph name="fa-dice" size={15} style={{ marginRight: '0.5rem', verticalAlign: '-0.15em' }} />Clear All Dice Logs</div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Permanently deletes all dice roll records across all characters. Stats charts will be reset.</div>
              </div>
              <button
                type="button"
                className={styles.btn}
                style={{ background: 'rgba(255,82,82,0.15)', border: '1px solid var(--color-error)', color: 'var(--color-error)', fontWeight: 700, minWidth: '140px', flexShrink: 0, opacity: dangerPin !== '2151' ? 0.5 : 1, cursor: dangerPin !== '2151' ? 'not-allowed' : 'pointer' }}
                onClick={dangerClearDice}
                disabled={dangerLoading || dangerPin !== '2151'}
              >
                {dangerLoading ? '…' : 'Clear Dice Logs'}
              </button>
            </div>
          </div>
        )}
      </div>

      </div>
    </Skeleton>
  );
}