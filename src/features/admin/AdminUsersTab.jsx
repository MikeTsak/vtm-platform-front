// src/components/admin/AdminUsersTab.jsx
import React, { useMemo, useState } from 'react';
import styles from '../../styles/Admin.module.css';
import { Skeleton } from 'boneyard-js/react';
import Avatar from '../../components/Avatar';
import { CLAN_HEX as CLAN_COLORS } from '../../data/clans';
import api, { formatApiError } from '../../core/api';

export default function AdminUsersTab({ users = [], onSave, onChanged, loading = false }) {
  const [drafts, setDrafts] = useState(() => new Map((users || []).map((u) => [u.id, { display_name: u.display_name ?? '', email: u.email ?? '', role: u.role ?? 'user', discord_id: u.discord_id ?? '' }])));

  React.useEffect(() => { setDrafts(new Map((users || []).map((u) => [u.id, { display_name: u.display_name ?? '', email: u.email ?? '', role: u.role ?? 'user', discord_id: u.discord_id ?? '' }]))); }, [users]);

  const setRow = (u, patch) => setDrafts((prev) => { const next = new Map(prev); next.set(u.id, { ...(next.get(u.id) || {}), ...patch }); return next; });
  const getRow = (u) => drafts.get(u.id) || { display_name: '', email: '', role: 'user', discord_id: '' };
  const resetRow = (u) => setDrafts((prev) => { const next = new Map(prev); next.set(u.id, { display_name: u.display_name ?? '', email: u.email ?? '', role: u.role ?? 'user', discord_id: u.discord_id ?? '' }); return next; });

  const roleChoices = useMemo(() => ['user', 'courtuser', 'admin'], []);

  // Prefilled via the URL fragment: never sent to the server or its logs, and
  // DebugLogin strips it from the address bar on load.
  const debugLink = (d) => `${window.location.origin}/debug-login#${new URLSearchParams({ email: d.email, code: d.code })}`;

  // Debug login (back/routes/debugLogin.js). One browser holds one login, so
  // switching here replaces the admin's session with the player's; the orange
  // bar's "End session" goes back to /login.
  const switchToPlayer = async (u) => {
    const name = u.display_name || u.email;
    if (!window.confirm(`Log in as ${name}?

This signs you out of admin in this browser. ${name} stays logged in on their own devices. Use "End session" on the orange bar when done.`)) return;
    try {
      const { data } = await api.post(`/admin/users/${u.id}/debug-login-code`);
      await api.post('/auth/debug-login', { email: data.email, code: data.code });
      window.location.assign('/'); // full reload: fresh auth state, sockets and caches as the player
    } catch (e) {
      setDebugCode({ error: formatApiError(e, 'Failed to log in as player') });
    }
  };

  // Link variant, for a phone or private window: shown once, never stored.
  const [debugCode, setDebugCode] = useState(null);
  const generateDebugCode = async (u) => {
    if (!window.confirm(`Generate a one-time debug login link for ${u.display_name || u.email}?`)) return;
    try {
      const { data } = await api.post(`/admin/users/${u.id}/debug-login-code`);
      setDebugCode({ ...data, name: u.display_name || u.email });
    } catch (e) {
      setDebugCode({ error: formatApiError(e, 'Failed to generate code') });
    }
  };

  // GDPR erasure (back/services/userErasure.js). Players see
  // "[meta: removed after request from user]" for everything this person wrote; the
  // originals stay readable here. Cannot be undone.
  const [erased, setErased] = useState(null); // { name, items } | { error }
  const erase = async (u) => {
    const typed = window.prompt(`Erase ${u.display_name || u.email} on request (GDPR)?

Their email, name, Discord ID, password and photos are deleted. Their characters are retired and keep their name only in the court hierarchy. Everything they wrote shows "[meta: removed after request from user]" to players; Storytellers can still read it here. This cannot be undone.

Type their email to confirm:`);
    if (typed == null) return;
    try {
      await api.post(`/admin/users/${u.id}/erase`, { confirm_email: typed });
      onChanged?.();
    } catch (e) {
      setErased({ error: formatApiError(e, 'Erasure failed') });
    }
  };
  // Everything about this person as one JSON file (back/services/userExport.js).
  const downloadExport = async (u) => {
    try {
      const res = await api.get(`/admin/users/${u.id}/export`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = Object.assign(document.createElement('a'), { href: url, download: `user-${u.id}-data.json` });
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setErased({ error: formatApiError(e, 'Data export failed') });
    }
  };
  // A kept image: served only through the admin API (the CDN copy is deleted).
  const viewErasedFile = async (id) => {
    const tab = window.open('', '_blank');
    try {
      const res = await api.get(`/admin/erased-content/${id}/file`, { responseType: 'blob' });
      tab.location = URL.createObjectURL(res.data);
    } catch (e) {
      tab?.close();
      setErased((prev) => ({ ...prev, error: formatApiError(e, 'Failed to load file') }));
    }
  };
  const showErased = async (u) => {
    try {
      const { data } = await api.get(`/admin/users/${u.id}/erased-content`);
      setErased({ name: `#${u.id}`, items: data.items || [] });
    } catch (e) {
      setErased({ error: formatApiError(e, 'Failed to load erased content') });
    }
  };

  return (
    <Skeleton name="admin-users-tab" loading={loading}>
      <div className={`${styles.editorSection} ${styles.characterCard}`}>
        <div className={styles.sectionHeader}>
          <h3 className={styles.hl}>Admin • Users</h3>
          <p className={styles.subtle}>Edit user accounts. Character data is read-only.</p>
        </div>

        {debugCode && (
          <div className={styles.editorSection} role="status" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
            {debugCode.error ? (
              <span style={{ color: '#ef4444' }}>{debugCode.error}</span>
            ) : (
              <>
                <span className="material-symbols-outlined" aria-hidden="true">bug_report</span>
                <span>Debug login for <strong>{debugCode.name}</strong> ({debugCode.email}):</span>
                <code style={{ fontSize: '1.1rem', letterSpacing: '0.1em', userSelect: 'all' }}>{debugCode.code}</code>
                <span className={styles.subtle}>Single use, expires in {debugCode.expires_in_minutes} min. Open the link on a phone or in a private window.</span>
                <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => navigator.clipboard?.writeText(debugLink(debugCode))}>Copy link</button>
              </>
            )}
            <button className={`${styles.btn} ${styles.btnSecondary}`} style={{ marginLeft: 'auto' }} onClick={() => setDebugCode(null)}>Dismiss</button>
          </div>
        )}

        {erased && (
          <div className={styles.editorSection} role="status" style={{ marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
              {erased.error
                ? <span style={{ color: '#ef4444' }}>{erased.error}</span>
                : <strong>Erased content of user {erased.name} ({erased.items.length} fields, admin only)</strong>}
              <button className={`${styles.btn} ${styles.btnSecondary}`} style={{ marginLeft: 'auto' }} onClick={() => setErased(null)}>Dismiss</button>
            </div>
            {erased.items?.length > 0 && (
              <div style={{ maxHeight: '420px', overflowY: 'auto', display: 'grid', gap: '6px' }}>
                {erased.items.map((it, i) => (
                  <div key={i} style={{ borderTop: '1px solid var(--border-color, #333)', paddingTop: '6px' }}>
                    <div className={styles.subtle}>{it.source_table} #{it.source_id} · {it.source_column}</div>
                    {it.bytes != null
                      ? <button className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => viewErasedFile(it.id)}>
                          <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: '18px', verticalAlign: 'middle' }}>image</span> View file ({Math.ceil(it.bytes / 1024)} KB)
                        </button>
                      : <div style={{ whiteSpace: 'pre-wrap' }}>{it.original}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className={styles.tableContainer}>
          <div className={styles.table}>
            <div className={styles.thead}>
              <div className={styles.userHeader}>
                <div className={styles.th}>ID</div>
                <div className={styles.th}>Display Name</div>
                <div className={styles.th}>Email</div>
                <div className={styles.th}>Role</div>
                <div className={styles.th}>Discord ID</div>
                <div className={styles.th}>Character</div>
                <div className={styles.th}>Clan / XP</div>
                <div className={styles.th}>Actions</div>
              </div>
            </div>
            <div className={styles.tbody}>
              {users.map((u) => {
                const draft = getRow(u);
                const clanColor = CLAN_COLORS[u.clan] || '#7F5AF0';
                return (
                  <div key={u.id} className={styles.userRow} onMouseEnter={(e) => e.currentTarget.classList.add(styles.hover)} onMouseLeave={(e) => e.currentTarget.classList.remove(styles.hover)}>
                    <div className={styles.td} data-label="ID"><span className={styles.idCell}>#{u.id}</span></div>
                    <div className={styles.td} data-label="Display Name" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Avatar userId={u.id} hasAvatar={u.has_avatar} size={32} editable={true} />
                      <input className={styles.input} value={draft.display_name} onChange={(e) => setRow(u, { display_name: e.target.value })} />
                    </div>
                    <div className={styles.td} data-label="Email"><input className={styles.input} type="email" value={draft.email} onChange={(e) => setRow(u, { email: e.target.value })} /></div>
                    <div className={styles.td} data-label="Role"><select className={styles.select} value={draft.role} onChange={(e) => setRow(u, { role: e.target.value })}>{roleChoices.map((r) => <option key={r} value={r}>{r}</option>)}</select></div>
                    <div className={styles.td} data-label="Discord ID"><input className={`${styles.input} ${styles.inputMono}`} value={draft.discord_id} onChange={(e) => setRow(u, { discord_id: e.target.value })} /></div>
                    <div className={styles.td} data-label="Character">
                      {u.character_id ? (
                        <div className={styles.row} style={{ gap: '8px', alignItems: 'center' }}>
                          <span title={`Character ID: ${u.character_id}`}>{u.char_name || 'None'}</span>
                          <span className={styles.subtle}>#{u.character_id}</span>
                        </div>
                      ) : (
                        <div className={styles.subtle}><em>None</em></div>
                      )}
                    </div>
                    <div className={styles.td} data-label="Clan / XP">
                      <div className={styles.row} style={{ gap: '10px', alignItems: 'center' }}>
                        <span className={styles.tinyChip} style={{ '--chip-color': clanColor }}></span>
                        <span>{u.clan || 'None'}</span>
                        <span className={styles.idCell} style={{ marginLeft: 'auto' }}>XP: {u.xp ?? 0}</span>
                      </div>
                    </div>
                    <div className={`${styles.td} ${styles.rowEnd} ${styles.userActions}`}>
                      {u.erased_at ? (
                        <button className={`${styles.btn} ${styles.btnSecondary}`} title="Erased on request: view what they wrote (admin only)" onClick={() => showErased(u)}>
                          <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: '18px', verticalAlign: 'middle' }}>visibility</span> Erased
                        </button>
                      ) : (<>
                      <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => onSave?.({ id: u.id, ...draft })}>Save</button>
                      <button className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => resetRow(u)}>Reset</button>
                      </>)}
                      <button className={`${styles.btn} ${styles.btnSecondary}`} title="Download all of this person's data (JSON)" aria-label={`Download all data of ${u.display_name || u.email}`} onClick={() => downloadExport(u)}>
                        <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: '18px', verticalAlign: 'middle' }}>download</span>
                      </button>
                      {u.role !== 'admin' && !u.erased_at && (
                        <>
                          <button className={`${styles.btn} ${styles.btnSecondary}`} title="Log in as this player (debug)" aria-label={`Log in as ${u.display_name || u.email}`} onClick={() => switchToPlayer(u)}>
                            <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: '18px', verticalAlign: 'middle' }}>bug_report</span>
                          </button>
                          <button className={`${styles.btn} ${styles.btnSecondary}`} title="Debug login link for a phone or private window" aria-label={`Debug login link for ${u.display_name || u.email}`} onClick={() => generateDebugCode(u)}>
                            <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: '18px', verticalAlign: 'middle' }}>link</span>
                          </button>
                          <button className={`${styles.btn} ${styles.btnDanger}`} title="Erase this player's data on request (GDPR)" aria-label={`Erase ${u.display_name || u.email} (GDPR)`} onClick={() => erase(u)}>
                            <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: '18px', verticalAlign: 'middle' }}>person_remove</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
              {users.length === 0 && (
                <div className={styles.userRow}>
                  <div className={styles.td} colSpan="8" style={{ textAlign: 'center', padding: '24px', color: 'var(--text-secondary)' }}>
                    No users found.
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </Skeleton>
  );
}