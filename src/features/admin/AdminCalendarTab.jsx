import React, { useState, useEffect, useMemo, useCallback } from 'react';
import api, { formatApiError } from '../../core/api';
import { formatEuDate } from '../../utils/dateFormatter';
import { MIN_MEMBERS } from '../../data/coterieRules';
import styles from '../../styles/Admin.module.css';
import CasinoDaysEditor, { CAROL_DAYS, SKI_DAYS } from './CasinoDaysEditor';

const DEFAULT_CLANS = [
  'Ventrue', 'Brujah', 'Toreador', 'Tremere', 'Malkavian',
  'Nosferatu', 'Gangrel', 'Lasombra', 'Banu Haqim', 'Ministry',
  'Hecata', 'Ravnos', 'Tzimisce', 'Salubri', 'Thin Blood'
];

const DEFAULT_MOCK_NAMES = [
  'Lord Nathaniel Vance', 'Kallisto Vane', 'Julian Mercer', 'Helena Cross',
  'Damian Thorne', 'Sophia Drake', 'Victor Sterling', 'Kassandra Bell',
  'Nikolaos Karas', 'Valeria Ross', 'Marcus Blackwood', 'Elena Frost',
  'Caius Rhodes', 'Cassandra Croft', 'Evander Blake', 'Seraphina Mortis',
  'Dimitris Loukas', 'Aurelia Vex', 'Constantine Ward', 'Iris Sterling'
];

// One open Blood Hunt and its end date, editable from the Calendar.
// One dated thing with an editable end: a Blood Hunt, a dormant coterie's deadline.
// onClear is optional (a coterie deadline can move but not disappear).
function EndDateRow({ name, detail, value, label, onSave, onClear }) {
  const toLocal = (d) => {
    if (!d) return '';
    const t = new Date(d);
    return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };
  const [local, setLocal] = useState(toLocal(value));
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', fontSize: '0.82rem' }}>
      <span style={{ fontWeight: 700, color: 'var(--text-primary)', minWidth: '10rem' }}>{name}</span>
      <span style={{ color: 'var(--text-secondary)' }}>{detail}</span>
      <input type="datetime-local" value={local} onChange={e => setLocal(e.target.value)} className={styles.input} style={{ width: 'auto', padding: '4px 6px' }} aria-label={label} />
      <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => onSave(local)} style={{ padding: '4px 10px', fontSize: '0.78rem' }}>Save end</button>
      {value && onClear && <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={onClear} style={{ padding: '4px 10px', fontSize: '0.78rem' }}>No end</button>}
    </div>
  );
}

function cleanTitle(title) {
  if (!title) return '';
  return title
    .replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '')
    .replace(/modern\s*day\s*event/gi, 'Elysium')
    .replace(/[-—]/g, ':')
    .trim();
}

function formatDateForInput(d) {
  if (!d) return '';
  const dateObj = new Date(d);
  if (isNaN(dateObj.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  const yyyy = dateObj.getFullYear();
  const mm = pad(dateObj.getMonth() + 1);
  const dd = pad(dateObj.getDate());
  const hh = pad(dateObj.getHours());
  const min = pad(dateObj.getMinutes());
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

function formatDateOnly(d) {
  if (!d) return '';
  const dateObj = new Date(d);
  if (isNaN(dateObj.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  const yyyy = dateObj.getFullYear();
  const mm = pad(dateObj.getMonth() + 1);
  const dd = pad(dateObj.getDate());
  return `${yyyy}-${mm}-${dd}`;
}

function parseFlexibleDate(str) {
  if (!str) return '';
  const trimmed = str.trim();
  // Match YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})[\/\.-](\d{1,2})[\/\.-](\d{1,2})$/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  // Match DD/MM/YYYY
  const euMatch = trimmed.match(/^(\d{1,2})[\/\.-](\d{1,2})[\/\.-](\d{4})$/);
  if (euMatch) {
    const [, d, m, y] = euMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const d = new Date(trimmed);
  if (!isNaN(d.getTime())) {
    return formatDateOnly(d);
  }
  return '';
}

export default function AdminCalendarTab() {
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Events state
  const [events, setEvents] = useState([]);
  const [liveSessions, setLiveSessions] = useState([]); // Live Session records, shown as read-only markers
  const [selectedEventId, setSelectedEventId] = useState(null);
  const [casinoDays, setCasinoDays] = useState([]); // Mike's Casino (snow game), edited by CasinoDaysEditor below
  const onCasinoDays = useCallback((d) => setCasinoDays(d), []);
  const [carolDays, setCarolDays] = useState([]); // Κάλαντα (snow game), edited by the second editor below
  const onCarolDays = useCallback((d) => setCarolDays(d), []);
  const [skiDays, setSkiDays] = useState([]); // Κατάβαση στην Πάρνηθα (snow game), the third editor
  const onSkiDays = useCallback((d) => setSkiDays(d), []);
  // The Helpers' strike (snow game): its dates on the calendar, set in Admin > Snow.
  const [strikeDays, setStrikeDays] = useState({});
  const [marketDays, setMarketDays] = useState({}); // the snow stock market: opens / Santa Caine closes it (Admin > Snow)
  useEffect(() => {
    const day = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Athens' }).format(new Date(ms));
    api.get('/admin/snow/live').then(({ data: { strike: k, market: mk } }) => {
      if (mk) setMarketDays(day(mk.open_ms) === day(mk.close_ms - 1) ? { [day(mk.open_ms)]: 'market' } : { [day(mk.open_ms)]: 'market opens', [day(mk.close_ms - 1)]: 'Santa Caine' });
      if (k) setStrikeDays({ [day(k.open_ms)]: 'union opens', [day(k.from_ms)]: 'strike starts', [day(k.until_ms - 1)]: 'strike ends', ...(day(k.from_ms) === day(k.until_ms - 1) ? { [day(k.from_ms)]: 'strike' } : {}), ...(k.close_ms > k.until_ms && day(k.close_ms - 1) !== day(k.until_ms - 1) ? { [day(k.close_ms - 1)]: 'Elysium closes' } : {}) });
    }).catch(() => {});
  }, []);
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventDescription, setEventDescription] = useState('');
  const [eventIsElysium, setEventIsElysium] = useState(false);
  const [eventElysiumName, setEventElysiumName] = useState(''); // the Keeper's name for it (Court Actions)
  const [bloodHunts, setBloodHunts] = useState([]); // open hunts; their end dates are calendar markers
  const [dormantCoteries, setDormantCoteries] = useState([]); // their dissolution deadlines are calendar markers
  const [savingEvent, setSavingEvent] = useState(false);

  // Downtimes state (Single active)
  const [downtimeOpening, setDowntimeOpening] = useState('');
  const [downtimeDeadline, setDowntimeDeadline] = useState('');
  const [downtimePhase, setDowntimePhase] = useState('standard');
  const [projectDeadline, setProjectDeadline] = useState('');
  const [bannerCountdown, setBannerCountdown] = useState(''); // global banner countdown (datetime-local); same setting the Master tab edits
  const [massReleaseDate, setMassReleaseDate] = useState('');
  const [massReleaseMode, setMassReleaseMode] = useState(false);
  const [savingDt, setSavingDt] = useState(false);

  // Multiple Downtime Cycles state
  const [dtCycles, setDtCycles] = useState([]);
  const [activeCycleId, setActiveCycleId] = useState(null);
  const [bulkPasteOpen, setBulkPasteOpen] = useState(false);
  const [bulkPasteText, setBulkPasteText] = useState('');
  const [savingCycles, setSavingCycles] = useState(false);

  // New Cycle quick add form
  const [newCycleTitle, setNewCycleTitle] = useState('');
  const [newCycleOpening, setNewCycleOpening] = useState('');
  const [newCycleClosing, setNewCycleClosing] = useState('');

  // RSVP state
  const [rsvpEnabled, setRsvpEnabled] = useState(true);
  const [rsvpCount, setRsvpCount] = useState(18);
  const [rsvpMaybeCount, setRsvpMaybeCount] = useState(3);
  const [rsvpList, setRsvpList] = useState([]);
  const [availableChars, setAvailableChars] = useState([]);
  const [savingRsvp, setSavingRsvp] = useState(false);

  // Comms calendar state (Default to October 2026 or active chronicle month)
  const [currentMonth, setCurrentMonth] = useState(() => new Date(2026, 9, 1));
  const [chatSchedule, setChatSchedule] = useState({});
  const [commsLoading, setCommsLoading] = useState(false);

  const showFeedback = (message, isError = false) => {
    if (isError) {
      setErr(message);
      setMsg('');
    } else {
      setMsg(message);
      setErr('');
      setTimeout(() => setMsg(''), 4000);
    }
  };

  // The calendar is the source of truth for every downtime date, and the Downtimes tab edits the
  // same values: after any save, re-read both so this view shows what the server now holds.
  const applyDowntimeConfig = (dtData) => {
    setDowntimeOpening(formatDateOnly(dtData.downtime_opening) || '');
    setDowntimeDeadline(formatDateOnly(dtData.downtime_deadline) || '');
    setDowntimePhase(dtData.downtime_active_phase || 'standard');
    setProjectDeadline(formatDateOnly(dtData.project_deadline) || '');
    setMassReleaseDate(formatDateForInput(dtData.downtime_mass_release_date) || '');
    setMassReleaseMode(dtData.downtime_mass_release_mode === 'true');
  };

  const reloadDowntimeSchedule = async () => {
    const [dtRes, cyclesRes] = await Promise.all([
      api.get('/downtimes/config'),
      api.get('/admin/downtimes/cycles'),
    ]);
    applyDowntimeConfig(dtRes.data || {});
    setDtCycles(cyclesRes.data?.cycles || []);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const [eventsRes, dtRes, commsRes, rsvpRes, cyclesRes, sessionsRes] = await Promise.all([
        api.get('/admin/events').catch(() => ({ data: { events: [] } })),
        api.get('/downtimes/config').catch(() => ({ data: {} })),
        api.get('/admin/comms/config').catch(() => ({ data: { schedule: {} } })),
        api.get('/admin/events/rsvp').catch(() => ({ data: { config: null, roster: [] } })),
        api.get('/admin/downtimes/cycles').catch(() => ({ data: { cycles: [] } })),
        api.get('/admin/live-sessions').catch(() => ({ data: { sessions: [] } }))
      ]);
      api.get('/admin/blood-hunts').then(({ data }) => setBloodHunts(data.hunts || [])).catch(() => setBloodHunts([]));
      loadDormantCoteries();
      api.get('/system/banner').then(({ data }) => setBannerCountdown(data.banner_countdown || '')).catch(() => {});

      const loadedEvents = eventsRes.data?.events || [];
      setEvents(loadedEvents);
      setLiveSessions(sessionsRes.data?.sessions || []);

      // Downtimes config
      const dtData = dtRes.data || {};
      applyDowntimeConfig(dtData);

      // Multiple DT Cycles
      const loadedCycles = cyclesRes.data?.cycles || [];
      setDtCycles(loadedCycles);

      // Comms schedule
      setChatSchedule(commsRes.data?.schedule || {});

      // Roster and RSVP
      const roster = rsvpRes.data?.roster || [];
      setAvailableChars(roster);

      const rsvpCfg = rsvpRes.data?.config;
      if (rsvpCfg) {
        setRsvpEnabled(rsvpCfg.enabled !== false);
        setRsvpCount(Number(rsvpCfg.count) || 18);
        setRsvpMaybeCount(Number(rsvpCfg.maybeCount) || 3);
        if (Array.isArray(rsvpCfg.attendees) && rsvpCfg.attendees.length > 0) {
          setRsvpList(rsvpCfg.attendees);
        } else {
          generateInitialAttendees(roster, Number(rsvpCfg.count) || 18, Number(rsvpCfg.maybeCount) || 3);
        }
      } else {
        generateInitialAttendees(roster, 18, 3);
      }

      // Pick next upcoming event
      const now = new Date();
      const upcoming = loadedEvents.find(e => new Date(e.date) >= now) || loadedEvents[0];
      if (upcoming) {
        setSelectedEventId(upcoming.id);
        setEventTitle(cleanTitle(upcoming.title) || '');
        setEventDate(formatDateForInput(upcoming.date));
        setEventDescription(upcoming.description || '');
        setEventIsElysium(!!upcoming.is_elysium);
        setEventElysiumName(upcoming.elysium_name || '');

        const uDate = new Date(upcoming.date);
        if (!isNaN(uDate.getTime())) {
          setCurrentMonth(new Date(uDate.getFullYear(), uDate.getMonth(), 1));
        }
      }
    } catch (e) {
      console.error('[AdminCalendarTab] Failed loading calendar data', e);
      showFeedback(formatApiError(e, 'Failed to load calendar data'), true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Sync selected event form when user changes selection
  const handleSelectEvent = (id) => {
    const ev = events.find(e => e.id === Number(id));
    if (!ev) return;
    setSelectedEventId(ev.id);
    setEventTitle(cleanTitle(ev.title) || '');
    setEventDate(formatDateForInput(ev.date));
    setEventDescription(ev.description || '');
    setEventIsElysium(!!ev.is_elysium);
    setEventElysiumName(ev.elysium_name || '');

    const evDate = new Date(ev.date);
    if (!isNaN(evDate.getTime())) {
      setCurrentMonth(new Date(evDate.getFullYear(), evDate.getMonth(), 1));
    }
  };

  const nextUpcomingEvent = useMemo(() => {
    const now = new Date();
    const sorted = [...events].sort((a, b) => new Date(a.date) - new Date(b.date));
    return sorted.find(e => new Date(e.date) >= now) || sorted[0] || null;
  }, [events]);

  const activeEvent = useMemo(() => {
    if (selectedEventId) {
      return events.find(e => e.id === selectedEventId) || nextUpcomingEvent;
    }
    return nextUpcomingEvent;
  }, [events, selectedEventId, nextUpcomingEvent]);

  // Generator for mock RSVPs
  const generateInitialAttendees = (roster, confirmedNum, maybeNum) => {
    const total = confirmedNum + maybeNum;
    const generated = [];
    const usedNames = new Set();

    for (let i = 0; i < total; i++) {
      let charName = '';
      let clanName = '';
      let playerName = '';

      if (i < roster.length && roster[i]) {
        charName = roster[i].name;
        clanName = roster[i].clan || DEFAULT_CLANS[i % DEFAULT_CLANS.length];
        playerName = roster[i].display_name || 'Kindred Player';
      } else {
        const pickName = DEFAULT_MOCK_NAMES[i % DEFAULT_MOCK_NAMES.length];
        charName = usedNames.has(pickName) ? `${pickName} II` : pickName;
        clanName = DEFAULT_CLANS[i % DEFAULT_CLANS.length];
        playerName = `Storyteller Cast ${i + 1}`;
      }
      usedNames.add(charName);

      const isMaybe = i >= confirmedNum;
      generated.push({
        id: `rsvp_${i + 1}`,
        name: charName,
        clan: clanName,
        player: playerName,
        status: isMaybe ? 'Maybe' : 'Attending',
        timeAgo: `${(i % 5) + 1} days ago`
      });
    }
    setRsvpList(generated);
  };

  const handleShuffleRsvp = () => {
    const totalConfirmed = Number(rsvpCount) || 12;
    const totalMaybe = Number(rsvpMaybeCount) || 3;
    const shuffledRoster = [...availableChars].sort(() => 0.5 - Math.random());
    generateInitialAttendees(shuffledRoster, totalConfirmed, totalMaybe);
    showFeedback('RSVP attendee list regenerated');
  };

  // Save Event updates
  const handleSaveEvent = async (e) => {
    if (e) e.preventDefault();
    if (!activeEvent || !activeEvent.id) return;
    setSavingEvent(true);
    try {
      await api.patch(`/admin/events/${activeEvent.id}`, {
        title: eventTitle,
        date_string: eventDate,
        description: eventDescription,
        is_elysium: eventIsElysium,
        ...(eventIsElysium ? { elysium_name: eventElysiumName } : {})
      });
      showFeedback('Event updated successfully');
      setEvents(prev => prev.map(ev => {
        if (ev.id === activeEvent.id) {
          return { ...ev, title: eventTitle, date: new Date(eventDate), description: eventDescription, is_elysium: eventIsElysium ? 1 : 0, elysium_name: eventIsElysium ? eventElysiumName : ev.elysium_name };
        }
        return ev;
      }));
    } catch (error) {
      console.error('[AdminCalendarTab] Event update failed', error);
      showFeedback(formatApiError(error, 'Failed to update event'), true);
    } finally {
      setSavingEvent(false);
    }
  };

  // Auto calculate DT close (Sunday 1 week before event)
  const handleAutoCalculateDtClose = async () => {
    if (!activeEvent || !activeEvent.date) {
      showFeedback('No event selected to calculate downtime close date', true);
      return;
    }
    const evDate = new Date(activeEvent.date);
    if (isNaN(evDate.getTime())) {
      showFeedback('Invalid event date', true);
      return;
    }

    const dayOfWeek = evDate.getDay();
    const daysToSubtract = dayOfWeek === 0 ? 7 : dayOfWeek;
    const calculatedClose = new Date(evDate.getFullYear(), evDate.getMonth(), evDate.getDate() - daysToSubtract);

    const closeStr = formatDateOnly(calculatedClose);
    setDowntimeDeadline(closeStr);

    setSavingDt(true);
    try {
      await api.post('/admin/downtimes/config', {
        downtime_opening: downtimeOpening || null,
        downtime_deadline: closeStr,
        downtime_active_phase: downtimePhase
      });
      await reloadDowntimeSchedule();
      showFeedback(`Downtime close set to Sunday ${formatEuDate(closeStr)} (1 week before ${cleanTitle(activeEvent.title)})`);
    } catch (error) {
      console.error('[AdminCalendarTab] Auto DT save failed', error);
      showFeedback(formatApiError(error, 'Failed to auto save downtime deadline'), true);
    } finally {
      setSavingDt(false);
    }
  };

  // Save Downtimes manually
  const handleSaveDowntimes = async () => {
    setSavingDt(true);
    try {
      await api.post('/admin/downtimes/config', {
        downtime_opening: downtimeOpening || null,
        downtime_deadline: downtimeDeadline || null,
        project_deadline: projectDeadline || null,
        downtime_mass_release_date: massReleaseDate || null,
        downtime_active_phase: downtimePhase
      });
      await reloadDowntimeSchedule();
      showFeedback('Downtime schedule saved');
    } catch (error) {
      console.error('[AdminCalendarTab] Downtimes save failed', error);
      showFeedback(formatApiError(error, 'Failed to save downtime configuration'), true);
    } finally {
      setSavingDt(false);
    }
  };

  // Save RSVP settings
  const handleSaveRsvp = async () => {
    setSavingRsvp(true);
    try {
      const configPayload = {
        enabled: rsvpEnabled,
        count: Number(rsvpCount),
        maybeCount: Number(rsvpMaybeCount),
        eventId: activeEvent ? activeEvent.id : null,
        attendees: rsvpList
      };
      await api.post('/admin/events/rsvp', configPayload);
      showFeedback('Fake RSVP configuration saved');
    } catch (error) {
      console.error('[AdminCalendarTab] RSVP save failed', error);
      showFeedback(formatApiError(error, 'Failed to save RSVP configuration'), true);
    } finally {
      setSavingRsvp(false);
    }
  };

  // Multiple Downtime Cycles Management
  const handleSaveCycles = async (updatedCycles, activeId = null) => {
    setSavingCycles(true);
    try {
      await api.post('/admin/downtimes/cycles', {
        cycles: updatedCycles,
        activeCycleId: activeId
      });
      // Server may have moved the live dates (and computed release dates): show its version.
      await reloadDowntimeSchedule();
      if (activeId) {
        setActiveCycleId(activeId);
        const active = updatedCycles.find(c => c.id === activeId);
        if (active) {
          if (active.opening_date) setDowntimeOpening(active.opening_date);
          if (active.closing_date) setDowntimeDeadline(active.closing_date);
        }
      }
      showFeedback('Downtime cycles saved successfully');
    } catch (error) {
      console.error('[AdminCalendarTab] Save cycles failed', error);
      showFeedback(formatApiError(error, 'Failed to save downtime cycles'), true);
    } finally {
      setSavingCycles(false);
    }
  };

  const handleSetActiveCycle = async (cycle) => {
    setActiveCycleId(cycle.id);
    setDowntimeOpening(cycle.opening_date || '');
    setDowntimeDeadline(cycle.closing_date || '');
    await handleSaveCycles(dtCycles, cycle.id);
    showFeedback(`Active cycle set to ${cycle.title}`);
  };

  const handleDeleteCycle = async (id) => {
    const next = dtCycles.filter(c => c.id !== id);
    await handleSaveCycles(next);
  };

  // Releasing before the deadline ends would hand out resolutions while players are still submitting.
  const releaseBeforeClose = (cycle) => Boolean(cycle.release_date && cycle.closing_date && cycle.release_date.slice(0, 16) <= `${cycle.closing_date}T23:59`);

  // Inline edit of a cycle in the table. If it is the live cycle, the server moves the live dates too.
  const updateCycle = async (id, changes) => {
    const next = dtCycles.map(c => (c.id === id ? { ...c, ...changes } : c));
    await handleSaveCycles(next);
  };

  const handleAddSingleCycle = async (e) => {
    if (e) e.preventDefault();
    if (!newCycleTitle || !newCycleClosing) {
      showFeedback('Title and Closing date are required', true);
      return;
    }
    const newCycle = {
      id: `cycle_${Date.now()}`,
      title: cleanTitle(newCycleTitle),
      opening_date: newCycleOpening || null,
      closing_date: newCycleClosing,
      status: 'scheduled'
    };
    const next = [...dtCycles, newCycle];
    await handleSaveCycles(next);
    setNewCycleTitle('');
    setNewCycleOpening('');
    setNewCycleClosing('');
  };

  // Auto Generate all DT Cycles from chronicle events (Modern Day events only)
  // Rules (user, 2026-11-02): past-time events get no cycle; a cycle closes the Sunday before its
  // event, or 2 weeks before when a past-time event falls inside it. Ghoul upkeep (closing day
  // 20:00) and release (next day 10:00) are filled in by the server.
  const handleAutoGenerateCycles = async () => {
    const isPast = (e) => /past time/i.test(e.title || '');
    const pastDates = events.filter((e) => e.date && isPast(e)).map((e) => new Date(e.date));
    const today = formatDateOnly(new Date());
    const sorted = [...events]
      .filter(e => e.date && !isPast(e))
      .sort((a, b) => new Date(a.date) - new Date(b.date));
    if (sorted.length === 0) {
      showFeedback('No chronicle events found to generate cycles from', true);
      return;
    }

    const generated = [];
    for (let i = 0; i < sorted.length; i++) {
      const ev = sorted[i];
      const evDate = new Date(ev.date);
      const dayOfWeek = evDate.getDay();
      const prevDate = i > 0 ? new Date(sorted[i - 1].date) : null;
      const pastInside = prevDate && pastDates.some((d) => d > prevDate && d < evDate);
      const daysToSubtract = (dayOfWeek === 0 ? 7 : dayOfWeek) + (pastInside ? 7 : 0);
      const closeObj = new Date(evDate.getFullYear(), evDate.getMonth(), evDate.getDate() - daysToSubtract);
      const closeStr = formatDateOnly(closeObj);

      // Opening date: Sunday after previous event, or 14 days before close date for the first event
      let openStr = '';
      if (i === 0) {
        const openObj = new Date(closeObj.getFullYear(), closeObj.getMonth(), closeObj.getDate() - 14);
        openStr = formatDateOnly(openObj);
      } else {
        const prevEv = sorted[i - 1];
        const prevDate = new Date(prevEv.date);
        const prevSunday = new Date(prevDate.getFullYear(), prevDate.getMonth(), prevDate.getDate() + 1);
        openStr = formatDateOnly(prevSunday);
      }

      if (openStr > closeStr) {
        // Skip events that fall in the same weekend or before close (e.g. Grand Event Day 2)
        continue;
      }

      generated.push({
        id: `event_cycle_${ev.id}`,
        title: `DT Cycle for ${cleanTitle(ev.title)}`,
        opening_date: openStr,
        closing_date: closeStr,
        linked_event_id: ev.id,
        // By today's date, not by position (position 1 used to be marked active forever).
        status: closeStr < today ? 'closed' : (openStr <= today ? 'active' : 'scheduled'),
      });
    }

    await handleSaveCycles(generated);
    showFeedback(`Generated ${generated.length} Downtime cycles from chronicle events`);
  };

  // Parse bulk paste text (supports CSV, tab separated, labeled text, JSON)
  const handleParseBulkPaste = async () => {
    if (!bulkPasteText.trim()) return;
    const text = bulkPasteText.trim();
    const parsed = [];

    // Check if JSON
    if (text.startsWith('[') && text.endsWith(']')) {
      try {
        const arr = JSON.parse(text);
        if (Array.isArray(arr)) {
          for (const item of arr) {
            if (item.closing_date || item.closing || item.deadline) {
              parsed.push({
                id: item.id || `cycle_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
                title: cleanTitle(item.title || item.name || 'Downtime Cycle'),
                opening_date: parseFlexibleDate(item.opening_date || item.opening || ''),
                closing_date: parseFlexibleDate(item.closing_date || item.closing || item.deadline || ''),
                status: item.status || 'scheduled'
              });
            }
          }
        }
      } catch (_) {}
    }

    if (parsed.length === 0) {
      // Split into lines
      const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      for (let idx = 0; idx < lines.length; idx++) {
        const line = lines[idx];
        // Split by comma or tab or semicolon
        const parts = line.split(/[,\t;]/).map(p => p.trim());
        if (parts.length >= 2) {
          // Check which parts are dates
          let open = '';
          let close = '';
          let title = '';

          const d1 = parseFlexibleDate(parts[0]);
          const d2 = parseFlexibleDate(parts[1]);

          if (d1 && d2) {
            open = d1;
            close = d2;
            title = parts.slice(2).join(' ') || `Downtime Cycle ${dtCycles.length + parsed.length + 1}`;
          } else if (d1 && !d2) {
            close = d1;
            title = parts.slice(1).join(' ') || `Downtime Cycle ${dtCycles.length + parsed.length + 1}`;
          } else {
            // maybe format is: Title, Open, Close
            const dEnd1 = parseFlexibleDate(parts[parts.length - 2]);
            const dEnd2 = parseFlexibleDate(parts[parts.length - 1]);
            if (dEnd1 && dEnd2) {
              open = dEnd1;
              close = dEnd2;
              title = parts.slice(0, parts.length - 2).join(' ');
            } else if (dEnd2) {
              close = dEnd2;
              title = parts.slice(0, parts.length - 1).join(' ');
            }
          }

          if (close) {
            parsed.push({
              id: `cycle_${Date.now()}_${idx}`,
              title: cleanTitle(title || `Downtime Cycle ${dtCycles.length + parsed.length + 1}`),
              opening_date: open || null,
              closing_date: close,
              status: 'scheduled'
            });
          }
        }
      }
    }

    if (parsed.length === 0) {
      showFeedback('Could not parse valid dates from text. Please format as: Opening Date, Closing Date, Title', true);
      return;
    }

    const next = [...dtCycles, ...parsed];
    await handleSaveCycles(next);
    setBulkPasteText('');
    setBulkPasteOpen(false);
    showFeedback(`Successfully parsed and imported ${parsed.length} Downtime cycles`);
  };

  // Comms Schedule Actions
  const saveCommsSchedule = async (customSchedule) => {
    const target = customSchedule || chatSchedule;
    setCommsLoading(true);
    try {
      await api.post('/admin/comms/schedule', { schedule: target });
      showFeedback('Comms schedule saved');
    } catch (error) {
      console.error('[AdminCalendarTab] Comms schedule save failed', error);
      showFeedback(formatApiError(error, 'Failed to save comms schedule'), true);
    } finally {
      setCommsLoading(false);
    }
  };

  const toggleDay = async (dateStr) => {
    const next = { ...chatSchedule };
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
    setChatSchedule(next);
    await saveCommsSchedule(next);
  };

  const applyDefaultHoursForWeek = async (weekIndex) => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const startDayOffset = (firstDay + 6) % 7;

    const weekDefaults = [
      false,
      false,
      true,
      false,
      '17:00',
      '17:00',
      false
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
    await saveCommsSchedule(next);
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
    await saveCommsSchedule(next);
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
      false,
      false,
      true,
      false,
      '17:00',
      '17:00',
      false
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
    await saveCommsSchedule(next);
  };

  // Map of event dates for calendar markers
  const eventDateMap = useMemo(() => {
    const map = {};
    for (const ev of events) {
      const dStr = formatDateOnly(ev.date);
      if (dStr) {
        map[dStr] = ev;
      }
    }
    return map;
  }, [events]);

  // DT Close map: computes strictly from configured dtCycles (source of truth).
  // Falls back to Modern Day chronicle events only if no cycles are configured.
  const dtCloseMap = useMemo(() => {
    const map = {};
    if (dtCycles && dtCycles.length > 0) {
      for (const cycle of dtCycles) {
        if (!cycle.closing_date) continue;
        const closeStr = cycle.closing_date;
        if (!map[closeStr]) map[closeStr] = [];
        map[closeStr].push({ title: cycle.title, type: 'cycle' });
      }
      return map;
    }

    // Fallback only when dtCycles has not been configured: Modern Day events only (Past Time events have no DT cycles)
    for (const ev of events) {
      if (!ev.date || /past time/i.test(ev.title || '')) continue;
      const evDate = new Date(ev.date);
      if (isNaN(evDate.getTime())) continue;
      const d = evDate.getDay();
      const sub = d === 0 ? 7 : d;
      const closeObj = new Date(evDate.getFullYear(), evDate.getMonth(), evDate.getDate() - sub);
      const closeStr = formatDateOnly(closeObj);
      if (closeStr) {
        if (!map[closeStr]) map[closeStr] = [];
        map[closeStr].push({ title: cleanTitle(ev.elysium_name || ev.title), type: 'event' });
      }
    }
    return map;
  }, [events, dtCycles]);

  // Elysium Invitation Auto-Send schedule map: Monday before every Elysium event
  const elysiumInviteMap = useMemo(() => {
    const map = {};
    for (const ev of events) {
      if (!ev.date || !ev.is_elysium) continue;
      const evDate = new Date(ev.date);
      if (isNaN(evDate.getTime())) continue;
      const d = evDate.getDay();
      const sub = d === 0 ? 6 : (d === 1 ? 7 : d - 1);
      const monObj = new Date(evDate.getFullYear(), evDate.getMonth(), evDate.getDate() - sub);
      const monStr = formatDateOnly(monObj);
      if (monStr) {
        if (!map[monStr]) map[monStr] = [];
        map[monStr].push(ev);
      }
    }
    return map;
  }, [events]);

  // Live Sessions that actually ran, by day. Unlike the dates above these are
  // records (the day it was started), not something to schedule, so they are
  // markers only: managed from the Live Session dashboard.
  const liveSessionMap = useMemo(() => {
    const map = {};
    for (const ls of liveSessions) {
      const day = formatDateOnly(ls.created_at);
      if (!day) continue;
      if (!map[day]) map[day] = [];
      map[day].push(ls);
    }
    return map;
  }, [liveSessions]);

  // Willpower heals the day after every Modern Day (non Past Time) event, after the last day of a
  // back-to-back run. Derived from the events, so moving an event moves the reset. Mirrors
  // back/services/willpowerReset.js.
  const willpowerResetMap = useMemo(() => {
    const days = new Set(events.filter(e => !/past time/i.test(e.title || '')).map(e => formatDateOnly(e.date)).filter(Boolean));
    const map = {};
    for (const day of days) {
      const d = new Date(`${day}T12:00:00`);
      d.setDate(d.getDate() + 1);
      const next = formatDateOnly(d);
      if (!days.has(next)) map[next] = day;
    }
    return map;
  }, [events]);

  // Blood Hunts with an end date (set by the Prince in Court Actions, or here).
  const huntEndMap = useMemo(() => {
    const map = {};
    for (const h of bloodHunts) {
      const day = h.expires_at ? formatDateOnly(h.expires_at) : null;
      if (!day) continue;
      (map[day] = map[day] || []).push(h);
    }
    return map;
  }, [bloodHunts]);

  const saveBannerCountdown = async () => {
    try {
      await api.post('/admin/system/banner', { banner_countdown: bannerCountdown || null });
      showFeedback(bannerCountdown ? `Banner countdown now ends ${formatEuDate(bannerCountdown)}` : 'Banner countdown cleared');
    } catch (error) {
      showFeedback(formatApiError(error, 'Failed to save the banner countdown'), true);
    }
  };

  // Dormant coteries' dissolution deadlines (services/coterieLifecycle.js on the server).
  const coterieEndMap = useMemo(() => {
    const map = {};
    for (const c of dormantCoteries) {
      const day = c.dissolve_at ? formatDateOnly(c.dissolve_at) : null;
      if (day) (map[day] = map[day] || []).push(c);
    }
    return map;
  }, [dormantCoteries]);

  const loadDormantCoteries = () => api.get('/coteries')
    .then(({ data }) => setDormantCoteries((data.coteries || []).filter(c => c.status === 'dormant')))
    .catch(() => setDormantCoteries([]));

  const saveCoterieDeadline = async (coterie, value) => {
    if (!value) return showFeedback('Pick a date for the deadline', true);
    try {
      await api.patch(`/coteries/${coterie.id}/dissolve-at`, { dissolve_at: new Date(value).toISOString() });
      await loadDormantCoteries();
      showFeedback(`${coterie.name} now dissolves ${formatEuDate(value)} unless it is back to ${MIN_MEMBERS} members`);
    } catch (error) {
      showFeedback(formatApiError(error, 'Failed to move the deadline'), true);
    }
  };

  const saveHuntEnd = async (hunt, value) => {
    try {
      await api.patch(`/court-actions/blood-hunts/${hunt.id}`, { expires_at: value ? new Date(value).toISOString() : null });
      const { data } = await api.get('/admin/blood-hunts');
      setBloodHunts(data.hunts || []);
      showFeedback(value ? `Blood Hunt on ${hunt.target_name} now ends ${formatEuDate(value)}` : `Blood Hunt on ${hunt.target_name} has no end date`);
    } catch (error) {
      showFeedback(formatApiError(error, 'Failed to change the Blood Hunt end'), true);
    }
  };

  // Mass release: every cycle's release (its own, or the morning after it closes) plus the live setting.
  const releaseMap = useMemo(() => {
    const map = {};
    const add = (value, title) => {
      const day = String(value || '').slice(0, 10);
      if (!day) return;
      if (!map[day]) map[day] = [];
      map[day].push({ title, time: String(value).slice(11, 16) });
    };
    for (const cycle of dtCycles) add(cycle.release_date, cycle.title);
    if (massReleaseDate && !map[massReleaseDate.slice(0, 10)]) add(massReleaseDate, 'Active cycle');
    return map;
  }, [dtCycles, massReleaseDate]);

  // Ghoul upkeep: unfed ghouls are fed (or starve) at each cycle's time (back/services/ghoulFeeding.js).
  const ghoulFeedingMap = useMemo(() => {
    const map = {};
    for (const cycle of dtCycles) {
      const day = String(cycle.ghoul_feeding_date || '').slice(0, 10);
      if (!day) continue;
      if (!map[day]) map[day] = [];
      map[day].push({ title: cycle.title, time: String(cycle.ghoul_feeding_date).slice(11, 16) });
    }
    return map;
  }, [dtCycles]);

  // DT Open map: computes from configured dtCycles AND downtimeOpening
  const dtOpenMap = useMemo(() => {
    const map = {};
    if (downtimeOpening) {
      map[downtimeOpening] = [{ title: 'Active Downtime Open', type: 'active' }];
    }
    for (const cycle of dtCycles) {
      if (!cycle.opening_date) continue;
      const openStr = cycle.opening_date;
      if (!map[openStr]) map[openStr] = [];
      map[openStr].push({ title: cycle.title, type: 'cycle' });
    }
    return map;
  }, [downtimeOpening, dtCycles]);

  // Full chronicle schedule overview items
  const chronicleSchedule = useMemo(() => {
    return [...events]
      .filter(ev => ev.date)
      .sort((a, b) => new Date(a.date) - new Date(b.date))
      .map(ev => {
        const isPastTime = /past time/i.test(ev.title || '');
        const matchingCycle = dtCycles.find(c => c.linked_event_id === ev.id);
        const evDate = new Date(ev.date);
        const d = evDate.getDay();
        const sub = d === 0 ? 7 : d;
        const fallbackCloseObj = new Date(evDate.getFullYear(), evDate.getMonth(), evDate.getDate() - sub);
        const closeDateStr = matchingCycle ? matchingCycle.closing_date : (isPastTime ? null : formatDateOnly(fallbackCloseObj));
        return {
          id: ev.id,
          title: cleanTitle(ev.title),
          rawDate: ev.date,
          eventDateStr: formatDateOnly(evDate),
          closeDateStr,
          isPastTime,
          isNext: nextUpcomingEvent && nextUpcomingEvent.id === ev.id
        };
      });
  }, [events, nextUpcomingEvent, dtCycles]);

  // Calendar rendering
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
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <button
              type="button"
              className={styles.btn}
              onClick={() => setCurrentMonth(new Date(year, month - 1, 1))}
            >
              Prev
            </button>
            <button
              type="button"
              className={styles.btn}
              onClick={() => setCurrentMonth(new Date(year, month + 1, 1))}
            >
              Next
            </button>
          </div>
          <div style={{ fontWeight: 800, fontSize: '1.25rem', color: 'var(--text-primary)', letterSpacing: '0.02em' }}>
            {currentMonth.toLocaleString('default', { month: 'long', year: 'numeric' })}
          </div>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnSecondary}`}
            onClick={applyDefaultHoursForMonth}
            disabled={commsLoading}
            style={{ fontSize: '0.8rem', padding: '0.5rem 0.9rem' }}
            title="Apply default hours to all weeks in this month"
          >
            Apply Default Hours to Month
          </button>
        </div>

        <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(150px, 180px) repeat(7, minmax(44px, 1fr))', gap: '8px', textAlign: 'center', minWidth: '700px' }}>
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              Action Presets
            </div>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => (
              <div key={d} style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', fontWeight: 600 }}>{d}</div>
            ))}

            {weeks.map((weekDays, weekIdx) => (
              <React.Fragment key={weekIdx}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', height: '100%', justifyContent: 'center' }}>
                  <button
                    type="button"
                    className={styles.btn}
                    onClick={() => applyDefaultHoursForWeek(weekIdx)}
                    disabled={commsLoading}
                    title="Apply default hours for this week"
                    style={{
                      fontSize: '0.72rem',
                      padding: '4px 6px',
                      borderRadius: '4px',
                      background: 'rgba(157, 124, 255, 0.08)',
                      border: '1px solid rgba(157, 124, 255, 0.25)',
                      color: 'var(--accent-purple)',
                      cursor: commsLoading ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    Default Hours
                  </button>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
                    <button
                      type="button"
                      className={styles.btn}
                      onClick={() => applyEventWeek(weekIdx, 1)}
                      disabled={commsLoading}
                      title="Set whole week OFF with Saturday as Event"
                      style={{
                        fontSize: '0.68rem',
                        padding: '3px 4px',
                        borderRadius: '4px',
                        background: 'rgba(255, 179, 0, 0.1)',
                        border: '1px solid rgba(255, 179, 0, 0.35)',
                        color: '#ffb300',
                        cursor: commsLoading ? 'not-allowed' : 'pointer',
                        whiteSpace: 'nowrap',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '2px'
                      }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '11px' }}>event</span>
                      Event: Sat
                    </button>
                    <button
                      type="button"
                      className={styles.btn}
                      onClick={() => applyEventWeek(weekIdx, 2)}
                      disabled={commsLoading}
                      title="Set whole week OFF with Saturday and Sunday as Event"
                      style={{
                        fontSize: '0.68rem',
                        padding: '3px 4px',
                        borderRadius: '4px',
                        background: 'rgba(255, 179, 0, 0.1)',
                        border: '1px solid rgba(255, 179, 0, 0.35)',
                        color: '#ffb300',
                        cursor: commsLoading ? 'not-allowed' : 'pointer',
                        whiteSpace: 'nowrap',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '2px'
                      }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '11px' }}>event</span>
                      Sat + Sun
                    </button>
                  </div>
                </div>

                {weekDays.map((d, dayIdx) => {
                  if (!d) return <div key={dayIdx} />;
                  const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                  const state = chatSchedule[dateStr];
                  const hasEvent = eventDateMap[dateStr];
                  const dtCloseItems = dtCloseMap[dateStr] || [];
                  const isExplicitDtClose = downtimeDeadline === dateStr;
                  const hasDtClose = dtCloseItems.length > 0 || isExplicitDtClose;

                  const dtOpenItems = dtOpenMap[dateStr] || [];
                  const isExplicitDtOpen = downtimeOpening === dateStr;
                  const hasDtOpen = dtOpenItems.length > 0 || isExplicitDtOpen;
                  const releaseItems = releaseMap[dateStr] || [];
                  const ghoulItems = ghoulFeedingMap[dateStr] || [];
                  const sessionItems = liveSessionMap[dateStr] || [];
                  const isProjectClose = projectDeadline === dateStr;
                  const isBannerEnd = bannerCountdown.slice(0, 10) === dateStr;
                  const huntEnds = huntEndMap[dateStr] || [];
                  const coterieEnds = coterieEndMap[dateStr] || [];
                  const wpResetFor = willpowerResetMap[dateStr];
                  const elysiumInvites = elysiumInviteMap[dateStr] || [];
                  const isCasino = casinoDays.includes(dateStr);
                  const isCarols = carolDays.includes(dateStr);

                  let bg = 'var(--glass-inset)';
                  let border = '1px solid var(--glass-border)';
                  let color = 'var(--text-primary)';
                  let commsLabel = null;

                  if (state === true) {
                    bg = 'rgba(0, 230, 118, 0.12)';
                    border = '1px solid rgba(0, 230, 118, 0.4)';
                    color = 'var(--color-success)';
                    commsLabel = '00:01';
                  } else if (state === '17:00') {
                    bg = 'rgba(0, 150, 255, 0.12)';
                    border = '1px solid rgba(0, 150, 255, 0.4)';
                    color = '#0096FF';
                    commsLabel = '5pm';
                  } else if (state === false) {
                    bg = 'rgba(255, 77, 77, 0.12)';
                    border = '1px solid rgba(255, 77, 77, 0.3)';
                    color = 'var(--color-error)';
                    commsLabel = 'OFF';
                  } else if (state === 'event') {
                    bg = 'rgba(255, 179, 0, 0.15)';
                    border = '1px solid rgba(255, 179, 0, 0.5)';
                    color = '#ffb300';
                    commsLabel = hasEvent ? null : 'EVENT';
                  }

                  // Emphasize operational days with distinctive borders
                  if (hasDtClose) {
                    border = '1px solid rgba(255, 64, 129, 0.7)';
                    bg = 'rgba(255, 64, 129, 0.1)';
                  }
                  if (hasEvent) {
                    border = '1px solid rgba(255, 179, 0, 0.75)';
                    bg = 'rgba(255, 179, 0, 0.18)';
                  }
                  if (hasDtOpen) {
                    border = '1px solid rgba(0, 230, 118, 0.75)';
                  }

                  return (
                    <div
                      key={dayIdx}
                      onClick={() => toggleDay(dateStr)}
                      style={{
                        background: bg,
                        border: border,
                        color: color,
                        padding: '6px 3px',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        userSelect: 'none',
                        transition: 'all 0.2s ease',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        minHeight: '74px',
                        position: 'relative',
                        boxShadow: hasDtClose ? '0 0 10px rgba(255, 64, 129, 0.2)' : hasEvent ? '0 0 10px rgba(255, 179, 0, 0.25)' : 'none'
                      }}
                      title={`Date: ${dateStr.replace(/-/g, '/')}. Click to cycle comms status.`}
                    >
                      <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 2px' }}>
                        <span style={{ fontSize: '0.85rem', fontWeight: 800 }}>
                          {d}
                        </span>
                        {commsLabel && (
                          <span style={{ fontSize: '0.62rem', fontWeight: 800, padding: '1px 4px', borderRadius: '3px', background: 'rgba(0,0,0,0.4)' }}>
                            {commsLabel}
                          </span>
                        )}
                      </div>

                      {/* Operational markers with distinct icons */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', width: '100%', marginTop: '3px' }}>
                        {isCasino && (
                          <div title="Mike's Casino is open in the snow game (edit below)" style={{ fontSize: '0.6rem', fontWeight: 800, background: 'rgba(212, 175, 55, 0.25)', border: '1px solid #d4af37', color: '#f3d77a', borderRadius: '3px', padding: '2px 4px', display: 'flex', alignItems: 'center', gap: '3px', whiteSpace: 'nowrap', overflow: 'hidden', lineHeight: 1.2 }}>
                            <span className="material-symbols-outlined" style={{ fontSize: '12px', flexShrink: 0 }}>diamond</span>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>Casino</span>
                          </div>
                        )}
                        {isCarols && (
                          <div title="Κάλαντα open in the snow game (edit below)" style={{ fontSize: '0.6rem', fontWeight: 800, background: 'rgba(125, 211, 252, 0.2)', border: '1px solid #7dd3fc', color: '#bae6fd', borderRadius: '3px', padding: '2px 4px', display: 'flex', alignItems: 'center', gap: '3px', whiteSpace: 'nowrap', overflow: 'hidden', lineHeight: 1.2 }}>
                            <span className="material-symbols-outlined" style={{ fontSize: '12px', flexShrink: 0 }}>music_note</span>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>Κάλαντα</span>
                          </div>
                        )}
                        {skiDays.includes(dateStr) && (
                          <div title="Κατάβαση στην Πάρνηθα is open in the snow game (edit below)" style={{ fontSize: '0.6rem', fontWeight: 800, background: 'rgba(255, 159, 104, 0.2)', border: '1px solid #ff9f68', color: '#ffc9a8', borderRadius: '3px', padding: '2px 4px', display: 'flex', alignItems: 'center', gap: '3px', whiteSpace: 'nowrap', overflow: 'hidden', lineHeight: 1.2 }}>
                            <span className="material-symbols-outlined" style={{ fontSize: '12px', flexShrink: 0 }}>downhill_skiing</span>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>Κατάβαση</span>
                          </div>
                        )}
                        {marketDays[dateStr] && (
                          <div title="Stock market in the snow game (edit in Admin > Snow)" style={{ fontSize: '0.6rem', fontWeight: 800, background: 'rgba(255, 176, 0, 0.18)', border: '1px solid #ffb000', color: '#ffd27a', borderRadius: '3px', padding: '2px 4px', display: 'flex', alignItems: 'center', gap: '3px', whiteSpace: 'nowrap', overflow: 'hidden', lineHeight: 1.2 }}>
                            <span className="material-symbols-outlined" style={{ fontSize: '12px', flexShrink: 0 }}>candlestick_chart</span>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{marketDays[dateStr]}</span>
                          </div>
                        )}
                        {strikeDays[dateStr] && (
                          <div title="Helpers' strike in the snow game (edit in Admin > Snow)" style={{ fontSize: '0.6rem', fontWeight: 800, background: 'rgba(248, 113, 113, 0.2)', border: '1px solid #f87171', color: '#fecaca', borderRadius: '3px', padding: '2px 4px', display: 'flex', alignItems: 'center', gap: '3px', whiteSpace: 'nowrap', overflow: 'hidden', lineHeight: 1.2 }}>
                            <span className="material-symbols-outlined" style={{ fontSize: '12px', flexShrink: 0 }}>front_hand</span>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{strikeDays[dateStr]}</span>
                          </div>
                        )}
                        {hasEvent && (
                          <div
                            style={{
                              fontSize: '0.6rem',
                              fontWeight: 800,
                              background: 'rgba(255, 179, 0, 0.35)',
                              border: '1px solid #ffb300',
                              color: '#ffd54f',
                              borderRadius: '3px',
                              padding: '2px 4px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '3px',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              lineHeight: 1.2
                            }}
                            title={`Live Event: ${cleanTitle(hasEvent.title)}${hasEvent.elysium_name ? ` (${hasEvent.elysium_name}${hasEvent.invitation_published_at ? ', invitation sent' : ''})` : ''}`}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '12px', flexShrink: 0 }}>celebration</span>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {hasEvent.elysium_name || cleanTitle(hasEvent.title) || 'EVENT'}
                            </span>
                          </div>
                        )}

                        {elysiumInvites.map(ev => {
                          const isSent = !!ev.discord_posted_at;
                          const isPublished = !!ev.invitation_published_at;
                          const statusLabel = isSent ? 'Sent' : (isPublished ? 'Scheduled' : 'Draft');
                          const badgeColor = isSent ? '#00e676' : (isPublished ? '#d4af5f' : '#b0bec5');
                          const badgeBg = isSent ? 'rgba(0, 230, 118, 0.2)' : (isPublished ? 'rgba(212, 175, 95, 0.2)' : 'rgba(255, 255, 255, 0.08)');
                          const badgeBorder = isSent ? 'rgba(0, 230, 118, 0.6)' : (isPublished ? 'rgba(212, 175, 95, 0.6)' : 'rgba(255, 255, 255, 0.2)');
                          return (
                            <div
                              key={ev.id}
                              style={{
                                fontSize: '0.6rem',
                                fontWeight: 800,
                                background: badgeBg,
                                border: `1px solid ${badgeBorder}`,
                                color: badgeColor,
                                borderRadius: '3px',
                                padding: '2px 4px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '1px',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                lineHeight: 1.2
                              }}
                              title={`Elysium Invitation: ${cleanTitle(ev.elysium_name || ev.title)} (${statusLabel})`}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                                <span className="material-symbols-outlined" style={{ fontSize: '11px', flexShrink: 0 }}>mail</span>
                                <span>INVITATION: {statusLabel}</span>
                              </div>
                              <div style={{ fontSize: '0.54rem', opacity: 0.9, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {cleanTitle(ev.elysium_name || ev.title)}
                              </div>
                            </div>
                          );
                        })}

                        {hasDtClose && (
                          <div
                            style={{
                              fontSize: '0.6rem',
                              fontWeight: 800,
                              background: 'rgba(255, 64, 129, 0.3)',
                              border: '1px solid #ff4081',
                              color: '#ff80ab',
                              borderRadius: '3px',
                              padding: '2px 4px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '1px',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              lineHeight: 1.2
                            }}
                            title={`Downtime Deadline for: ${dtCloseItems.map(e => e.elysium_name || cleanTitle(e.title)).join(', ') || 'Next Event'}`}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                              <span className="material-symbols-outlined" style={{ fontSize: '11px', flexShrink: 0 }}>alarm_off</span>
                              <span>DT CLOSE</span>
                            </div>
                            {dtCloseItems.length > 0 && (
                              <div style={{ fontSize: '0.54rem', opacity: 0.9, overflow: 'hidden', textOverflow: 'ellipsis', color: '#ffb2dd' }}>
                                {cleanTitle(dtCloseItems[0].elysium_name || dtCloseItems[0].title).replace(/Modern Day Event|Past Time Event|Grand Event/gi, 'Event')}
                              </div>
                            )}
                          </div>
                        )}

                        {hasDtOpen && (
                          <div
                            style={{
                              fontSize: '0.6rem',
                              fontWeight: 800,
                              background: 'rgba(0, 230, 118, 0.25)',
                              border: '1px solid var(--color-success)',
                              color: '#69f0ae',
                              borderRadius: '3px',
                              padding: '2px 4px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '3px',
                              whiteSpace: 'nowrap',
                              lineHeight: 1.2
                            }}
                            title={`Downtimes Open: ${dtOpenItems.map(o => cleanTitle(o.title)).join(', ')}`}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '11px', flexShrink: 0 }}>lock_open_right</span>
                            <span>DT OPEN</span>
                          </div>
                        )}

                        {releaseItems.length > 0 && (
                          <div
                            style={{ fontSize: '0.6rem', fontWeight: 800, background: 'rgba(77, 166, 255, 0.22)', border: '1px solid #4da6ff', color: '#9ccfff', borderRadius: '3px', padding: '2px 4px', display: 'flex', alignItems: 'center', gap: '3px', whiteSpace: 'nowrap', lineHeight: 1.2 }}
                            title={`Mass release ${releaseItems[0].time ? `at ${releaseItems[0].time} ` : ''}for: ${releaseItems.map(r => cleanTitle(r.title)).join(', ')}${massReleaseMode ? '' : ' (mass release is OFF in the Downtimes tab)'}`}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '11px', flexShrink: 0 }}>campaign</span>
                            <span>RELEASE {releaseItems[0].time}</span>
                          </div>
                        )}

                        {ghoulItems.length > 0 && (
                          <div
                            style={{ fontSize: '0.6rem', fontWeight: 800, background: 'rgba(255, 179, 71, 0.18)', border: '1px solid #ffb347', color: '#ffd59a', borderRadius: '3px', padding: '2px 4px', display: 'flex', alignItems: 'center', gap: '3px', whiteSpace: 'nowrap', lineHeight: 1.2 }}
                            title={`Ghoul upkeep ${ghoulItems[0].time ? `at ${ghoulItems[0].time} ` : ''}for: ${ghoulItems.map(r => cleanTitle(r.title)).join(', ')}. Unfed ghouls cost their owner (or a random coterie member) a Rouse Check, or starve.`}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '11px', flexShrink: 0 }}>water_drop</span>
                            <span>GHOULS {ghoulItems[0].time}</span>
                          </div>
                        )}

                        {sessionItems.length > 0 && (
                          <div
                            style={{ fontSize: '0.6rem', fontWeight: 800, background: 'rgba(38, 198, 218, 0.22)', border: '1px solid #26c6da', color: '#80deea', borderRadius: '3px', padding: '2px 4px', display: 'flex', alignItems: 'center', gap: '3px', whiteSpace: 'nowrap', lineHeight: 1.2 }}
                            title={`Live Session: ${sessionItems.map(ls => `${ls.name || 'Session'} (${ls.status === 'active' ? 'running' : `${Math.round((ls.duration_seconds || 0) / 60)} min`}, ${ls.player_count || 0} players)`).join('; ')}`}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '11px', flexShrink: 0 }}>casino</span>
                            <span>SESSION{sessionItems.length > 1 ? ` x${sessionItems.length}` : ''}</span>
                          </div>
                        )}

                        {coterieEnds.length > 0 && (
                          <div
                            style={{ fontSize: '0.6rem', fontWeight: 800, background: 'rgba(161, 136, 127, 0.22)', border: '1px solid #a1887f', color: '#d7ccc8', borderRadius: '3px', padding: '2px 4px', display: 'flex', alignItems: 'center', gap: '3px', whiteSpace: 'nowrap', lineHeight: 1.2 }}
                            title={`Dissolves unless back to ${MIN_MEMBERS} members: ${coterieEnds.map(c => c.name).join(', ')}`}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '11px', flexShrink: 0 }}>hourglass_bottom</span>
                            <span>DISSOLVES</span>
                          </div>
                        )}

                        {huntEnds.length > 0 && (
                          <div
                            style={{ fontSize: '0.6rem', fontWeight: 800, background: 'rgba(255, 23, 68, 0.22)', border: '1px solid #ff1744', color: '#ff8a9a', borderRadius: '3px', padding: '2px 4px', display: 'flex', alignItems: 'center', gap: '3px', whiteSpace: 'nowrap', lineHeight: 1.2 }}
                            title={`Blood Hunt ends: ${huntEnds.map(h => h.target_name).join(', ')}`}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '11px', flexShrink: 0 }}>bloodtype</span>
                            <span>HUNT ENDS</span>
                          </div>
                        )}

                        {wpResetFor && (
                          <div
                            style={{ fontSize: '0.6rem', fontWeight: 800, background: 'rgba(102, 187, 106, 0.22)', border: '1px solid #66bb6a', color: '#a5d6a7', borderRadius: '3px', padding: '2px 4px', display: 'flex', alignItems: 'center', gap: '3px', whiteSpace: 'nowrap', lineHeight: 1.2 }}
                            title={`Every character restores Superficial Willpower damage equal to Composure or Resolve (higher) at 00:08 (after the ${formatEuDate(wpResetFor)} event). Move the event to move the reset.`}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '11px', flexShrink: 0 }}>self_improvement</span>
                            <span>WP RESET</span>
                          </div>
                        )}

                        {isProjectClose && (
                          <div
                            style={{ fontSize: '0.6rem', fontWeight: 800, background: 'rgba(179, 136, 255, 0.22)', border: '1px solid #b388ff', color: '#d1b8ff', borderRadius: '3px', padding: '2px 4px', display: 'flex', alignItems: 'center', gap: '3px', whiteSpace: 'nowrap', lineHeight: 1.2 }}
                            title="Long Term Project deadline"
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '11px', flexShrink: 0 }}>history_edu</span>
                            <span>PROJ CLOSE</span>
                          </div>
                        )}

                        {isBannerEnd && (
                          <div
                            style={{ fontSize: '0.6rem', fontWeight: 800, background: 'rgba(255, 167, 38, 0.22)', border: '1px solid #ffa726', color: '#ffcc80', borderRadius: '3px', padding: '2px 4px', display: 'flex', alignItems: 'center', gap: '3px', whiteSpace: 'nowrap', lineHeight: 1.2 }}
                            title={`Banner countdown ends ${bannerCountdown.slice(11, 16)}`}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '11px', flexShrink: 0 }}>timer</span>
                            <span>BANNER ENDS</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Legend */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', padding: '0.75rem', background: 'var(--glass-inset)', borderRadius: 'var(--radius-sm)', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: '10px', height: '10px', borderRadius: '2px', background: '#0096FF' }} />
            <span>Blue: 5pm Open</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: '10px', height: '10px', borderRadius: '2px', background: 'var(--color-success)' }} />
            <span>Green: Midnight Open</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: '10px', height: '10px', borderRadius: '2px', background: 'var(--color-error)' }} />
            <span>Red: Force OFF</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="material-symbols-outlined" style={{ fontSize: '14px', color: '#ffb300' }}>celebration</span>
            <span>Amber: Live Event</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="material-symbols-outlined" style={{ fontSize: '14px', color: '#ff4081' }}>alarm_off</span>
            <span>Rose: Downtime Deadline (Closes Sunday 1 week prior)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="material-symbols-outlined" style={{ fontSize: '14px', color: 'var(--color-success)' }}>lock_open_right</span>
            <span>Emerald: Downtime Opening</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="material-symbols-outlined" style={{ fontSize: '14px', color: '#4da6ff' }}>campaign</span>
            <span>Sky: Mass Release (morning after close unless changed)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="material-symbols-outlined" style={{ fontSize: '14px', color: '#ffb347' }}>water_drop</span>
            <span>Amber: Ghoul Upkeep (Friday evening after close unless changed)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="material-symbols-outlined" style={{ fontSize: '14px', color: '#b388ff' }}>history_edu</span>
            <span>Violet: Project Deadline</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="material-symbols-outlined" style={{ fontSize: '14px', color: '#ffa726' }}>timer</span>
            <span>Amber: Banner countdown ends</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="material-symbols-outlined" style={{ fontSize: '14px', color: '#26c6da' }}>casino</span>
            <span>Teal: Live Session held (from the Live Session dashboard)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="material-symbols-outlined" style={{ fontSize: '14px', color: '#ff1744' }}>bloodtype</span>
            <span>Red: Blood Hunt ends (edit below, or by the Prince in Court Actions)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="material-symbols-outlined" style={{ fontSize: '14px', color: '#a1887f' }}>hourglass_bottom</span>
            <span>Ash: a dormant coterie dissolves unless it is back to {MIN_MEMBERS} members (edit below)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="material-symbols-outlined" style={{ fontSize: '14px', color: '#66bb6a' }}>self_improvement</span>
            <span>Green: Superficial Willpower restored by Composure or Resolve, higher (day after a Modern Day event; follows the event date)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="material-symbols-outlined" style={{ fontSize: '14px', color: '#d4af37' }}>diamond</span>
            <span>Gold: Mike's Casino open in the snow game (edit below, or in Admin &gt; Snow)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="material-symbols-outlined" style={{ fontSize: '14px', color: '#7dd3fc' }}>music_note</span>
            <span>Sky blue: Κάλαντα open in the snow game (edit below, or in Admin &gt; Snow)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="material-symbols-outlined" style={{ fontSize: '14px', color: '#ff9f68' }}>downhill_skiing</span>
            <span>Orange: Κατάβαση στην Πάρνηθα open in the snow game (edit below, or in Admin &gt; Snow)</span>
          </div>
        </div>

        <CasinoDaysEditor onChange={onCasinoDays} />
        <CasinoDaysEditor onChange={onCarolDays} kind={CAROL_DAYS} />
        <CasinoDaysEditor onChange={onSkiDays} kind={SKI_DAYS} />

        {bloodHunts.length > 0 && (
          <div style={{ padding: '0.75rem', background: 'var(--glass-inset)', borderRadius: 'var(--radius-sm)', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <div style={{ fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span className="material-symbols-outlined" style={{ fontSize: '16px', color: '#ff1744' }}>bloodtype</span>
              Open Blood Hunts
            </div>
            {bloodHunts.map(h => (
              <EndDateRow
                key={`${h.id}-${h.expires_at || ''}`}
                name={h.target_name}
                detail={h.status === 'proposed' ? 'awaiting the Prince' : 'active'}
                value={h.expires_at}
                label={`End of the Blood Hunt on ${h.target_name}`}
                onSave={(v) => saveHuntEnd(h, v)}
                onClear={() => saveHuntEnd(h, null)}
              />
            ))}
          </div>
        )}

        {dormantCoteries.length > 0 && (
          <div style={{ padding: '0.75rem', background: 'var(--glass-inset)', borderRadius: 'var(--radius-sm)', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <div style={{ fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span className="material-symbols-outlined" style={{ fontSize: '16px', color: '#a1887f' }}>hourglass_bottom</span>
              Dormant coteries (dissolve unless back to {MIN_MEMBERS} members)
            </div>
            {dormantCoteries.map(c => (
              <EndDateRow
                key={`${c.id}-${c.dissolve_at || ''}`}
                name={c.name}
                detail={`${(c.members || []).length} of ${MIN_MEMBERS} members`}
                value={c.dissolve_at}
                label={`Dissolution deadline of ${c.name}`}
                onSave={(v) => saveCoterieDeadline(c, v)}
              />
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className={styles.adminCard}>
      {/* Tab Header */}
      <div style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ color: 'var(--text-primary)', margin: 0, fontSize: '1.6rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="material-symbols-outlined" style={{ fontSize: '1.8rem', color: 'var(--accent-purple)' }}>calendar_month</span>
            Operations Calendar
          </h2>
          <p style={{ color: 'var(--text-secondary)', margin: '4px 0 0', fontSize: '0.85rem' }}>
            Manage Comms schedule, Next Event details, Multiple Downtime operations, and Simulated RSVP attendance.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className={`${styles.btn} ${styles.btnSecondary}`}
          style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem' }}
        >
          <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>refresh</span>
          Refresh Data
        </button>
      </div>

      {/* Alerts */}
      {msg && <div className={`${styles.alert} ${styles.alertSuccess}`} style={{ marginBottom: '1rem' }}>{msg}</div>}
      {err && <div className={`${styles.alert} ${styles.alertError}`} style={{ marginBottom: '1rem' }}>{err}</div>}

      {/* Grid: Next Event & Active Downtimes */}
      <div className={styles.rGrid2} style={{ gap: '1.5rem', marginBottom: '2rem' }}>
        {/* Feature 1: Next Event Details */}
        <div style={{ background: 'var(--glass-inset)', padding: '1.25rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h3 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span className="material-symbols-outlined" style={{ fontSize: '18px', color: '#ffb300' }}>event</span>
              Next Chronicle Event
            </h3>
            {events.length > 1 && (
              <select
                value={selectedEventId || ''}
                onChange={(e) => handleSelectEvent(e.target.value)}
                className={styles.input}
                style={{ width: 'auto', fontSize: '0.78rem', padding: '4px 8px' }}
                aria-label="Select Target Event"
              >
                {events.map(ev => {
                  const display = ev.elysium_name ? `${ev.elysium_name} (${cleanTitle(ev.title)})` : cleanTitle(ev.title);
                  return (
                    <option key={ev.id} value={ev.id}>
                      {display} ({formatEuDate(ev.date)})
                    </option>
                  );
                })}
              </select>
            )}
          </div>

          <form onSubmit={handleSaveEvent} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <label className={styles.labeledInput}>
              <span>Event Name</span>
              <input
                type="text"
                className={styles.input}
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                placeholder="Event Title"
                required
              />
            </label>

            <label className={styles.labeledInput}>
              <span>Date and Time</span>
              <input
                type="datetime-local"
                className={styles.input}
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                required
              />
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
              <input type="checkbox" checked={eventIsElysium} onChange={(e) => setEventIsElysium(e.target.checked)} />
              Elysium (the Keeper of Elysium sends its invitation from Court Actions)
            </label>

            {eventIsElysium && (
              <>
                <label className={styles.labeledInput}>
                  <span>Elysium Name (shared with the Keeper)</span>
                  <input
                    type="text"
                    className={styles.input}
                    value={eventElysiumName}
                    onChange={(e) => setEventElysiumName(e.target.value)}
                    placeholder="e.g. The Feast of Thorns"
                    maxLength={160}
                  />
                </label>
                <div style={{ fontSize: '0.78rem', padding: '6px 10px', borderRadius: '6px', background: 'var(--glass-inset)', border: '1px solid var(--glass-border)', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: '18px', color: activeEvent?.discord_posted_at ? '#00e676' : activeEvent?.invitation_published_at ? '#d4af5f' : '#b0bec5' }}>
                    {activeEvent?.discord_posted_at ? 'mark_email_read' : 'mail'}
                  </span>
                  <span>
                    {activeEvent?.discord_posted_at
                      ? `Discord invitation sent on ${formatEuDate(activeEvent.discord_posted_at)}`
                      : activeEvent?.invitation_published_at
                        ? 'Published: will auto send to Discord on the Monday before gathering (or upon publication during event week)'
                        : 'Draft or not published: will auto send on the Monday before gathering once published'}
                  </span>
                </div>
              </>
            )}

            <label className={styles.labeledInput}>
              <span>Description or Venue</span>
              <textarea
                className={styles.input}
                value={eventDescription}
                onChange={(e) => setEventDescription(e.target.value)}
                rows="2"
                placeholder="Optional description or IC location"
              />
            </label>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.25rem' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                {activeEvent?.date ? `Scheduled for ${formatEuDate(activeEvent.date)}` : 'No date set'}
              </span>
              <button
                type="submit"
                className={`${styles.btn} ${styles.btnPrimary}`}
                disabled={savingEvent || !eventTitle || !eventDate}
                style={{ fontSize: '0.8rem', padding: '0.45rem 1rem' }}
              >
                {savingEvent ? 'Saving...' : 'Save Event Name and Date'}
              </button>
            </div>
          </form>
        </div>

        {/* Feature 2: Active Downtimes Automation */}
        <div style={{ background: 'var(--glass-inset)', padding: '1.25rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span className="material-symbols-outlined" style={{ fontSize: '18px', color: 'var(--color-success)' }}>schedule</span>
              Active Downtime Cycle
            </h3>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '2px 8px', borderRadius: '4px', background: 'rgba(0, 230, 118, 0.15)', color: 'var(--color-success)' }}>
              Phase: {downtimePhase}
            </span>
          </div>

          <div className={styles.rGrid2} style={{ gap: '0.75rem' }}>
            <label className={styles.labeledInput}>
              <span>DT Opening Date</span>
              <input
                type="date"
                className={styles.input}
                value={downtimeOpening}
                onChange={(e) => setDowntimeOpening(e.target.value)}
              />
            </label>

            <label className={styles.labeledInput}>
              <span>DT Deadline (Close)</span>
              <input
                type="date"
                className={styles.input}
                value={downtimeDeadline}
                onChange={(e) => setDowntimeDeadline(e.target.value)}
              />
            </label>

            <label className={styles.labeledInput}>
              <span>Mass Release {massReleaseMode ? '' : '(mode OFF)'}</span>
              <input
                type="datetime-local"
                className={styles.input}
                value={massReleaseDate}
                onChange={(e) => setMassReleaseDate(e.target.value)}
                title="When held resolutions go out. Defaults to the morning after the deadline. Turn mass release on or off in the Downtimes tab."
              />
            </label>

            <label className={styles.labeledInput}>
              <span>Project Deadline</span>
              <input
                type="date"
                className={styles.input}
                value={projectDeadline}
                onChange={(e) => setProjectDeadline(e.target.value)}
              />
            </label>

            <label className={styles.labeledInput}>
              <span>Banner Countdown</span>
              <div style={{ display: 'flex', gap: '6px' }}>
                <input
                  type="datetime-local"
                  className={styles.input}
                  value={bannerCountdown}
                  onChange={(e) => setBannerCountdown(e.target.value)}
                  title="The countdown shown in the site-wide banner. Saved on its own; the banner text is edited in the Master tab."
                />
                <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={saveBannerCountdown} style={{ fontSize: '0.78rem', padding: '0.3rem 0.7rem' }}>Save</button>
              </div>
            </label>
          </div>

          {/* Individual Feature: Auto calculate DT Close 1 week before event */}
          <div style={{ padding: '0.75rem', borderRadius: '6px', background: 'rgba(157, 124, 255, 0.08)', border: '1px solid rgba(157, 124, 255, 0.25)', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--accent-purple)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>bolt</span>
              Automatic DT Close Rule
            </div>
            <p style={{ margin: 0, fontSize: '0.76rem', color: 'var(--text-secondary)', lineHeight: 1.3 }}>
              Downtimes close 1 week before the event. If the event is on Saturday, downtimes close on the preceding Sunday at midnight.
            </p>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              onClick={handleAutoCalculateDtClose}
              disabled={savingDt || !activeEvent}
              style={{ alignSelf: 'flex-start', fontSize: '0.78rem', padding: '0.4rem 0.8rem', marginTop: '2px' }}
            >
              {savingDt ? 'Setting...' : 'Calculate and Set DT Close from Next Event'}
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', flexWrap: 'wrap', gap: '0.5rem' }}>
            <select
              value={downtimePhase}
              onChange={(e) => setDowntimePhase(e.target.value)}
              className={styles.input}
              style={{ width: 'auto', fontSize: '0.78rem', padding: '4px 8px' }}
              aria-label="Downtime Active Phase"
            >
              <option value="standard">Monthly Actions open</option>
              <option value="project">Long Term Projects open</option>
              <option value="closed">Submissions closed</option>
            </select>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnSecondary}`}
              onClick={handleSaveDowntimes}
              disabled={savingDt}
              style={{ fontSize: '0.78rem', padding: '0.45rem 0.9rem' }}
            >
              {savingDt ? 'Saving...' : 'Save Downtime Dates'}
            </button>
          </div>
        </div>
      </div>

      {/* Feature 3: Multiple Downtime Operations & Bulk Paste Tool */}
      <div style={{ background: 'var(--glass-inset)', padding: '1.25rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)', marginBottom: '2rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h3 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span className="material-symbols-outlined" style={{ fontSize: '20px', color: 'var(--accent-purple)' }}>playlist_add_check</span>
              Multiple Downtime Operations Manager
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Configure and schedule multiple future downtime cycles. Paste them in bulk or auto generate all 12 from chronicle events.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnSecondary}`}
              onClick={handleAutoGenerateCycles}
              disabled={savingCycles || events.length === 0}
              style={{ fontSize: '0.78rem', padding: '0.4rem 0.8rem', display: 'flex', alignItems: 'center', gap: '4px' }}
              title="Auto generate cycles for all 12 chronicle events"
            >
              <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>auto_awesome</span>
              Generate from All 12 Events
            </button>

            <button
              type="button"
              className={`${styles.btn} ${styles.btnSecondary}`}
              onClick={() => setBulkPasteOpen(prev => !prev)}
              style={{ fontSize: '0.78rem', padding: '0.4rem 0.8rem', display: 'flex', alignItems: 'center', gap: '4px' }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>content_paste</span>
              {bulkPasteOpen ? 'Close Paste Tool' : 'Bulk Paste DT Cycles'}
            </button>
          </div>
        </div>

        {/* Bulk Paste Area (Expandable) */}
        {bulkPasteOpen && (
          <div style={{ background: 'rgba(0, 0, 0, 0.4)', padding: '1rem', borderRadius: '8px', border: '1px solid rgba(157, 124, 255, 0.3)', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--accent-purple)' }}>
              Paste Multiple Downtime Cycles
            </div>
            <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              Paste lines formatted as: Opening Date, Closing Date, Cycle Title (e.g. 2026/09/20, 2026/10/04, Cycle 2), tab separated from spreadsheets, or JSON.
            </p>
            <textarea
              className={styles.input}
              rows="5"
              value={bulkPasteText}
              onChange={(e) => setBulkPasteText(e.target.value)}
              placeholder={`2026/09/01, 2026/09/13, DT Cycle 1\n2026/09/20, 2026/10/04, DT Cycle 2\n2026/10/11, 2026/10/25, DT Cycle 3`}
              style={{ fontFamily: 'monospace', fontSize: '0.82rem' }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnSecondary}`}
                onClick={() => setBulkPasteOpen(false)}
                style={{ fontSize: '0.78rem' }}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnPrimary}`}
                onClick={handleParseBulkPaste}
                disabled={!bulkPasteText.trim() || savingCycles}
                style={{ fontSize: '0.78rem' }}
              >
                {savingCycles ? 'Importing...' : 'Parse and Add Cycles'}
              </button>
            </div>
          </div>
        )}

        {/* Single Cycle Quick Add Row */}
        <form onSubmit={handleAddSingleCycle} className={styles.rFormRow}>
          <label className={styles.labeledInput} style={{ margin: 0 }}>
            <span>New Cycle Name</span>
            <input
              type="text"
              className={styles.input}
              value={newCycleTitle}
              onChange={(e) => setNewCycleTitle(e.target.value)}
              placeholder="e.g. DT Cycle 3"
              style={{ padding: '6px 10px', fontSize: '0.8rem' }}
            />
          </label>
          <label className={styles.labeledInput} style={{ margin: 0 }}>
            <span>Opening Date</span>
            <input
              type="date"
              className={styles.input}
              value={newCycleOpening}
              onChange={(e) => setNewCycleOpening(e.target.value)}
              style={{ padding: '5px 8px', fontSize: '0.8rem' }}
            />
          </label>
          <label className={styles.labeledInput} style={{ margin: 0 }}>
            <span>Closing Date</span>
            <input
              type="date"
              className={styles.input}
              value={newCycleClosing}
              onChange={(e) => setNewCycleClosing(e.target.value)}
              style={{ padding: '5px 8px', fontSize: '0.8rem' }}
            />
          </label>
          <button
            type="submit"
            className={`${styles.btn} ${styles.btnPrimary}`}
            disabled={!newCycleTitle || !newCycleClosing || savingCycles}
            style={{ padding: '6px 12px', fontSize: '0.8rem', height: '36px' }}
          >
            Add Cycle
          </button>
        </form>

        {/* Cycles Roster Table */}
        <div style={{ marginTop: '0.5rem', overflowX: 'auto' }}>
          {dtCycles.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)', background: 'rgba(255,255,255,0.02)', borderRadius: '6px', fontSize: '0.82rem' }}>
              No multiple downtime operations configured yet. Click "Generate from All 12 Events" or "Bulk Paste DT Cycles" to add them.
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--glass-border)', color: 'var(--text-secondary)', textAlign: 'left' }}>
                  <th style={{ padding: '8px' }}>Operation / Cycle</th>
                  <th style={{ padding: '8px' }}>Opening Date</th>
                  <th style={{ padding: '8px' }}>Closing Deadline</th>
                  <th style={{ padding: '8px' }}>Mass Release</th>
                  <th style={{ padding: '8px' }}>Ghoul Upkeep</th>
                  <th style={{ padding: '8px' }}>Active in System</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {dtCycles.map((cycle) => {
                  const isActive = downtimeOpening === cycle.opening_date && downtimeDeadline === cycle.closing_date;
                  return (
                    <tr
                      key={cycle.id}
                      style={{
                        borderBottom: '1px solid rgba(255,255,255,0.04)',
                        background: isActive ? 'rgba(0, 230, 118, 0.05)' : 'transparent'
                      }}
                    >
                      <td style={{ padding: '8px', fontWeight: 600, color: 'var(--text-primary)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span className="material-symbols-outlined" style={{ fontSize: '14px', color: 'var(--accent-purple)' }}>event_repeat</span>
                          <span>{cycle.title}</span>
                        </div>
                      </td>
                      <td style={{ padding: '8px' }}>
                        <input
                          type="date"
                          className={styles.input}
                          style={{ padding: '2px 6px', fontSize: '0.78rem', color: 'var(--color-success)', width: 'auto' }}
                          value={cycle.opening_date || ''}
                          onChange={(e) => updateCycle(cycle.id, { opening_date: e.target.value || null })}
                          disabled={savingCycles}
                        />
                      </td>
                      <td style={{ padding: '8px' }}>
                        <input
                          type="date"
                          className={styles.input}
                          style={{ padding: '2px 6px', fontSize: '0.78rem', color: '#ff80ab', fontWeight: 700, width: 'auto' }}
                          value={cycle.closing_date || ''}
                          onChange={(e) => { if (e.target.value) updateCycle(cycle.id, { closing_date: e.target.value }); }}
                          disabled={savingCycles}
                        />
                      </td>
                      <td style={{ padding: '8px' }}>
                        <input
                          type="datetime-local"
                          className={styles.input}
                          style={{ padding: '2px 6px', fontSize: '0.78rem', width: 'auto', color: releaseBeforeClose(cycle) ? '#ff5252' : '#9ccfff', fontWeight: releaseBeforeClose(cycle) ? 800 : 400 }}
                          value={(cycle.release_date || '').slice(0, 16)}
                          onChange={(e) => { if (e.target.value) updateCycle(cycle.id, { release_date: e.target.value }); }}
                          disabled={savingCycles}
                          title={releaseBeforeClose(cycle)
                            ? 'This release is before the deadline ends (23:59 on the closing day): players would get resolutions while still writing actions'
                            : 'When this cycle\'s held resolutions go out'}
                        />
                      </td>
                      <td style={{ padding: '8px' }}>
                        <input
                          type="datetime-local"
                          className={styles.input}
                          style={{ padding: '2px 6px', fontSize: '0.78rem', width: 'auto', color: '#ffd59a' }}
                          value={(cycle.ghoul_feeding_date || '').slice(0, 16)}
                          onChange={(e) => { if (e.target.value) updateCycle(cycle.id, { ghoul_feeding_date: e.target.value }); }}
                          disabled={savingCycles}
                          title="When this cycle's unfed ghouls are fed automatically (or starve)"
                        />
                      </td>
                      <td style={{ padding: '8px' }}>
                        {isActive ? (
                          <span style={{ fontSize: '0.7rem', fontWeight: 800, padding: '2px 8px', borderRadius: '4px', background: 'rgba(0, 230, 118, 0.18)', color: 'var(--color-success)' }}>
                            CURRENT ACTIVE
                          </span>
                        ) : (
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnSecondary}`}
                            onClick={() => handleSetActiveCycle(cycle)}
                            style={{ fontSize: '0.7rem', padding: '2px 8px' }}
                          >
                            Set Active
                          </button>
                        )}
                      </td>
                      <td style={{ padding: '8px', textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => handleDeleteCycle(cycle.id)}
                          className={`${styles.btn} ${styles.btnDanger}`}
                          style={{ fontSize: '0.7rem', padding: '2px 6px' }}
                          title="Delete this cycle"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Feature 4: Simulated / Fake RSVP System */}
      <div style={{ background: 'var(--glass-inset)', padding: '1.25rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)', marginBottom: '2rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h3 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span className="material-symbols-outlined" style={{ fontSize: '20px', color: '#00e5ff' }}>how_to_reg</span>
              Simulated RSVP Attendance System
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Simulate player RSVPs and attendance counts for {activeEvent ? cleanTitle(activeEvent.title) : 'the next event'}.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={rsvpEnabled}
                onChange={(e) => setRsvpEnabled(e.target.checked)}
                style={{ width: '16px', height: '16px', accentColor: 'var(--accent-purple)' }}
              />
              RSVP Simulation Active
            </label>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnSecondary}`}
              onClick={handleShuffleRsvp}
              style={{ fontSize: '0.78rem', padding: '0.4rem 0.8rem', display: 'flex', alignItems: 'center', gap: '4px' }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>shuffle</span>
              Regenerate Roster
            </button>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              onClick={handleSaveRsvp}
              disabled={savingRsvp}
              style={{ fontSize: '0.78rem', padding: '0.4rem 0.9rem' }}
            >
              {savingRsvp ? 'Saving...' : 'Save RSVP Settings'}
            </button>
          </div>
        </div>

        {/* Counters */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
          <div style={{ background: 'rgba(0, 230, 118, 0.08)', border: '1px solid rgba(0, 230, 118, 0.25)', padding: '0.75rem', borderRadius: '6px', textAlign: 'center' }}>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--color-success)' }}>{rsvpCount}</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Confirmed Attendees</div>
          </div>
          <div style={{ background: 'rgba(255, 204, 0, 0.08)', border: '1px solid rgba(255, 204, 0, 0.25)', padding: '0.75rem', borderRadius: '6px', textAlign: 'center' }}>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--color-warn)' }}>{rsvpMaybeCount}</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Tentative RSVPs</div>
          </div>
          <div style={{ background: 'rgba(157, 124, 255, 0.08)', border: '1px solid rgba(157, 124, 255, 0.25)', padding: '0.75rem', borderRadius: '6px', textAlign: 'center' }}>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--accent-purple)' }}>{Number(rsvpCount) + Number(rsvpMaybeCount)}</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Total Projected Kindred</div>
          </div>
        </div>

        {/* Inputs to tune counts */}
        <div className={styles.rGrid2} style={{ gap: '1rem' }}>
          <label className={styles.labeledInput}>
            <span>Confirmed Attendees Count</span>
            <input
              type="number"
              min="1"
              max="100"
              className={styles.input}
              value={rsvpCount}
              onChange={(e) => setRsvpCount(Math.max(1, parseInt(e.target.value, 10) || 1))}
            />
          </label>
          <label className={styles.labeledInput}>
            <span>Tentative Attendees Count</span>
            <input
              type="number"
              min="0"
              max="50"
              className={styles.input}
              value={rsvpMaybeCount}
              onChange={(e) => setRsvpMaybeCount(Math.max(0, parseInt(e.target.value, 10) || 0))}
            />
          </label>
        </div>

        {/* Attendees List preview */}
        <div style={{ marginTop: '0.5rem' }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
            Simulated Attendees Roster ({rsvpList.length} Kindred)
          </div>
          <div style={{ maxHeight: '220px', overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '8px', paddingRight: '4px' }}>
            {rsvpList.map(item => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '8px 10px',
                  background: 'rgba(255, 255, 255, 0.02)',
                  border: '1px solid var(--glass-border)',
                  borderRadius: '6px',
                  fontSize: '0.78rem'
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{item.name}</div>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.72rem' }}>
                    Clan: {item.clan} , Player: {item.player}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    padding: '2px 6px',
                    borderRadius: '4px',
                    background: item.status === 'Attending' ? 'rgba(0, 230, 118, 0.15)' : 'rgba(255, 204, 0, 0.15)',
                    color: item.status === 'Attending' ? 'var(--color-success)' : 'var(--color-warn)'
                  }}
                >
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Feature 5: Chronicle Sessions & Downtime Deadlines Tracker */}
      <div style={{ background: 'var(--glass-inset)', padding: '1.25rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)', marginBottom: '2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            <h3 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span className="material-symbols-outlined" style={{ fontSize: '20px', color: 'var(--accent-purple)' }}>date_range</span>
              Chronicle Sessions and Downtime Deadlines
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              All 12 chronicle events with their automatically computed Sunday downtime closing deadlines (1 week prior). Click any session to view its month in the calendar below.
            </p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '10px' }}>
          {chronicleSchedule.map(item => (
            <div
              key={item.id}
              onClick={() => handleSelectEvent(item.id)}
              style={{
                background: item.isNext ? 'rgba(157, 124, 255, 0.12)' : 'rgba(255, 255, 255, 0.02)',
                border: item.isNext ? '1px solid var(--accent-purple)' : '1px solid var(--glass-border)',
                borderRadius: '8px',
                padding: '10px 12px',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)', lineHeight: 1.3 }}>
                  {item.title}
                </div>
                {item.isNext && (
                  <span style={{ fontSize: '0.62rem', fontWeight: 800, padding: '2px 6px', borderRadius: '4px', background: 'var(--accent-purple)', color: '#fff', whiteSpace: 'nowrap' }}>
                    NEXT
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.76rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#ffd54f' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>celebration</span>
                  <span>Event: {formatEuDate(item.eventDateStr)}</span>
                </div>
                {item.closeDateStr ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#ff80ab' }}>
                    <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>alarm_off</span>
                    <span>DT Close: Sunday {formatEuDate(item.closeDateStr)}</span>
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
                    <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>history_toggle_off</span>
                    <span>No Downtime Cycle: Past Time Event</span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Feature 6: Interactive Comms & Events Operational Calendar */}
      <div style={{ background: 'var(--glass-inset)', padding: '1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--glass-border)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
          <div>
            <h3 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span className="material-symbols-outlined" style={{ fontSize: '20px', color: 'var(--accent-purple)' }}>calendar_view_month</span>
              Interactive Comms Schedule Calendar
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Click any date box to cycle through comms states. Badges and icons highlight Live Events, DT Close deadlines, and DT Opening dates across all scheduled operations.
            </p>
          </div>
        </div>

        {renderCalendar()}
      </div>
    </div>
  );
}
