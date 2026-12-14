// src/App.jsx
import React, { useContext, useState, useEffect, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { HelmetProvider, Helmet } from 'react-helmet-async';
import AuthProvider, { AuthCtx } from './AuthContext';
import ThemeProvider from './ThemeContext';
import { NotificationProvider } from '../context/NotificationContext';
import NotificationBanner from '../features/notification/NotificationBanner';
import api from './api';
import { Skeleton } from 'boneyard-js/react';
import { trackPageView, setUserId, setUserProperties } from '../utils/analytics';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import { syncWebPush } from '../utils/push';
import { hasPremonitionPower } from '../utils/premonitionPower';

// Pages & Components (Critical Path)
import GlobalBanner from '../components/GlobalBanner';
import Snowfall from '../components/Snowfall';
import OfflineBanner from '../features/notification/OfflineBanner';
import CookieConsent from '../components/CookieConsent';
import Nav from '../ui/Nav';
import Footer from '../ui/Footer';
import Loading from '../ui/Loading';
import ErrorBoundary from '../ui/ErrorBoundary';

import { roleFlags } from './useRole';
const RouteLoader = () => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '80vh', width: '100%' }}>
    <Loading />
  </div>
);

// Lazy Loaded Routes & Components
const Home = lazyWithRetry(() => import('../pages/Home'));
const Login = lazyWithRetry(() => import('../features/auth/Login'));
const Register = lazyWithRetry(() => import('../features/auth/Register'));
const DebugLogin = lazyWithRetry(() => import('../features/auth/DebugLogin'));
const DiceRoller = lazyWithRetry(() => import('../features/dice/DiceRoller'));
const CharacterView = lazyWithRetry(() => import('../features/character/CharacterView'));
const CharacterEdit = lazyWithRetry(() => import('../features/character/CharacterEdit'));
const CharacterSetup = lazyWithRetry(() => import('../features/character/CharacterSetup'));

// A retired character's sheet, read-only (back/services/characterRetirement.js).
function ArchivedCharacter() {
  const { archiveId } = useParams();
  return <CharacterView key={archiveId} loadPath={`/characters/archive/${archiveId}`} readOnly />;
}
const Domains = lazyWithRetry(() => import('../features/domains/Domains'));
const DownTimes = lazyWithRetry(() => import('../features/downtimes/DownTimes'));
const FeedingPage = lazyWithRetry(() => import('../features/feeding/FeedingPage'));
const Boons = lazyWithRetry(() => import('../features/boons/Boons'));
const MediaViewer = lazyWithRetry(() => import('../pages/MediaViewer'));
const Premonitions = lazyWithRetry(() => import('../features/premonitions/Premonitions'));
const News = lazyWithRetry(() => import('../features/news/News'));
const OutletView = lazyWithRetry(() => import('../features/news/OutletView'));
const PublicArticleView = lazyWithRetry(() => import('../features/news/PublicArticleView'));
const NotFound = lazyWithRetry(() => import('../pages/404'));
const Hierarchy = lazyWithRetry(() => import('../features/court/HierarchyView'));
const Announcements = lazyWithRetry(() => import('../features/announcements/AnnouncementsView'));
const Coteries = lazyWithRetry(() => import('../features/coterie/CoterieManager'));
const CourtActions = lazyWithRetry(() => import('../features/court/CourtActions'));
const LiveSession = lazyWithRetry(() => import('../features/live-session/LiveSession'));
const LiveSessionDashboard = lazyWithRetry(() => import('../features/admin/LiveSessionDashboard'));
const SchreckNet = lazyWithRetry(() => import('../features/comms/schrecknet/SchreckNet'));
const SurfaceWeb = lazyWithRetry(() => import('../features/comms/surfaceweb/SurfaceWeb'));
const AnonymousNotesPage = lazyWithRetry(() => import('../features/comms/notes/AnonymousNotesPage'));
const Admin = lazyWithRetry(() => import('../features/admin/Admin'));
const AdminKnowledgeBase = lazyWithRetry(() => import('../features/admin/AdminKnowledgeBase'));
const NPCs = lazyWithRetry(() => import('../features/npcs/NPCs'));
const AdminNPCView = lazyWithRetry(() => import('../features/admin/AdminNPCView'));
const RetainersView = lazyWithRetry(() => import('../features/character/RetainersView'));
const ClaimItemPage = lazyWithRetry(() => import('../features/inventory/ClaimItemPage'));
const ForgotPassword = lazyWithRetry(() => import('../features/auth/ForgotPassword'));
const ResetPassword = lazyWithRetry(() => import('../features/auth/ResetPassword'));
const Terms = lazyWithRetry(() => import('../pages/Terms'));
const Legal = lazyWithRetry(() => import('../pages/Legal'));
const Privacy = lazyWithRetry(() => import('../pages/Privacy'));
const ClearCache = lazyWithRetry(() => import('../pages/ClearCache'));

function Private({ children }) {
  const { user, loading } = useContext(AuthCtx);
  const location = useLocation();
  if (loading) return <RouteLoader />;
  // Login sends them back here (a scanned /item/<code> link must survive signing in).
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return children;
}

function AdminOnly({ children }) {
  const { user, loading } = useContext(AuthCtx);
  if (loading) return <RouteLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (!roleFlags(user).isAdmin) return <Navigate to="/" replace />;
  return children;
}

// Wrapper for Admins or Court users (Storytellers running Live Sessions, Boons, etc.)
function CourtOnly({ children }) {
  const { user, loading } = useContext(AuthCtx);
  if (loading) return <RouteLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (!roleFlags(user).isCourt) return <Navigate to="/" replace />;
  return children;
}

// Wrapper for Malkavians or Admins
function MalkavianOrAdminOnly({ children }) {
  const { user, loading: authLoading } = useContext(AuthCtx);
  const [loading, setLoading] = useState(true);
  const [isAllowed, setIsAllowed] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      setIsAllowed(false);
      return;
    }
    api.get('/characters/me')
      .then(({ data }) => {
        const isMalkavian = data.character?.clan?.toLowerCase() === 'malkavian';
        const hasPower = hasPremonitionPower(data.character?.sheet);
        setIsAllowed(!!user && (roleFlags(user).isAdmin || (isMalkavian && hasPower)));
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
        setIsAllowed(false);
      });
  }, [user, authLoading]);

  if (loading) {
    return <RouteLoader />;
  }

  if (!isAllowed) {
    return <Navigate to="/" replace />;
  }

  return children;
}

// Always visible while an admin is inside a player's account via a debug code,
// so it can't be mistaken for the admin's own session.
function DebugSessionBar() {
  const { user, logout } = useContext(AuthCtx);
  if (!user?.imp) return null;
  const end = async () => { await logout(); window.location.assign('/login'); };
  return (
    <div role="status" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', padding: '0.4rem 1rem', background: '#b45309', color: '#fff', fontSize: '0.9rem', position: 'sticky', top: 0, zIndex: 10000 }}>
      <span className="material-symbols-outlined" aria-hidden="true">bug_report</span>
      <span>Debug session: you are signed in as <strong>{user.display_name || user.email}</strong>. Actions are real.</span>
      <button type="button" onClick={end} style={{ background: '#fff', color: '#b45309', border: 0, borderRadius: 4, padding: '0.2rem 0.6rem', cursor: 'pointer', fontWeight: 600 }}>End session</button>
    </div>
  );
}

const IMMERSIVE_ROUTES = ['/schrecknet'];
const IMMERSIVE_PREFIXES = ['/admin/character/'];

const ROUTE_TITLES = {
  '/': 'Home : Erebus Portal | Athens Through Time',
  '/character': 'Character Sheet : Erebus Portal',
  '/retainers': 'Retainers : Erebus Portal',
  '/make': 'Character Builder : Erebus Portal',
  '/domains': 'Athens Domains : Erebus Portal',
  '/downtimes': 'Downtimes : Erebus Portal',
  '/feeding': 'Feeding : Erebus Portal',
  '/boons': 'Boons Ledger : Erebus Portal',
  '/schrecknet': 'SchreckNet : Erebus Portal',
  '/surfaceweb': 'Surface Web : Erebus Portal',
  '/notes': 'Anonymous Notes : Erebus Portal',
  '/live-session': 'Live Session : Erebus Portal',
  '/court/hierarchy': 'Court Hierarchy : Erebus Portal',
  '/court/announcements': 'Court Decrees : Erebus Portal',
  '/court/coteries': 'Coteries : Erebus Portal',
  '/court/actions': 'Court Actions : Erebus Portal',
  '/premonitions': 'Premonitions : Erebus Portal',
  '/admin': 'Admin Console : Erebus Portal',
  '/admin/live-session': 'Admin Live Session : Erebus Portal',
  '/admin/knowledge-base': 'Knowledge Base : Erebus Portal',
  '/admin/npcs': 'Admin NPCs : Erebus Portal',
};

function AppLayout() {
  const location = useLocation();
  const isImmersive = IMMERSIVE_ROUTES.includes(location.pathname)
    || IMMERSIVE_PREFIXES.some(prefix => location.pathname.startsWith(prefix));
  const { user } = useContext(AuthCtx);

  useEffect(() => {
    import('cuelume').then(({ bind }) => bind());
  }, []);

  useEffect(() => {
    if (user !== null) {
      import('cuelume').then(({ setEnabled }) => {
        // user.ui_sounds_enabled defaults to true if not specified
        setEnabled(user.ui_sounds_enabled !== false);
      });
    }
  }, [user]);

  useEffect(() => {
    if (roleFlags(user).isAdmin) {
      document.body.classList.add('admin-theme');
    } else {
      document.body.classList.remove('admin-theme');
    }

    // Google Analytics: Track User Identity
    if (user) {
      setUserId(user.id);
      
      // Fetch character to get Clan and Sect for tracking demographics
      api.get('/characters/me').then(({ data }) => {
        if (data.character) {
          setUserProperties({
            clan: data.character.clan || 'Unknown',
            sect: data.character.sect || 'Unknown'
          });
        }
      }).catch(() => { /* skip if err */ });
    }
  }, [user]);

  // Re-register this device's push subscription for whoever is signed in.
  // Debug sessions are skipped: the server refuses them (it would move the
  // admin's device onto the player).
  useEffect(() => {
    if (user && !user.imp) syncWebPush().catch(() => { });
  }, [user?.id, user?.imp]);

  // Google Analytics: Track Page Views
  useEffect(() => {
    trackPageView(location.pathname);
  }, [location]);

  // Track user online time (Heartbeat with AFK / Idle detection)
  useEffect(() => {
    if (!user) return;

    const IDLE_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes of no user interaction = AFK
    let lastActivityTime = Date.now();
    let isCurrentlyIdle = false;

    const ping = () => {
      const now = Date.now();
      const isIdle = now - lastActivityTime > IDLE_TIMEOUT_MS;
      // Only log time if tab is visible and player is active (not AFK)
      if (document.visibilityState === 'visible' && !isIdle) {
        api.post('/activity/heartbeat').catch(() => { /* skip errors */ });
      }
    };

    const handleUserActivity = () => {
      const now = Date.now();
      const wasIdle = isCurrentlyIdle || (now - lastActivityTime > IDLE_TIMEOUT_MS);
      lastActivityTime = now;
      isCurrentlyIdle = false;

      // If returning from AFK while tab is visible, immediately log presence
      if (wasIdle && document.visibilityState === 'visible') {
        ping();
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        handleUserActivity();
      }
    };

    // User interaction events that indicate active presence
    const activityEvents = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'];
    const listenerOptions = { passive: true };

    activityEvents.forEach((evt) => {
      window.addEventListener(evt, handleUserActivity, listenerOptions);
    });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Initial ping on load
    ping();

    // Regular 60 second heartbeat interval
    const intervalId = setInterval(ping, 60000);

    return () => {
      clearInterval(intervalId);
      activityEvents.forEach((evt) => {
        window.removeEventListener(evt, handleUserActivity);
      });
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user]);

  return (
    <div
      style={
        isImmersive
          ? { display: 'flex', flexDirection: 'column', height: '100dvh', overflow: 'hidden' }
          : { display: 'flex', flexDirection: 'column', minHeight: '100dvh' }
      }
    >
      <Helmet>
        <title>{ROUTE_TITLES[location.pathname] || 'Erebus Portal : Athens Through Time'}</title>
        <link rel="canonical" href={`https://portal.attlarp.gr${location.pathname}`} />
      </Helmet>
      <OfflineBanner />
      <GlobalBanner />
      {/* the snow + its Easter-egg game can never take the site down with it */}
      <ErrorBoundary fallback={null}><Snowfall /></ErrorBoundary>
      <DebugSessionBar />
      <Nav />
      <div
        style={
          isImmersive
            ? { flex: '1 1 auto', minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }
            : { flexGrow: 1 }
        }
      >
        {/* A crash in one page (or a chunk that failed to load) shows a Reload
            message instead of blanking the whole app; navigating resets it. */}
        <ErrorBoundary key={location.pathname}>
        <Suspense fallback={<RouteLoader />}>
          <Routes>
            <Route path="/" element={<Private><Home /></Private>} />
            <Route path="/character" element={<Private><CharacterView /></Private>} />
            <Route path="/character/archive/:archiveId" element={<Private><ArchivedCharacter /></Private>} />
            <Route path="/retainers" element={<Private><RetainersView /></Private>} />
            <Route path="/item/:code" element={<Private><ClaimItemPage /></Private>} />
            <Route path="/make" element={<Private><CharacterSetup /></Private>} />
            <Route path="/domains" element={<Private><Domains /></Private>} />
            <Route path="/downtimes" element={<Private><DownTimes /></Private>} />
            <Route path="/feeding" element={<Private><FeedingPage /></Private>} />
            <Route path="/boons" element={<Private><Boons /></Private>} />
            <Route path="/schrecknet" element={<Private><SchreckNet /></Private>} />
            <Route path="/surfaceweb" element={<Private><SurfaceWeb /></Private>} />
            <Route path="/notes" element={<Private><AnonymousNotesPage /></Private>} />
            <Route path="/live-session" element={<Private><LiveSession /></Private>} />
            <Route path="/court" element={<Navigate to="/court/hierarchy" replace />} />
            <Route path="/court/hierarchy" element={<Private><Hierarchy /></Private>} />
            <Route path="/court/announcements" element={<Private><Announcements /></Private>} />
            <Route path="/court/announcements/:id" element={<PublicArticleView />} />
            <Route path="/court/coteries" element={<Private><Coteries /></Private>} />
            <Route path="/court/actions" element={<CourtOnly><CourtActions /></CourtOnly>} />

            <Route path="/news" element={<News />} />
            <Route path="/news/outlet/:theme" element={<OutletView />} />
            <Route path="/news/:id" element={<PublicArticleView />} />
            <Route path="/rumors" element={<News />} />
            <Route path="/rumors/:id" element={<PublicArticleView />} />

            <Route path="/admin" element={<AdminOnly><Admin /></AdminOnly>} />
            <Route path="/admin/live-session" element={<CourtOnly><LiveSessionDashboard /></CourtOnly>} />
            <Route path="/admin/knowledge-base" element={<AdminOnly><AdminKnowledgeBase /></AdminOnly>} />
            <Route path="/admin/npcs" element={<AdminOnly><NPCs /></AdminOnly>} />
            <Route path="/admin/npcs/:id" element={<AdminOnly><AdminNPCView /></AdminOnly>} />
            <Route path="/admin/character/:id" element={<AdminOnly><CharacterEdit /></AdminOnly>} />

            <Route path="/forgot" element={<ForgotPassword />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset" element={<ResetPassword />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/debug-login" element={<DebugLogin />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/legal" element={<Legal />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/media/:id" element={<MediaViewer />} />
            <Route path="/cache" element={<ClearCache />} />
            <Route path="/Cache" element={<ClearCache />} />

            <Route
              path="/premonitions"
              element={<MalkavianOrAdminOnly><Premonitions /></MalkavianOrAdminOnly>}
            />

            {/* ✅ Catch-all route */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
        </ErrorBoundary>
      </div>
      <NotificationBanner />
      <ErrorBoundary fallback={null}>
        <Suspense fallback={null}>
          <DiceRoller />
        </Suspense>
      </ErrorBoundary>
      <CookieConsent />
      {!isImmersive && <Footer />}
    </div>
  );
}

export default function App() {
  return (
    <HelmetProvider>
      <AuthProvider>
        <ThemeProvider>
          <NotificationProvider>
            <BrowserRouter>
              <AppLayout />
            </BrowserRouter>
          </NotificationProvider>
        </ThemeProvider>
      </AuthProvider>
    </HelmetProvider>
  );
}