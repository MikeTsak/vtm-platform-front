// src/components/GlobalBanner.jsx
import React, { useState, useEffect } from 'react';
import api from '../core/api';
import styles from '../styles/GlobalBanner.module.css';
import { sanitizeHtml } from '../utils/sanitizeHtml';
import { setServerSnow, setSnowGrass, setSnowLive } from './Snowfall';

// Until 00:05 Athens, when the snow game's grass day starts and ends (server: snowGame.js grassDay), plus
// up to a minute so open pages don't all ask at once. The stream only speaks when an admin saves something.
const msToRollover = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Athens', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).map((x) => [x.type, Number(x.value)]));
  const secs = (p.hour * 60 + p.minute) * 60 + p.second;
  return (((300 - secs + 86400) % 86400 || 86400) + 1 + Math.random() * 60) * 1000;
};

export default function GlobalBanner() {
  const [config, setConfig] = useState({ enabled: false, message: '', countdown: '' });
  const [timeLeft, setTimeLeft] = useState('');

  // 1. Fetch banner data on load AND listen via SSE
  useEffect(() => {
    // Initial fetch to get immediate data
    const fetchBanner = async () => {
      try {
        const res = await api.get('/system/banner');
        setConfig({
          enabled: res.data.banner_enabled === true || res.data.banner_enabled === 'true',
          message: res.data.banner_message || '',
          countdown: res.data.banner_countdown || ''
        });
        setServerSnow(res.data.snow_enabled === true);
        setSnowGrass(res.data.snow_grass);
        setSnowLive(res.data.snow_live);
      } catch (err) {
        console.error("Failed to load banner", err);
      }
    };
    fetchBanner();
    let rollover;
    let due;
    const arm = () => { const ms = msToRollover(); due = Date.now() + ms; clearTimeout(rollover); rollover = setTimeout(roll, ms); };
    const roll = () => { fetchBanner(); arm(); };
    const onVisible = () => { if (document.visibilityState === 'visible' && Date.now() >= due) roll(); }; // a phone that slept through it
    arm();
    document.addEventListener('visibilitychange', onVisible);

    // Establish Server-Sent Events (SSE) connection for instant updates
    const baseUrl = api.defaults.baseURL || import.meta.env.VITE_API_URL || '';
    const es = new EventSource(`${baseUrl}/system/banner/stream`);

    es.onmessage = (event) => {
      if (event.data === 'ping') return;
      try {
        const data = JSON.parse(event.data);
        setConfig({
          enabled: data.banner_enabled === true || data.banner_enabled === 'true',
          message: data.banner_message || '',
          countdown: data.banner_countdown || ''
        });
        setServerSnow(data.snow_enabled === true);
        setSnowGrass(data.snow_grass);
        setSnowLive(data.snow_live);
      } catch (e) {
        console.error("Failed to parse banner stream update", e);
      }
    };

    es.onerror = () => {
      console.warn("Banner SSE connection lost. Will automatically reconnect.");
    };

    return () => {
      clearTimeout(rollover);
      document.removeEventListener('visibilitychange', onVisible);
      es.close();
    };
  }, []);

  // 2. Handle countdown logic
  useEffect(() => {
    if (!config.enabled || !config.countdown) return;
    
    const target = new Date(config.countdown).getTime();
    if (isNaN(target)) return;
    
    const updateTimer = () => {
      const now = new Date().getTime();
      const diff = target - now;
      
      if (diff <= 0) {
        setTimeLeft('00d 00h 00m 00s');
        return true; // Stop timer
      }
      
      const d = Math.floor(diff / (1000 * 60 * 60 * 24));
      const h = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const s = Math.floor((diff % (1000 * 60)) / 1000);
      
      setTimeLeft(`${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`);
      return false; // Keep running
    };

    updateTimer(); 
    
    const timerId = setInterval(() => {
      const done = updateTimer();
      if (done) clearInterval(timerId);
    }, 1000);

    return () => clearInterval(timerId);
  }, [config.countdown, config.enabled]);

  if (!config.enabled) return null;

  return (
    <div className={`${styles.bannerContainer} no-print`}>
      {config.message && (
        <span 
          className={styles.message}
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(config.message) }}
        />
      )}
      
      {config.countdown && timeLeft && (
        <span className={styles.countdownBadge}>
          ⏳ {timeLeft}
        </span>
      )}
    </div>
  );
}