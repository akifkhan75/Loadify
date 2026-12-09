'use client';

import React, { useEffect, useState } from 'react';
import type { ApiOrganizationDetail } from '@loadify/types';
import { useAuth } from '../../context/AuthContext';
import { apiClient } from '../../lib/api';
import { errorMessage } from '../../lib/errors';
import { memberDisplayName, roleBadge, sortMembers } from '../../lib/team';

type LoadState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; org: ApiOrganizationDetail };

export default function TeamPage() {
  const { user, activeOrg } = useAuth();
  const orgId = activeOrg?.id;
  const [state, setState] = useState<LoadState>({ kind: 'idle' });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!orgId) return;
    let cancelled = false;
    setState({ kind: 'loading' });
    apiClient
      .getOrganization(orgId)
      .then((org) => {
        if (!cancelled) setState({ kind: 'ready', org });
      })
      .catch((err) => {
        if (!cancelled) setState({ kind: 'error', message: errorMessage(err, 'Could not load your team') });
      });
    return () => {
      cancelled = true;
    };
  }, [orgId, reloadKey]);

  const view: LoadState = orgId ? state : { kind: 'idle' };
  const members = view.kind === 'ready' ? sortMembers(view.org.members) : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <div>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Team & Permissions</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
          People with access to <strong>{activeOrg?.name ?? 'your organization'}</strong> and their roles
        </p>
      </div>

      {!orgId && (
        <div className="card" data-testid="no-org" style={{ color: 'var(--text-secondary)' }}>
          You are not a member of any organization yet.
        </div>
      )}

      {view.kind === 'loading' && (
        <div className="card" data-testid="team-loading" aria-busy="true" style={{ color: 'var(--text-muted)' }}>
          Loading your team…
        </div>
      )}

      {view.kind === 'error' && (
        <div className="card" role="alert" data-testid="team-error">
          <div style={{ marginBottom: '0.75rem' }}>{view.message}</div>
          <button className="btn btn-secondary" onClick={() => setReloadKey((k) => k + 1)}>
            Retry
          </button>
        </div>
      )}

      {view.kind === 'ready' && (
        <>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Role</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const badge = roleBadge(m.role);
                  return (
                    <tr key={m.accountId} data-testid="member-row">
                      <td style={{ fontWeight: 600 }}>
                        {memberDisplayName(m)}
                        {m.accountId === user?.id && <span style={{ color: 'var(--text-muted)' }}> (You)</span>}
                      </td>
                      <td>
                        <span className={badge.className}>{badge.label}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="card" data-testid="invite-unavailable" style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
            Inviting colleagues by phone number or email is not available yet. Roles shown here are the ones
            recorded on the server; only Owners and Admins can add members.
          </div>
        </>
      )}
    </div>
  );
}
