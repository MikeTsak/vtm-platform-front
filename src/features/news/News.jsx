import React, { useState, useEffect, useContext, useMemo } from 'react';
import { Helmet } from 'react-helmet-async';
import api, { formatApiError } from '../../core/api';
import { AuthCtx } from '../../core/AuthContext';
import { roleFlags } from '../../core/useRole';
import styles from '../../styles/News.module.css';
import { NEWS_OUTLETS } from '../../constants/outletConstants';
import { apiJoin, isVideoUrl } from '../../utils/newsUtils';
import { sanitizeHtml } from '../../utils/sanitizeHtml';
import { formatAthensDate, formatAthensDateTime } from '../../utils/dateFormatter';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import FaGlyph from '../../ui/FaGlyph';
import CreateNewsModal from './CreateNewsModal';
import EditEntryModal, { EditPencil } from './EditEntryModal';
import FullscreenArticleModal from '../../components/FullscreenArticleModal';
import MarkdownBody from '../../components/MarkdownBody';
import { Skeleton } from 'boneyard-js/react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
// import GoogleAd from '../../components/GoogleAd';

// Admin only: loaded on first open, with the server renderer it needs.
const PrintTool = React.lazy(() => import('../admin/PrintTool'));

// Lowercase and drop accents so "ελλαδα" finds "Ελλάδα".
const norm = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const outletOf = (item) => NEWS_OUTLETS[item.theme] || NEWS_OUTLETS['ERT'];
const writerOf = (item) => item.journalist_name || 'Staff';
const VIEW_KEY = 'news.viewMode';

export default function News() {
  const { user } = useContext(AuthCtx);
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const isRumorsPage = location.pathname.startsWith('/rumors');

  const [modalMode, setModalMode] = useState(null);
  const [editingDraft, setEditingDraft] = useState(null);
  const [showDraftsDrawer, setShowDraftsDrawer] = useState(false);
  const [fullscreenArticle, setFullscreenArticle] = useState(null);
  const [editingEntry, setEditingEntry] = useState(null); // a published article, within its edit hour
  const [fullscreenRumor, setFullscreenRumor] = useState(null);
  const [rumorPrintTarget, setRumorPrintTarget] = useState(null);

  const { isAdmin, isCourt } = roleFlags(user);

  const [printToolOpen, setPrintToolOpen] = useState(false);

  // News browsing: cards or compact list, plus search and filters (both views).
  const [viewMode, setViewMode] = useState(() => (localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'cards'));
  const [query, setQuery] = useState('');
  const [outletFilter, setOutletFilter] = useState('');
  const [writerFilter, setWriterFilter] = useState('');
  const changeView = (mode) => {
    setViewMode(mode);
    localStorage.setItem(VIEW_KEY, mode);
  };

  const handlePrintSingleRumor = (item) => {
    setRumorPrintTarget(item);
    setTimeout(() => {
      window.print();
    }, 200);
  };

  // React Query Fetching
  const { data: myCharData, isLoading: myCharLoading } = useQuery({
    queryKey: ['character', 'me'],
    queryFn: async () => {
      const res = await api.get('/characters/me');
      return res.data;
    },
    enabled: !!user && !isAdmin && !isCourt // Only fetch if not admin/court and logged in
  });

  const { data: newsData, isLoading: newsLoading } = useQuery({
    queryKey: ['news', !!user],
    queryFn: async () => {
      const res = await api.get(user ? '/news' : '/news/public');
      return res.data;
    }
  });

  const { data: rumorsData, isLoading: rumorsLoading } = useQuery({
    queryKey: ['rumors'],
    queryFn: async () => {
      const res = await api.get('/rumors');
      return res.data;
    },
    enabled: !!user // Only fetch rumors if logged in
  });

  const { data: myThemes, isLoading: themesLoading } = useQuery({
    queryKey: ['my-themes'],
    queryFn: async () => {
      const res = await api.get('/news/my-themes');
      return res.data;
    },
    enabled: !!user && !isRumorsPage
  });

  const { data: draftsData } = useQuery({
    queryKey: ['news-drafts'],
    queryFn: async () => {
      const res = await api.get('/news/drafts');
      return res.data;
    },
    enabled: !!user && !isRumorsPage && (isAdmin || (myThemes && (myThemes.all || myThemes.length > 0)))
  });
  const myDrafts = draftsData?.drafts || [];

  const handleDeleteDraft = async (id) => {
    if (!window.confirm('Permanently delete this draft?')) return;
    try {
      await api.delete(`/news/drafts/${id}`);
      toast.success('Draft deleted');
      queryClient.invalidateQueries({ queryKey: ['news-drafts'] });
    } catch (e) {
      toast.error(formatApiError(e, 'Failed to delete draft'));
    }
  };

  const deleteNewsMutation = useMutation({
    mutationFn: async (id) => {
      await api.delete(`/news/${id}`);
    },
    onSuccess: () => {
      toast.success('News article deleted');
      queryClient.invalidateQueries({ queryKey: ['news'] });
    },
    onError: (err) => {
      toast.error(formatApiError(err, 'Failed to delete article'));
    }
  });

  const broadcastNewsMutation = useMutation({
    mutationFn: async (id) => {
      await api.post(`/news/${id}/broadcast`);
    },
    onSuccess: () => {
      toast.success('News/Announcement broadcasted to Discord');
    },
    onError: (err) => {
      toast.error(formatApiError(err, 'Failed to broadcast'));
    }
  });

  const deleteRumorMutation = useMutation({
    mutationFn: async (id) => {
      await api.delete(`/rumors/${id}`);
    },
    onSuccess: () => {
      toast.success('Rumor deleted');
      queryClient.invalidateQueries({ queryKey: ['rumors'] });
    },
    onError: (err) => {
      toast.error(formatApiError(err, 'Failed to delete rumor'));
    }
  });

  const broadcastRumorMutation = useMutation({
    mutationFn: async (id) => {
      await api.post(`/rumors/${id}/broadcast`);
    },
    onSuccess: () => {
      toast.success('Rumor broadcasted to Discord');
    },
    onError: (err) => {
      toast.error(formatApiError(err, 'Failed to broadcast'));
    }
  });

  const loading = newsLoading || rumorsLoading || themesLoading || (myCharLoading && !isAdmin && !isCourt);

  const myChar = myCharData?.character || null;

  // Check if character is active (similar to DownTimes logic)
  const isCharActive = !!user && (isAdmin || isCourt || (myChar && myChar.sheet && myChar.sheet.is_active === true));

  // Can post rumor only if they are an Admin, Court, or an ACTIVE character
  const canPostRumor = isCharActive;

  const rawItems = newsData?.items || [];
  const items = rawItems.filter(i => i.type === 'news').sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const handleDeleteNews = (id) => {
    if (window.confirm("Delete this news article?")) {
      deleteNewsMutation.mutate(id);
    }
  };

  const handleBroadcastNews = (id) => {
    if (window.confirm("Resend this article to Discord?")) {
      broadcastNewsMutation.mutate(id);
    }
  };

  const handleDeleteRumor = (id) => {
    if (window.confirm("Delete this rumor?")) {
      deleteRumorMutation.mutate(id);
    }
  };

  const handleBroadcastRumor = (id) => {
    if (window.confirm("Resend this rumor to Discord?")) {
      broadcastRumorMutation.mutate(id);
    }
  };

  const outletOptions = useMemo(
    () => [...new Set(items.map(i => i.theme || 'ERT'))].filter(k => NEWS_OUTLETS[k]).sort((a, b) => NEWS_OUTLETS[a].name.localeCompare(NEWS_OUTLETS[b].name)),
    [newsData] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const writerOptions = useMemo(
    () => [...new Set(items.map(writerOf))].sort((a, b) => a.localeCompare(b)),
    [newsData] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const filtersActive = !!(query.trim() || outletFilter || writerFilter);
  const newsItems = useMemo(() => {
    const terms = norm(query).split(/\s+/).filter(Boolean);
    return items.filter(i => {
      if (outletFilter && (i.theme || 'ERT') !== outletFilter) return false;
      if (writerFilter && writerOf(i) !== writerFilter) return false;
      if (!terms.length) return true;
      const hay = norm([outletOf(i).name, i.title, i.subtitle, writerOf(i), (i.body || '').replace(/<[^>]+>/g, ' ')].join(' '));
      return terms.every(t => hay.includes(t));
    });
  }, [newsData, query, outletFilter, writerFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  const rumorItems = (rumorsData?.items || []).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  return (
    <Skeleton loading={loading} name="news-page">
      <div className={styles.page}>
        {!isRumorsPage && (
          <Helmet>
            <title>Official News : Athens Through Time | Erebus Portal</title>
            <meta
              name="description"
              content="In character news bulletins from the Athens Through Time Vampire: The Masquerade chronicle, Camarilla, Anarch, and city happenings reported by the Kindred press."
            />
            <link rel="canonical" href="https://portal.attlarp.gr/news" />
            <meta property="og:title" content="Official News : Athens Through Time" />
            <meta
              property="og:description"
              content="In character news bulletins from the Athens Through Time Vampire: The Masquerade chronicle."
            />
          </Helmet>
        )}
        <header className={styles.header}>
          <h1 className={styles.pageTitle}>{isRumorsPage ? 'Rumors' : 'Official News'}</h1>
          <div className={styles.headerActions}>
            {!isRumorsPage && (isAdmin || (myThemes && (myThemes.all || myThemes.length > 0))) && (
              <>
                {myDrafts.length > 0 && (
                  <button
                    className={styles.createBtn}
                    style={{ background: 'rgba(202, 138, 4, 0.2)', borderColor: '#ca8a04', color: '#fbbf24' }}
                    onClick={() => setShowDraftsDrawer(true)}
                    title="View unpublished article drafts"
                  >
                    <FaGlyph name="fa-floppy-disk" size={13} style={{ marginRight: '6px', verticalAlign: 'text-bottom' }} />
                    Drafts ({myDrafts.length})
                  </button>
                )}
                <button
                  className={styles.createBtn}
                  onClick={() => {
                    setEditingDraft(null);
                    setModalMode('news');
                  }}
                >
                  + Write Article
                </button>
              </>
            )}
            {isRumorsPage && canPostRumor && (
              <button
                className={`${styles.createBtn} ${styles.rumorBtn}`}
                onClick={() => setModalMode('rumor')}
              >
                + Post Rumor
              </button>
            )}
            {isAdmin && (
              <button
                className={`${styles.createBtn} ${styles.printRumorsBtn}`}
                onClick={() => setPrintToolOpen(true)}
                title="Print rumors, news, decrees or boons on A4 or the thermal printer"
              >
                <span className="material-symbols-outlined" style={{ fontSize: '18px', marginRight: '6px', verticalAlign: 'text-bottom' }}>print</span>
                {isRumorsPage ? 'Print Rumors' : 'Print'}
              </button>
            )}
          </div>
          <div className={styles.disclaimer}>
            <strong>Disclaimer:</strong> This content is entirely fictional and created for the <em>Athens Through Time</em> Live Action Role-Playing (LARP) game.
            Any names, characters, businesses, places, events, or incidents are either the products of the author's imagination or used in a fictitious manner.
            Any resemblance to actual persons, living or dead, or actual events is purely coincidental.
          </div>
        </header>

        {/* <div style={{ margin: '1rem 0' }}>
          <GoogleAd format="horizontal" style={{ minHeight: '100px' }} />
        </div> */}

        {/* Layout Container */}
        <div className={styles.layoutContainer} style={{ flexDirection: 'column' }}>

          {/* News Section */}
          {!isRumorsPage && (
            <div className={styles.column}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1.5rem', padding: '0.75rem 1rem', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.06)' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 'bold', textTransform: 'uppercase', color: 'var(--text-muted, #888)' }}>
                  Browse by Outlet:
                </span>
                {Object.entries(NEWS_OUTLETS)
                  .filter(([key]) => key !== 'RUMOR')
                  .map(([key, outlet]) => (
                    <Link
                      key={key}
                      to={`/news/outlet/${key.toLowerCase()}`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '4px 10px',
                        borderRadius: '16px',
                        fontSize: '0.8rem',
                        fontWeight: 'bold',
                        color: '#fff',
                        backgroundColor: 'rgba(255,255,255,0.08)',
                        border: `1px solid ${outlet.color}44`,
                        textDecoration: 'none',
                        transition: 'all 0.2s ease',
                      }}
                    >
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: outlet.color }} />
                      <span>{outlet.name}</span>
                    </Link>
                  ))}
              </div>
              <div className={styles.newsToolbar}>
                <div className={styles.viewToggle} role="group" aria-label="News view">
                  <button
                    type="button"
                    className={`${styles.viewToggleBtn} ${viewMode === 'cards' ? styles.viewToggleActive : ''}`}
                    onClick={() => changeView('cards')}
                    aria-pressed={viewMode === 'cards'}
                  >
                    <span className="material-symbols-outlined">grid_view</span> Cards
                  </button>
                  <button
                    type="button"
                    className={`${styles.viewToggleBtn} ${viewMode === 'list' ? styles.viewToggleActive : ''}`}
                    onClick={() => changeView('list')}
                    aria-pressed={viewMode === 'list'}
                  >
                    <span className="material-symbols-outlined">view_list</span> List
                  </button>
                </div>
                <div className={styles.searchBox}>
                  <span className="material-symbols-outlined">search</span>
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search channel, title, subtitle, writer, text..."
                    aria-label="Search news"
                  />
                </div>
                <select className={styles.filterSelect} value={outletFilter} onChange={(e) => setOutletFilter(e.target.value)} aria-label="Filter by channel">
                  <option value="">All channels</option>
                  {outletOptions.map(k => <option key={k} value={k}>{NEWS_OUTLETS[k].name}</option>)}
                </select>
                <select className={styles.filterSelect} value={writerFilter} onChange={(e) => setWriterFilter(e.target.value)} aria-label="Filter by writer">
                  <option value="">All writers</option>
                  {writerOptions.map(w => <option key={w} value={w}>{w}</option>)}
                </select>
                {filtersActive && (
                  <button
                    type="button"
                    className={styles.clearFilters}
                    onClick={() => { setQuery(''); setOutletFilter(''); setWriterFilter(''); }}
                  >
                    Clear
                  </button>
                )}
                <span className={styles.resultCount}>{newsItems.length} of {items.length}</span>
              </div>

              {viewMode === 'list' ? (
                <div className={styles.newsList} role="list">
                  <div className={styles.newsListHead} aria-hidden="true">
                    <span>Channel</span><span>Title</span><span>Subtitle</span><span>Writer</span><span>Date</span>
                  </div>
                  {newsItems.map(item => {
                    const theme = outletOf(item);
                    return (
                      <Link key={item.id} to={`/news/${item.id}`} className={styles.newsRow} style={{ '--theme-color': theme.color }} role="listitem">
                        <span className={styles.rowChannel}><i />{theme.name}</span>
                        <span className={styles.rowTitle}>{item.title}</span>
                        <span className={styles.rowSubtitle}>{item.subtitle}</span>
                        <span className={styles.rowWriter}>{writerOf(item)}</span>
                        <span className={styles.rowDate}>{formatAthensDate(item.created_at)}</span>
                      </Link>
                    );
                  })}
                  {newsItems.length === 0 && <p className={styles.emptyText}>{filtersActive ? 'No articles match your search.' : 'No news published yet.'}</p>}
                </div>
              ) : (
              <div className={styles.masonry}>
                {newsItems.map(item => {
                  const theme = outletOf(item);
                  const mediaUrl = apiJoin(item.media_url);
                  return (
                    <Link key={item.id} to={`/news/${item.id}`} className={styles.masonryItem} style={{ display: 'block', textDecoration: 'none', color: 'inherit' }}>
                      <article
                        className={styles.browserCard}
                        style={{ '--theme-color': theme.color }}
                      >
                        <div className={styles.browserBar}>
                          <div className={styles.dots}>
                            <span style={{ backgroundColor: theme.color, opacity: 0.4 }} />
                            <span style={{ backgroundColor: theme.color, opacity: 0.7 }} />
                            <span style={{ backgroundColor: theme.color }} />
                          </div>
                          <div className={styles.url}>
                            🔒 https://{theme.url}/article/{item.id}
                          </div>
                        </div>

                        <div className={styles.newsHeader} style={{ backgroundImage: `url(${theme.logo})` }}>
                          <div className={styles.headerOverlay}>
                            <div className={styles.headerTitleGroup}>
                              <span className={styles.live} style={{ backgroundColor: theme.color }}>LIVE</span>
                              <span
                                className={styles.outletName}
                                style={{ color: theme.color, cursor: 'pointer' }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  e.preventDefault();
                                  navigate(`/news/outlet/${(item.theme || 'ERT').toLowerCase()}`);
                                }}
                                title={`Visit ${theme.name} subsite`}
                              >
                                {theme.name}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className={styles.newsBody}>
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
                            <h2 style={{ flex: 1 }}>{item.title}</h2>
                            <EditPencil item={item} onClick={() => setEditingEntry(item)} />
                          </div>
                          {item.subtitle && <h4 style={{ color: theme.color }}>{item.subtitle}</h4>}

                          <div className={styles.meta}>
                            <span className={styles.journalist} style={{ color: theme.color }}>By {item.journalist_name || 'Staff'}</span>
                            <span className={styles.date}>| {formatAthensDate(item.created_at)}{item.edited_at ? ' · edited' : ''}</span>
                          </div>

                          {item.media_url && (
                            <div className={styles.mediaFrame}>
                              {isVideoUrl(item.media_url) ? <video src={mediaUrl} controls /> : <img src={mediaUrl} alt="News" />}
                            </div>
                          )}

                          <div className={styles.bodyHtml} dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.body) }} />
                        </div>
                        {(isAdmin || isCourt) && (
                          <>
                            {isAdmin && (
                              <button
                                onClick={(e) => { e.stopPropagation(); e.preventDefault(); handleBroadcastNews(item.id); }}
                                className={styles.deleteOverlay}
                                disabled={broadcastNewsMutation.isPending}
                                style={{ right: '40px', background: '#3b82f6' }}
                                title="Resend to Discord"
                              >
                                📢
                              </button>
                            )}
                            <button onClick={(e) => { e.stopPropagation(); e.preventDefault(); handleDeleteNews(item.id); }} className={styles.deleteOverlay} disabled={deleteNewsMutation.isPending}>×</button>
                          </>
                        )}
                      </article>
                    </Link>
                  );
                })}
                {newsItems.length === 0 && <p className={styles.emptyText}>{filtersActive ? 'No articles match your search.' : 'No news published yet.'}</p>}
              </div>
              )}
            </div>
          )}

          {/* Rumors Section - visible to any logged-in user */}
          {!!user && isRumorsPage && (
            <div className={styles.column}>
              <div className={styles.masonry}>
                {rumorItems.map(item => {
                  const mediaUrl = apiJoin(item.media_url);
                  return (
                    <div key={item.id} className={styles.masonryItem} onClick={() => setFullscreenRumor(item)}>
                      <article className={styles.rumorCard}>
                        <div className={styles.postItTape}></div>
                        <h2 className={styles.rumorTitle}>{item.title}</h2>
                        {item.media_url && (
                          <div className={styles.mediaFrame}>
                            {isVideoUrl(item.media_url) ? <video src={mediaUrl} controls /> : <img src={mediaUrl} alt="Proof" />}
                          </div>
                        )}
                        <MarkdownBody content={item.body} className={styles.rumorBodyText} whiteCrest={false} />
                        <div className={styles.rumorMeta}>HEARD ON: {formatAthensDate(item.created_at)}</div>

                        {(isAdmin || isCourt) && (
                          <>
                            {isAdmin && (
                              <button
                                onClick={(e) => { e.stopPropagation(); handleBroadcastRumor(item.id); }}
                                className={styles.deleteOverlay}
                                disabled={broadcastRumorMutation.isPending}
                                style={{ right: '40px', background: '#3b82f6' }}
                                title="Resend to Discord"
                              >
                                <span className="material-symbols-outlined" style={{ fontSize: '14px', lineHeight: 1 }}>campaign</span>
                              </button>
                            )}
                            <button
                              onClick={(e) => { e.stopPropagation(); handlePrintSingleRumor(item); }}
                              className={styles.deleteOverlay}
                              style={{ right: isAdmin ? '76px' : '10px', background: '#ca8a04', color: '#111827' }}
                              title="Print rumor"
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: '14px', lineHeight: 1 }}>print</span>
                            </button>
                            {isAdmin && <button onClick={(e) => { e.stopPropagation(); handleDeleteRumor(item.id); }} className={styles.deleteOverlay} disabled={deleteRumorMutation.isPending}>×</button>}
                          </>
                        )}
                      </article>
                    </div>
                  );
                })}
                {rumorItems.length === 0 && <p className={styles.emptyText}>No rumors heard lately.</p>}
              </div>
            </div>
          )}

        </div>
      </div>

      {editingEntry && (
        <EditEntryModal
          item={editingEntry}
          onClose={() => setEditingEntry(null)}
          onSaved={() => {
            toast.success('Article updated.');
            queryClient.invalidateQueries({ queryKey: ['news'] });
          }}
        />
      )}

      {modalMode && (
        <CreateNewsModal
          mode={modalMode}
          initialDraft={editingDraft}
          onClose={() => {
            setModalMode(null);
            setEditingDraft(null);
          }}
          onSuccess={() => {
            setModalMode(null);
            setEditingDraft(null);
            queryClient.invalidateQueries({ queryKey: [modalMode === 'rumor' ? 'rumors' : 'news'] });
            queryClient.invalidateQueries({ queryKey: ['news-drafts'] });
          }}
          onDraftDiscard={() => {
            setModalMode(null);
            setEditingDraft(null);
            queryClient.invalidateQueries({ queryKey: ['news-drafts'] });
          }}
          themes={myThemes}
        />
      )}

      {showDraftsDrawer && (
        <NewsDraftsModal
          drafts={myDrafts}
          onResume={(d) => {
            setEditingDraft(d);
            setShowDraftsDrawer(false);
            setModalMode('news');
          }}
          onDelete={handleDeleteDraft}
          onClose={() => setShowDraftsDrawer(false)}
        />
      )}{fullscreenArticle && (
        <FullscreenArticleModal item={fullscreenArticle} onClose={() => setFullscreenArticle(null)} />
      )}

      {fullscreenRumor && (
        <FullscreenRumorModal item={fullscreenRumor} onClose={() => setFullscreenRumor(null)} />
      )}

      {printToolOpen && (
        <React.Suspense fallback={null}>
          <PrintTool
            initialKinds={isRumorsPage ? ['rumors'] : ['news']}
            onClose={() => setPrintToolOpen(false)}
          />
        </React.Suspense>
      )}

      {rumorPrintTarget && (
        <RumorPrintModal
          target={rumorPrintTarget}
          items={rumorItems}
          onClose={() => setRumorPrintTarget(null)}
        />
      )}
    </Skeleton>
  );
}

function RumorPrintModal({ target, items, onClose }) {
  if (!target) return null;
  const isAll = target === 'all';
  const printItems = isAll ? items : [target];

  return (
    <div className={styles.rumorPrintModal}>
      <div className={styles.rumorPrintToolbar}>
        <div className={styles.rumorPrintTitle}>
          <span className="material-symbols-outlined">description</span>
          {isAll ? 'Rumors Print Layout (All)' : 'Rumor Print Layout'}
        </div>
        <div className={styles.rumorPrintActions}>
          <button
            type="button"
            className={styles.btnActionPrint}
            onClick={() => window.print()}
            title="Print now"
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>print</span>
            Print Now
          </button>
          <button
            type="button"
            className={styles.btnActionClose}
            onClick={onClose}
            title="Close print view"
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>close</span>
            Close
          </button>
        </div>
      </div>

      <div className={styles.rumorPrintSheet}>
        {isAll ? (
          <div className={styles.rumorPostItGrid}>
            {printItems.map((item) => (
              <PostItCard key={item.id} item={item} />
            ))}
          </div>
        ) : (
          <div className={styles.singlePostItWrap}>
            <PostItCard item={target} isSingle />
          </div>
        )}
      </div>
    </div>
  );
}

function PostItCard({ item, isSingle }) {
  const mediaUrl = item.media_url ? apiJoin(item.media_url) : null;
  return (
    <div className={`${styles.postItNote} ${isSingle ? styles.singlePostItNote : ''}`}>
      <div className={styles.postItTape}></div>
      <div className={styles.postItHeader}>
        <h3 className={styles.postItTitleText}>{item.title}</h3>
      </div>
      {mediaUrl && (
        <div className={styles.postItMedia}>
          {isVideoUrl(item.media_url) ? (
            <video src={mediaUrl} controls />
          ) : (
            <img src={mediaUrl} alt="Proof" />
          )}
        </div>
      )}
      <MarkdownBody
        content={item.body}
        className={styles.postItBodyText}
        whiteCrest={false}
      />
      <div className={styles.postItFooter}>
        <div className={styles.postItDateText}>
          HEARD ON: {formatAthensDate(item.created_at)}
        </div>
      </div>
    </div>
  );
}

function FullscreenRumorModal({ item, onClose }) {
  if (!item) return null;
  const mediaUrl = item.media_url ? apiJoin(item.media_url) : null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        background: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: '#fef08a',
          color: '#1c1917',
          padding: '2.5rem 2rem 2rem 2rem',
          borderRadius: '2px',
          border: '1px solid #facc15',
          boxShadow: '0 20px 40px rgba(0, 0, 0, 0.35)',
          maxWidth: '560px',
          width: '100%',
          maxHeight: '90vh',
          overflowY: 'auto',
          position: 'relative',
          fontFamily: "'Inter', system-ui, sans-serif",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.postItTape}></div>
        <button
          onClick={onClose}
          type="button"
          aria-label="Close"
          style={{
            position: 'absolute',
            top: '12px',
            right: '14px',
            background: 'transparent',
            border: 'none',
            fontSize: '1.5rem',
            cursor: 'pointer',
            color: '#78350f',
            lineHeight: 1,
          }}
        >
          &times;
        </button>
        <h2
          style={{
            fontSize: '1.6rem',
            marginBottom: '1rem',
            borderBottom: '2px dashed #ca8a04',
            paddingBottom: '0.5rem',
            fontFamily: "'Playfair Display', Georgia, serif",
            fontWeight: 700,
            color: '#78350f',
            lineHeight: 1.2,
          }}
        >
          {item.title}
        </h2>
        {mediaUrl && (
          <div style={{ marginBottom: '1rem', borderRadius: '4px', overflow: 'hidden', border: '1px solid rgba(202, 138, 4, 0.3)' }}>
            {isVideoUrl(item.media_url) ? (
              <video src={mediaUrl} controls style={{ width: '100%', display: 'block' }} />
            ) : (
              <img src={mediaUrl} alt="Proof" style={{ width: '100%', display: 'block' }} />
            )}
          </div>
        )}
        <MarkdownBody
          content={item.body}
          style={{
            fontSize: '1.05rem',
            lineHeight: '1.6',
            color: '#292524',
            wordBreak: 'break-word',
          }}
          whiteCrest={false}
        />
        <div
          style={{
            marginTop: '2rem',
            fontSize: '0.75rem',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '1px',
            color: '#854d0e',
            textAlign: 'right',
            borderTop: '1px solid rgba(202, 138, 4, 0.3)',
            paddingTop: '8px',
          }}
        >
          HEARD ON: {formatAthensDate(item.created_at)}
        </div>
      </div>
    </div>
  );
}

function NewsDraftsModal({ drafts, onResume, onDelete, onClose }) {
  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div onClick={e => e.stopPropagation()} className={styles.createModal} style={{ maxWidth: 640 }}>
        <div className={styles.createModalHeader}>
          <h2>Your Article Drafts</h2>
          <button onClick={onClose} aria-label="Close modal">×</button>
        </div>
        <div style={{ padding: '20px' }}>
          {drafts.length === 0 ? (
            <p className={styles.emptyText} style={{ textAlign: 'center', margin: '2rem 0' }}>No saved drafts found.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {drafts.map(d => (
                <div
                  key={d.id}
                  style={{
                    background: 'var(--surface-lighter, rgba(255,255,255,0.04))',
                    border: '1px solid var(--border-color, rgba(255,255,255,0.1))',
                    borderRadius: '8px',
                    padding: '14px 16px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '16px'
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                      <span style={{
                        background: 'rgba(202, 138, 4, 0.2)',
                        color: '#fbbf24',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        padding: '2px 6px',
                        borderRadius: '4px',
                        textTransform: 'uppercase'
                      }}>
                        {d.theme || 'ERT'}
                      </span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        Saved {formatAthensDateTime(d.updated_at)}
                      </span>
                    </div>
                    <h4 style={{ margin: '0 0 4px', fontSize: '1rem', color: 'var(--text-color)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {d.title || 'Untitled Draft'}
                    </h4>
                    {d.subtitle && (
                      <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {d.subtitle}
                      </p>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                    <button
                      type="button"
                      className={styles.btnResumeDraft}
                      onClick={() => onResume(d)}
                      style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                    >
                      <FaGlyph name="fa-pen-to-square" size={13} /> Resume
                    </button>
                    <button
                      type="button"
                      className={styles.btnDiscardDraft}
                      onClick={() => onDelete(d.id)}
                      style={{ padding: '6px 10px', fontSize: '0.8rem' }}
                      title="Delete draft"
                    >
                      <FaGlyph name="fa-trash" size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}