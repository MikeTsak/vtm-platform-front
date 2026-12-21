import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Helmet } from 'react-helmet-async';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import api from '../../core/api';
import { formatAthensDateTime } from '../../utils/dateFormatter';
import styles from '../../styles/News.module.css';
import EditEntryModal, { EditPencil } from './EditEntryModal';
import themeStyles from '../../styles/NewsThemes.module.css';
import { NEWS_OUTLETS } from '../../constants/outletConstants';
import LubenShell, { LubenBolt } from './LubenShell';
import { apiJoin, isVideoUrl } from '../../utils/newsUtils';
import { sanitizeHtml } from '../../utils/sanitizeHtml';
import { Skeleton } from 'boneyard-js/react';
import AdsterraBanner from '../../components/AdsterraBanner';
import { crestifyHtml } from '../../components/ReactionGlyph';
import Avatar from '../../components/Avatar';
import courtStyles from '../../styles/Court.module.css';
import AnnouncementReactions from '../announcements/AnnouncementReactions';
import MarkdownBody from '../../components/MarkdownBody';

const TITLES = ["Prince", "Seneschal", "Primogen", "Sheriff", "Scourge", "Keeper", "Harpy", "Assistant Harpy", "Herald", "Hound", "Shadow", "Whip"];

const getTopRole = (rawTitles, authorRole, authorName) => {
  let titles = [];
  if (Array.isArray(rawTitles)) {
    titles = rawTitles;
  } else if (typeof rawTitles === 'string' && rawTitles.trim()) {
    try {
      const parsed = JSON.parse(rawTitles);
      if (Array.isArray(parsed)) titles = parsed;
      else if (typeof parsed === 'string') titles = [parsed];
    } catch (e) {
      titles = rawTitles.split(',').map(s => s.trim()).filter(Boolean);
    }
  }

  titles = titles.filter(t => typeof t === 'string' && t.trim().length > 0);

  if (titles.length > 0) {
    const sorted = [...titles].sort((a, b) => {
      let aIdx = TITLES.indexOf(a);
      let bIdx = TITLES.indexOf(b);
      if (aIdx === -1) aIdx = 99;
      if (bIdx === -1) bIdx = 99;
      return aIdx - bIdx;
    });
    return sorted.join(', ');
  }

  if (authorRole === 'admin' || (typeof authorName === 'string' && (authorName.startsWith('ST ') || authorName.toLowerCase() === 'admin'))) {
    return "Storyteller";
  }

  return "Court Member";
};

export default function PublicArticleView() {
  const { id } = useParams();
  const [article, setArticle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [zoomed, setZoomed] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!zoomed) return;
    const onKey = (e) => e.key === 'Escape' && setZoomed(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomed]);

  const navigate = useNavigate();
  const location = useLocation();
  const isRumor = location.pathname.startsWith('/rumors');
  const isAnnouncement = location.pathname.includes('/court/announcements');

  useEffect(() => {
    setLoading(true);
    const endpoint = isRumor ? `/rumors/${id}` : `/news/public/${id}`;
    api.get(endpoint)
      .then(res => {
        setArticle(res.data.item || res.data);
        setLoading(false);
      })
      .catch(err => {
        setError('Article not found or you do not have permission to view it.');
        setLoading(false);
      });
  }, [id]);

  if (loading) {
    return (
      <div className={styles.page}>
        <Skeleton loading={true} name="article-loading" />
      </div>
    );
  }

  if (error || !article) {
    return (
      <div className={styles.page} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
        <h2 style={{ color: 'var(--text-color)' }}>{error || 'Article not found'}</h2>
        <button onClick={() => navigate(isRumor ? '/rumors' : (isAnnouncement ? '/court/announcements' : '/news'))} className={styles.btnPrimary} style={{ marginTop: '1rem' }}>Back to {isRumor ? 'Rumors' : (isAnnouncement ? 'Decrees' : 'News')}</button>
      </div>
    );
  }

  const themeObj = NEWS_OUTLETS[article.theme] || NEWS_OUTLETS['ERT'];
  const mediaUrl = article.media_url ? apiJoin(article.media_url) : null;

  // Floating back button to return to the game
  const backBtnOnly = (
    <button onClick={() => navigate(isRumor ? '/rumors' : (isAnnouncement ? '/court/announcements' : '/news'))} className={`${styles.backBtn} no-print`} style={{ position: 'fixed', bottom: '20px', left: '20px', padding: '10px 20px', background: 'rgba(0,0,0,0.8)', color: '#fff', border: '1px solid #444', borderRadius: '4px', cursor: 'pointer', zIndex: 9999, fontWeight: 'bold', boxShadow: '0 4px 6px rgba(0,0,0,0.5)', textTransform: 'uppercase', fontSize: '0.8rem', letterSpacing: '1px' }}>
      ← Return to Hub
    </button>
  );

  // Within the hour after publishing, the author (or an admin) gets an edit button here.
  const backBtn = (
    <>
      {backBtnOnly}
      {!isRumor && <EditPencil item={article} floating onClick={() => setEditing(true)} />}
      {editing && (
        <EditEntryModal
          item={article}
          onClose={() => setEditing(false)}
          onSaved={(updated) => setArticle((a) => ({ ...a, ...updated }))}
        />
      )}
    </>
  );

  const renderMedia = (borderRadius = '0px') => {
    if (!mediaUrl) return null;
    if (isVideoUrl(article.media_url)) {
      return <video src={mediaUrl} controls style={{ width: '100%', borderRadius }} />;
    }
    return (
      <>
        <img src={mediaUrl} alt="News Media" onClick={() => setZoomed(true)} style={{ width: '100%', borderRadius, cursor: 'zoom-in' }} />
        {zoomed && createPortal(
          <div
            onClick={() => setZoomed(false)}
            style={{ position: 'fixed', inset: 0, zIndex: 100000, background: 'rgba(0,0,0,0.92)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'zoom-out', padding: '1rem' }}
          >
            <img src={mediaUrl} alt="News Media" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          </div>,
          document.body
        )}
      </>
    );
  };

  const articleDate = formatAthensDateTime(article.created_at);

  const plainExcerpt = (article.subtitle || (article.body || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 160);
  const articleUrl = `https://portal.attlarp.gr${location.pathname}`;
  const helmet = (
    <Helmet>
      <title>{`${article.title} : Athens Through Time News`}</title>
      <meta name="description" content={plainExcerpt} />
      <link rel="canonical" href={articleUrl} />
      <meta property="og:type" content="article" />
      <meta property="og:title" content={article.title} />
      <meta property="og:description" content={plainExcerpt} />
      <meta property="og:url" content={articleUrl} />
      {mediaUrl && !isVideoUrl(article.media_url) && <meta property="og:image" content={mediaUrl} />}
      <meta property="article:published_time" content={article.created_at} />
      <script type="application/ld+json">
        {JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'NewsArticle',
          headline: article.title,
          description: plainExcerpt,
          datePublished: article.created_at,
          dateModified: article.updated_at || article.created_at,
          author: {
            '@type': 'Person',
            name: article.journalist_name || article.author_real_name || 'Athens Through Time',
          },
          publisher: {
            '@type': 'Organization',
            name: 'Athens Through Time',
            logo: {
              '@type': 'ImageObject',
              url: 'https://attlarp.gr/img/logo-insta.jpg',
            },
          },
          mainEntityOfPage: {
            '@type': 'WebPage',
            '@id': articleUrl,
          },
          ...(mediaUrl && !isVideoUrl(article.media_url) ? { image: [mediaUrl] } : {}),
        })}
      </script>
    </Helmet>
  );

  // Render left and right sidebar ads + bottom banner
  const LeftAdSidebar = () => (
    <aside className={`${themeStyles.sidebarLeft} no-print`}>
      <div className={themeStyles.adSticky}>
        <div className={themeStyles.desktopAd}>
          <span className={themeStyles.adLabel}>Advertisement</span>
          <AdsterraBanner adKey="ddc18f1b4a8a6dd43b7a93d73c129bb8" width={160} height={600} />
        </div>
        <div className={themeStyles.mobileAdTop}>
          <span className={themeStyles.adLabel}>Advertisement</span>
          <AdsterraBanner adKey="9d189d3847aa7621a217714bdf23b4fe" width={320} height={50} />
        </div>
      </div>
    </aside>
  );

  const RightAdSidebar = () => (
    <aside className={`${themeStyles.sidebarRight} no-print`}>
      <div className={themeStyles.adSticky}>
        <div className={themeStyles.desktopAd}>
          <span className={themeStyles.adLabel}>Advertisement</span>
          <AdsterraBanner adKey="4b156de36dae03b65add64dcf8b6fa52" width={160} height={300} />
        </div>
      </div>
    </aside>
  );

  // Only one bottom banner ad per article
  const BottomAd = () => (
    <div className="no-print" style={{ background: 'transparent', padding: '1rem 0', marginTop: '2rem', borderTop: '1px solid rgba(255,255,255,0.1)', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <span style={{ display: 'block', fontSize: '0.7rem', color: '#aaa', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '8px' }}>Advertisement</span>
      <div className={themeStyles.desktopAd}>
        <AdsterraBanner adKey="89871f5fce924410602b3310f0df6cfd" width={728} height={90} />
      </div>
      <div className={themeStyles.mobileAdTop}>
        <AdsterraBanner adKey="0ceb033e24e9ee12e9c25715806625f1" width={300} height={250} />
      </div>
    </div>
  );

  const PrintArticleButton = () => (
    <div className={`${styles.articlePrintAction} no-print`}>
      <button 
        type="button" 
        onClick={() => window.print()} 
        className={styles.articlePrintBtn}
        title="Print this article"
      >
        <span className="material-symbols-outlined" style={{ fontSize: '18px', marginRight: '6px' }}>print</span>
        Print Article
      </button>
    </div>
  );

  const DisclaimerText = () => (
    <>
      <PrintArticleButton />
      <div style={{ 
        marginTop: '1.5rem', 
        padding: '1rem', 
        backgroundColor: '#fff3cd', 
        border: '1px solid #ffeeba', 
        borderRadius: '8px', 
        fontSize: '0.85rem', 
        color: '#856404', 
        lineHeight: '1.4' 
      }}>
        <strong>Disclaimer:</strong> This content is entirely fictional and created for the Athens Through Time LARP game. Any names, characters, places, or incidents are the product of the author's imagination or are used fictitiously. Any resemblance to actual persons, living or dead, or actual events is purely coincidental.
      </div>
    </>
  );

  // 1. KATHIMERINI
  if (article.theme === 'KATHIMERINI') {
    return (
      <div className={`${themeStyles.articleWrapper} ${themeStyles.kathimeriniWrapper}`}>
        {helmet}
        {backBtn}
        <header className={themeStyles.kathimeriniHeader} style={{ flexDirection: 'column', padding: '0' }}>
          <div style={{ width: '100%', padding: '1.5rem', display: 'flex', justifyContent: 'center', borderBottom: '1px solid #ddd' }}>
            <Link to="/news/outlet/kathimerini">
              <img src={themeObj.logo} alt={themeObj.name} style={{ height: '65px', width: 'auto', objectFit: 'contain' }} />
            </Link>
          </div>
          <nav style={{ width: '100%', padding: '0.8rem', display: 'flex', justifyContent: 'center', gap: '2.5rem', fontSize: '0.9rem', fontWeight: 'bold', textTransform: 'uppercase' }}>
            <Link to="/news/outlet/kathimerini" style={{ color: '#111', textDecoration: 'none' }}>ΠΟΛΙΤΙΚΗ</Link>
            <Link to="/news/outlet/kathimerini" style={{ color: '#111', textDecoration: 'none' }}>ΟΙΚΟΝΟΜΙΑ</Link>
            <Link to="/news/outlet/kathimerini" style={{ color: '#111', textDecoration: 'none' }}>ΕΛΛΑΔΑ</Link>
            <Link to="/news/outlet/kathimerini" style={{ color: '#111', textDecoration: 'none' }}>ΚΟΣΜΟΣ</Link>
            <Link to="/news/outlet/kathimerini" style={{ color: '#111', textDecoration: 'none' }}>ΠΟΛΙΤΙΣΜΟΣ</Link>
          </nav>
        </header>
        <div className={themeStyles.mainContent}>
          <LeftAdSidebar />
          <div className={`${themeStyles.articleBody} ${themeStyles.kathimeriniArticle}`}>
            <h1 className={themeStyles.kathimeriniTitle}>{article.title}</h1>
            {article.subtitle && <h3 style={{ margin: '1rem 0', fontSize: '1.3rem', color: '#555' }}>{article.subtitle}</h3>}
            <div className={themeStyles.kathimeriniMeta}>
              <span style={{ fontWeight: 'bold', color: themeObj.color }}>{article.journalist_name || 'ΣΥΝΤΑΚΤΗΣ'}</span> • <span>{articleDate}</span>
            </div>
            {renderMedia()}
            <div className={styles.fsBody} dangerouslySetInnerHTML={{ __html: sanitizeHtml(article.body) }} style={{ marginTop: '2rem', color: 'inherit', fontFamily: 'inherit' }} />
            <DisclaimerText />
            <BottomAd />
          </div>
          <RightAdSidebar />
        </div>
      </div>
    );
  }

  // 2. ALPHA
  if (article.theme === 'ALPHA') {
    return (
      <div className={`${themeStyles.articleWrapper} ${themeStyles.alphaWrapper}`}>
        {helmet}
        {backBtn}
        <header style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ backgroundColor: '#111', padding: '1rem 2rem', display: 'flex', alignItems: 'center' }}>
            <Link to="/news/outlet/alpha" style={{ display: 'flex', alignItems: 'center', textDecoration: 'none' }}>
              <img src={themeObj.logo} alt={themeObj.name} className={themeStyles.alphaLogo} style={{ height: '35px', marginRight: '2rem' }} />
              <div style={{ color: '#fff', fontWeight: 'bold', fontSize: '1.2rem', letterSpacing: '2px' }}>NEWS</div>
            </Link>
          </div>
          <nav style={{ backgroundColor: '#fff', borderBottom: '2px solid #ff3b3b', padding: '0.8rem 2rem', display: 'flex', gap: '1rem', boxShadow: '0 2px 5px rgba(0,0,0,0.05)' }}>
            <Link to="/news/outlet/alpha" style={{ color: '#111', textDecoration: 'none', border: '1px solid #ddd', padding: '4px 12px', borderRadius: '20px', fontSize: '0.8rem', fontWeight: 'bold' }}>ΚΟΙΝΩΝΙΑ</Link>
            <Link to="/news/outlet/alpha" style={{ color: '#111', textDecoration: 'none', border: '1px solid #ddd', padding: '4px 12px', borderRadius: '20px', fontSize: '0.8rem', fontWeight: 'bold' }}>ΠΟΛΙΤΙΚΗ</Link>
            <Link to="/news/outlet/alpha" style={{ color: '#111', textDecoration: 'none', border: '1px solid #ddd', padding: '4px 12px', borderRadius: '20px', fontSize: '0.8rem', fontWeight: 'bold' }}>ΔΙΕΘΝΗ</Link>
            <Link to="/news/outlet/alpha" style={{ color: '#111', textDecoration: 'none', border: '1px solid #ddd', padding: '4px 12px', borderRadius: '20px', fontSize: '0.8rem', fontWeight: 'bold' }}>ΟΙΚΟΝΟΜΙΑ</Link>
          </nav>
        </header>
        <div className={themeStyles.mainContent} style={{ marginTop: '2rem' }}>
          <LeftAdSidebar />
          <div className={`${themeStyles.articleBody} ${themeStyles.alphaArticle}`}>
            <h1 className={themeStyles.alphaTitle}>{article.title}</h1>
            <div className={themeStyles.alphaMeta} style={{ margin: '1rem 0 2rem 0', display: 'flex', gap: '1.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <span>{article.category || 'ΕΙΔΗΣΕΙΣ'}</span>
              <span>ΣΥΝΤΑΞΗ: {article.journalist_name || 'ALPHA NEWSROOM'}</span>
              <span>{articleDate}</span>
            </div>
            {renderMedia('8px')}
            {article.subtitle && <h3 style={{ margin: '2rem 0 1rem', fontSize: '1.4rem', fontWeight: 'bold', color: themeObj.color }}>{article.subtitle}</h3>}
            <div className={styles.fsBody} dangerouslySetInnerHTML={{ __html: sanitizeHtml(article.body) }} style={{ marginTop: '1rem', color: 'inherit', fontFamily: 'inherit' }} />
            <DisclaimerText />
            <BottomAd />
          </div>
          <RightAdSidebar />
        </div>
      </div>
    );
  }

  // 3. ERT
  if (article.theme === 'ERT') {
    return (
      <div className={`${themeStyles.articleWrapper} ${themeStyles.ertWrapper}`}>
        {helmet}
        {backBtn}
        <header className={themeStyles.ertHeader} style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', padding: '0' }}>
          <div style={{ padding: '1rem 2rem', width: '100%' }}>
            <Link to="/news/outlet/ert">
              <img src={themeObj.logo} alt={themeObj.name} style={{ height: '40px' }} />
            </Link>
          </div>
          <nav style={{ width: '100%', backgroundColor: '#000', padding: '0.8rem 2rem', display: 'flex', gap: '2rem', fontSize: '0.9rem', color: '#fff', fontWeight: 'bold' }}>
            <Link to="/news/outlet/ert" style={{ color: '#fff', textDecoration: 'none' }}>ΕΛΛΑΔΑ</Link>
            <Link to="/news/outlet/ert" style={{ color: '#fff', textDecoration: 'none' }}>ΠΕΡΙΦΕΡΕΙΑ</Link>
            <Link to="/news/outlet/ert" style={{ color: '#fff', textDecoration: 'none' }}>ΠΟΛΙΤΙΚΗ</Link>
            <Link to="/news/outlet/ert" style={{ color: '#fff', textDecoration: 'none' }}>ΚΟΣΜΟΣ</Link>
          </nav>
        </header>
        <div className={themeStyles.mainContent} style={{ marginTop: '2rem' }}>
          <LeftAdSidebar />
          <div className={`${themeStyles.articleBody} ${themeStyles.ertArticle}`}>
            <h1 className={themeStyles.ertTitle}>{article.title}</h1>
            {article.subtitle && <h3 style={{ margin: '1rem 0', fontSize: '1.2rem', color: '#555' }}>{article.subtitle}</h3>}
            <div className={themeStyles.ertMeta} style={{ margin: '1rem 0', borderBottom: '1px solid #eee', paddingBottom: '1rem', display: 'flex', gap: '1.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <span>ΣΥΝΤΑΞΗ: {article.journalist_name || 'ERT NEWS'}</span>
              <span style={{ color: '#555', fontWeight: 'normal' }}>{articleDate}</span>
            </div>
            {renderMedia()}
            <div className={styles.fsBody} dangerouslySetInnerHTML={{ __html: sanitizeHtml(article.body) }} style={{ marginTop: '2rem', color: 'inherit', fontFamily: 'inherit' }} />
            <DisclaimerText />
            <BottomAd />
          </div>
          <RightAdSidebar />
        </div>
      </div>
    );
  }

  // 4. MEGA
  if (article.theme === 'MEGA') {
    return (
      <div className={`${themeStyles.articleWrapper} ${themeStyles.megaWrapper}`}>
        {helmet}
        {backBtn}
        <header className={themeStyles.megaHeader}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <Link to="/news/outlet/mega">
              <img src={themeObj.logo} alt={themeObj.name} style={{ height: '40px', marginRight: '2rem' }} />
            </Link>
            <nav style={{ display: 'flex', gap: '1.5rem', fontWeight: 'bold' }}>
              <Link to="/news/outlet/mega" style={{ color: '#fff', textDecoration: 'none' }}>ΕΛΛΑΔΑ</Link>
              <Link to="/news/outlet/mega" style={{ color: '#fff', textDecoration: 'none' }}>ΚΟΣΜΟΣ</Link>
              <Link to="/news/outlet/mega" style={{ color: '#fff', textDecoration: 'none' }}>ΠΟΛΙΤΙΚΗ</Link>
              <Link to="/news/outlet/mega" style={{ color: '#fff', textDecoration: 'none' }}>ΟΙΚΟΝΟΜΙΑ</Link>
            </nav>
          </div>
          <div style={{ color: '#cc0000', fontWeight: 'bold' }}>LIVE TV</div>
        </header>
        <div className={themeStyles.mainContent} style={{ marginTop: '2rem' }}>
          <LeftAdSidebar />
          <div className={`${themeStyles.articleBody} ${themeStyles.megaArticle}`}>
            <h1 className={themeStyles.megaTitle}>{article.title}</h1>
            {article.subtitle && <h3 style={{ margin: '1rem 0 1.5rem', fontSize: '1.4rem', color: '#aaa', fontWeight: 'normal' }}>{article.subtitle}</h3>}
            <div className={themeStyles.megaMeta} style={{ margin: '1rem 0 2rem', display: 'flex', gap: '1.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <span>ΡΕΠΟΡΤΑΖ: {article.journalist_name || 'MEGA NEWS'}</span>
              <span style={{ color: '#aaa' }}>{articleDate}</span>
            </div>
            {renderMedia()}
            <div className={styles.fsBody} dangerouslySetInnerHTML={{ __html: sanitizeHtml(article.body) }} style={{ marginTop: '2rem', color: 'inherit', fontFamily: 'inherit' }} />
            <DisclaimerText />
            <BottomAd />
          </div>
          <RightAdSidebar />
        </div>
      </div>
    );
  }

  // 5. GOSSIP
  if (article.theme === 'GOSSIP') {
    return (
      <div className={`${themeStyles.articleWrapper} ${themeStyles.gossipWrapper}`}>
        {helmet}
        {backBtn}
        <header className={themeStyles.gossipHeader} style={{ flexDirection: 'column', padding: '0' }}>
          <div style={{ width: '100%', padding: '1rem', display: 'flex', justifyContent: 'center' }}>
            <Link to="/news/outlet/gossip">
              <img src={themeObj.logo} alt={themeObj.name} style={{ height: '60px', borderRadius: '10px', border: '2px solid #fff' }} />
            </Link>
          </div>
          <nav style={{ width: '100%', backgroundColor: '#ff99cc', padding: '0.8rem', display: 'flex', justifyContent: 'center', gap: '2rem', fontWeight: '900', color: '#fff' }}>
            <Link to="/news/outlet/gossip" style={{ color: '#fff', textDecoration: 'none' }}>SHOWBIZ</Link>
            <Link to="/news/outlet/gossip" style={{ color: '#fff', textDecoration: 'none' }}>MEDIA</Link>
            <Link to="/news/outlet/gossip" style={{ color: '#fff', textDecoration: 'none' }}>GOSSIP</Link>
            <Link to="/news/outlet/gossip" style={{ color: '#fff', textDecoration: 'none' }}>ROYALS</Link>
          </nav>
        </header>
        <div className={themeStyles.mainContent} style={{ marginTop: '2rem' }}>
          <LeftAdSidebar />
          <div className={`${themeStyles.articleBody} ${themeStyles.gossipArticle}`}>
            <h1 className={themeStyles.gossipTitle} style={{ textAlign: 'center' }}>{article.title}</h1>
            {article.subtitle && <h3 style={{ margin: '1rem 0 1.5rem', fontSize: '1.2rem', color: '#e6007e', textAlign: 'center' }}>{article.subtitle}</h3>}
            <div style={{ textAlign: 'center', margin: '1rem 0 1.5rem', display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <span className={themeStyles.gossipMeta}>By: {article.journalist_name || 'Gossip Team'}</span>
              <span className={themeStyles.gossipMeta}>{articleDate}</span>
            </div>
            {renderMedia('15px')}
            <div className={styles.fsBody} dangerouslySetInnerHTML={{ __html: sanitizeHtml(article.body) }} style={{ marginTop: '2rem', color: 'inherit', fontFamily: 'inherit' }} />
            <DisclaimerText />
            <BottomAd />
          </div>
          <RightAdSidebar />
        </div>
      </div>
    );
  }

  // 6. SKAI
  if (article.theme === 'SKAI') {
    return (
      <div className={`${themeStyles.articleWrapper} ${themeStyles.skaiWrapper}`}>
        {helmet}
        {backBtn}
        <header className={themeStyles.skaiHeader}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <Link to="/news/outlet/skai">
              <img src={themeObj.logo} alt={themeObj.name} style={{ height: '34px', marginRight: '3rem', objectFit: 'contain' }} />
            </Link>
            <nav style={{ display: 'flex', gap: '1.5rem', fontWeight: 'bold' }}>
              <Link to="/news/outlet/skai" style={{ color: '#005bfe', textDecoration: 'none' }}>ΕΛΛΑΔΑ</Link>
              <Link to="/news/outlet/skai" style={{ color: '#005bfe', textDecoration: 'none' }}>ΚΟΣΜΟΣ</Link>
              <Link to="/news/outlet/skai" style={{ color: '#005bfe', textDecoration: 'none' }}>ΠΟΛΙΤΙΚΗ</Link>
              <Link to="/news/outlet/skai" style={{ color: '#005bfe', textDecoration: 'none' }}>ΟΙΚΟΝΟΜΙΑ</Link>
              <Link to="/news/outlet/skai" style={{ color: '#005bfe', textDecoration: 'none' }}>ΑΘΛΗΤΙΚΑ</Link>
            </nav>
          </div>
        </header>
        <div className={themeStyles.mainContent} style={{ marginTop: '2rem' }}>
          <LeftAdSidebar />
          <div className={`${themeStyles.articleBody} ${themeStyles.skaiArticle}`}>
            <h1 className={themeStyles.skaiTitle}>{article.title}</h1>
            {article.subtitle && <h3 style={{ margin: '1rem 0', fontSize: '1.3rem', color: '#555' }}>{article.subtitle}</h3>}
            <div className={themeStyles.skaiMeta} style={{ margin: '1rem 0 2rem', display: 'flex', gap: '2rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <div><span style={{ fontWeight: 'bold' }}>Σύνταξη:</span> {article.journalist_name || 'skai.gr'}</div>
              <div><span style={{ fontWeight: 'bold' }}>Ενημερώθηκε:</span> {articleDate}</div>
            </div>
            {renderMedia()}
            <div className={styles.fsBody} dangerouslySetInnerHTML={{ __html: sanitizeHtml(article.body) }} style={{ marginTop: '2rem', color: 'inherit', fontFamily: 'inherit' }} />
            <DisclaimerText />
            <BottomAd />
          </div>
          <RightAdSidebar />
        </div>
      </div>
    );
  }

  // 7. OPENTV
  if (article.theme === 'OPENTV') {
    return (
      <div className={`${themeStyles.articleWrapper} ${themeStyles.openWrapper}`}>
        {helmet}
        {backBtn}
        <header className={themeStyles.openHeader}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <Link to="/news/outlet/opentv">
              <img src={themeObj.logo} alt={themeObj.name} style={{ height: '40px', marginRight: '3rem' }} />
            </Link>
            <nav style={{ display: 'flex', gap: '2rem', fontWeight: 'bold' }}>
              <Link to="/news/outlet/opentv" style={{ color: '#fa8301', textDecoration: 'none' }}>NEWS</Link>
              <Link to="/news/outlet/opentv" style={{ color: '#fff', textDecoration: 'none' }}>ΕΛΛΑΔΑ</Link>
              <Link to="/news/outlet/opentv" style={{ color: '#fff', textDecoration: 'none' }}>ΚΟΣΜΟΣ</Link>
              <Link to="/news/outlet/opentv" style={{ color: '#fff', textDecoration: 'none' }}>ΠΟΛΙΤΙΚΗ</Link>
            </nav>
          </div>
        </header>
        <div className={themeStyles.mainContent} style={{ marginTop: '2rem' }}>
          <LeftAdSidebar />
          <div className={`${themeStyles.articleBody} ${themeStyles.openArticle}`}>
            <h1 className={themeStyles.openTitle}>{article.title}</h1>
            {article.subtitle && <h3 style={{ margin: '1rem 0 1.5rem', fontSize: '1.4rem', color: '#444' }}>{article.subtitle}</h3>}
            <div className={themeStyles.openMeta} style={{ margin: '1rem 0 2rem', display: 'flex', gap: '1.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <span>ΡΕΠΟΡΤΑΖ: {article.journalist_name || 'OPEN NEWSROOM'}</span>
              <span style={{ color: '#666' }}>{articleDate}</span>
            </div>
            {renderMedia()}
            <div className={styles.fsBody} dangerouslySetInnerHTML={{ __html: sanitizeHtml(article.body) }} style={{ marginTop: '2rem', color: 'inherit', fontFamily: 'inherit' }} />
            <DisclaimerText />
            <BottomAd />
          </div>
          <RightAdSidebar />
        </div>
      </div>
    );
  }
  // 8. ALTER
  if (article.theme === 'ALTER') {
    return (
      <div className={`${themeStyles.articleWrapper} ${themeStyles.alterWrapper}`}>
        {helmet}
        {backBtn}
        <header className={themeStyles.alterHeader}>
          <div className={themeStyles.alterTopBar}>
            <div className={themeStyles.alterLogoContainer}>
              <Link to="/news/outlet/alter" style={{ display: 'flex', alignItems: 'center', textDecoration: 'none' }}>
                <img src={themeObj.logo} alt={themeObj.name} className={themeStyles.alterLogo} />
                <span className={themeStyles.alterSlogan}>ΤΟ ΚΑΝΑΛΙ ΤΗΣ ΕΝΗΜΕΡΩΣΗΣ</span>
              </Link>
            </div>
            <div className={themeStyles.alterLiveBadge}>
              <span className={themeStyles.alterLiveDot} />
              <span>LIVE</span>
            </div>
          </div>
          <nav className={themeStyles.alterNav}>
            <Link to="/news/outlet/alter">ΡΟΗ ΕΙΔΗΣΕΩΝ</Link>
            <Link to="/news/outlet/alter">ΠΟΛΙΤΙΚΗ</Link>
            <Link to="/news/outlet/alter">ΕΡΕΥΝΑ</Link>
            <Link to="/news/outlet/alter">ΚΟΙΝΩΝΙΑ</Link>
            <Link to="/news/outlet/alter">ΑΠΟΚΑΛΥΨΕΙΣ</Link>
            <Link to="/news/outlet/alter">ΚΟΣΜΟΣ</Link>
          </nav>
          <div className={themeStyles.alterTickerBar}>
            <span className={themeStyles.alterTickerLabel}>ΕΚΤΑΚΤΟ</span>
            <span>ΕΝΗΜΕΡΩΤΙΚΟ ΔΕΛΤΙΟ : ΣΥΝΕΧΗΣ ΕΝΗΜΕΡΩΣΗ</span>
          </div>
        </header>
        <div className={themeStyles.mainContent} style={{ marginTop: '2rem' }}>
          <LeftAdSidebar />
          <div className={`${themeStyles.articleBody} ${themeStyles.alterArticle}`}>
            <h1 className={themeStyles.alterTitle}>{article.title}</h1>
            {article.subtitle && <h3 className={themeStyles.alterSubtitle}>{article.subtitle}</h3>}
            <div className={themeStyles.alterMeta}>
              <span>ΣΥΝΤΑΞΗ : {article.journalist_name || 'ALTER NEWSROOM'}</span>
              <span>ΩΡΑ : {articleDate}</span>
            </div>
            {mediaUrl && (
              <div className={themeStyles.alterMediaContainer}>
                {renderMedia()}
                <img src="/img/alter-logo.png" alt="Alter Bug" className={themeStyles.alterWatermark} />
              </div>
            )}
            <div className={styles.fsBody} dangerouslySetInnerHTML={{ __html: sanitizeHtml(article.body) }} style={{ marginTop: '2rem', color: 'inherit', fontFamily: 'inherit' }} />
            <DisclaimerText />
            <BottomAd />
          </div>
          <RightAdSidebar />
        </div>
      </div>
    );
  }

  // 9. LUBEN
  if (article.theme === 'LUBEN') {
    const heroImg = mediaUrl && !isVideoUrl(article.media_url) ? mediaUrl : null;
    return (
      <div className={`${themeStyles.articleWrapper} ${themeStyles.lubenWrapper}`}>
        {helmet}
        {backBtn}
        <LubenShell theme={themeObj}>
          <section className={themeStyles.lubenHero} style={heroImg ? { '--hero': `url(${JSON.stringify(heroImg)})` } : undefined}>
            <div className={themeStyles.lubenHeroText}>
              <span className={themeStyles.lubenPill}>News</span>
              <h1 className={themeStyles.lubenTitle}><span>{article.title}</span></h1>
            </div>
          </section>
          <div className={themeStyles.lubenPaper}>
            <div className={themeStyles.mainContent}>
              <LeftAdSidebar />
              <div className={`${themeStyles.articleBody} ${themeStyles.lubenArticle}`}>
                {article.subtitle && <h3 className={themeStyles.lubenSubtitle}>{article.subtitle}</h3>}
                <div className={themeStyles.lubenByline}>
                  <LubenBolt size={22} />
                  <strong>{article.journalist_name || 'The Newsroom'}</strong>
                  <time>{articleDate}</time>
                </div>
                {renderMedia('6px')}
                <div className={styles.fsBody} dangerouslySetInnerHTML={{ __html: sanitizeHtml(article.body) }} style={{ marginTop: '1.5rem', color: 'inherit', fontFamily: 'inherit' }} />
                <DisclaimerText />
                <BottomAd />
              </div>
              <RightAdSidebar />
            </div>
          </div>
        </LubenShell>
      </div>
    );
  }

  // 10. COURT ANNOUNCEMENT
  if (article.type === 'announcement') {
    const authorName = article.char_name || article.author_real_name || "Court Authority";
    const authorRole = getTopRole(article.char_titles, article.author_role, authorName);

    return (
      <div className={styles.page} style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', backgroundColor: '#0a0a0a', padding: '2rem 1rem' }}>
        {helmet}
        {backBtn}
        <div style={{ maxWidth: '800px', width: '100%' }}>
          <article className={courtStyles.decreeCard} style={{ margin: '0 auto', opacity: 1, transform: 'none' }}>
            <div className={courtStyles.decreeAccent}></div>
            
            <div className={courtStyles.decreeContent}>
              <header className={courtStyles.decreeMeta}>
                <div className={courtStyles.decreeAuthorInfo}>
                  <Avatar userId={article.npc_id ? undefined : article.author_id} npcId={article.npc_id || undefined} size={48} className={courtStyles.decreeAuthorAvatar} fallback="/img/ATT-logo(1).webp" />
                  <div>
                    <h3 className={courtStyles.decreeAuthorName}>{authorName}</h3>
                    <p className={courtStyles.decreeAuthorRole}>{authorRole}</p>
                  </div>
                </div>
                <time className={courtStyles.decreeDate}>
                  {articleDate}
                </time>
              </header>
              
              <h2 className={courtStyles.decreeSubject}>{article.title}</h2>
              
              {renderMedia('8px')}

              <MarkdownBody content={article.body} className={courtStyles.decreeBodyText} style={{ marginTop: '1.5rem', lineHeight: '1.6' }} whiteCrest />
              <AnnouncementReactions announcementId={article.id} />
              <div style={{ marginTop: '1.5rem' }}>
                <PrintArticleButton />
              </div>
            </div>
          </article>
        </div>
      </div>
    );
  }

  // 11. RUMOR
  if (isRumor || article.theme === 'RUMOR') {
    return (
      <div className={styles.page} style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', backgroundColor: '#0a0a0a', padding: '2rem 1rem' }}>
        {helmet}
        {backBtn}
        <div style={{ maxWidth: '640px', width: '100%' }}>
          <article className={styles.rumorCard} style={{ margin: '0 auto', maxWidth: '100%', width: '100%', cursor: 'default', transform: 'none' }}>
            <div className={styles.postItTape}></div>
            <h2 className={styles.rumorTitle}>{article.title}</h2>
            {mediaUrl && (
              <div className={styles.mediaFrame}>
                {renderMedia()}
              </div>
            )}
            <MarkdownBody content={article.body} className={styles.rumorBodyText} whiteCrest={false} />
            <div className={styles.rumorMeta} style={{ marginTop: '1.5rem' }}>
              HEARD ON: {articleDate}
            </div>
            <div style={{ marginTop: '1.5rem' }}>
              <PrintArticleButton />
            </div>
          </article>
        </div>
      </div>
    );
  }

  // Fallback
  return (
    <div className={styles.page}>
      {helmet}
        {backBtn}
      <h2>Unsupported Theme</h2>
    </div>
  );
}
