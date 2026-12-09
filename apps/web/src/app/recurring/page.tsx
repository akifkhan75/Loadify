'use client';

import React, { useEffect, useState } from 'react';
import type { ApiRecurringTemplate } from '@loadify/types';
import { useAuth } from '../../context/AuthContext';
import { apiClient, formatPKDate } from '../../lib/api';
import { errorMessage } from '../../lib/errors';

type LoadState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; templates: ApiRecurringTemplate[] };

export default function RecurringPage() {
  const { activeOrg } = useAuth();
  const orgId = activeOrg?.id;
  const [state, setState] = useState<LoadState>({ kind: 'idle' });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!orgId) return;
    let cancelled = false;
    setState({ kind: 'loading' });
    apiClient
      .getRecurringTemplates(orgId)
      .then((templates) => {
        if (!cancelled) setState({ kind: 'ready', templates });
      })
      .catch((err) => {
        if (!cancelled) setState({ kind: 'error', message: errorMessage(err, 'Could not load recurring templates') });
      });
    return () => {
      cancelled = true;
    };
  }, [orgId, reloadKey]);

  const view: LoadState = orgId ? state : { kind: 'idle' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <div>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Recurring Jobs</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
          Saved shipment templates for <strong>{activeOrg?.name ?? 'your organization'}</strong>
        </p>
      </div>

      <div className="card" role="note" data-testid="not-running" style={{ borderColor: 'var(--status-warning, #f59e0b)' }}>
        <strong>Automatic dispatch is not enabled yet.</strong>
        <div style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginTop: '0.25rem' }}>
          Templates are stored, but nothing creates shipments from them on a schedule, so no job will be
          booked automatically. Book shipments manually for now.
        </div>
      </div>

      {!orgId && (
        <div className="card" data-testid="no-org" style={{ color: 'var(--text-secondary)' }}>
          You are not a member of any organization yet.
        </div>
      )}

      {view.kind === 'loading' && (
        <div className="card" data-testid="recurring-loading" aria-busy="true" style={{ color: 'var(--text-muted)' }}>
          Loading templates…
        </div>
      )}

      {view.kind === 'error' && (
        <div className="card" role="alert" data-testid="recurring-error">
          <div style={{ marginBottom: '0.75rem' }}>{view.message}</div>
          <button className="btn btn-secondary" onClick={() => setReloadKey((k) => k + 1)}>
            Retry
          </button>
        </div>
      )}

      {view.kind === 'ready' &&
        (view.templates.length === 0 ? (
          <div className="card" data-testid="no-templates" style={{ color: 'var(--text-muted)' }}>
            No recurring templates have been saved.
          </div>
        ) : (
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Schedule (cron)</th>
                  <th>Saved</th>
                  <th>Next run</th>
                  <th>State</th>
                </tr>
              </thead>
              <tbody>
                {view.templates.map((t) => (
                  <tr key={t.id} data-testid="template-row">
                    <td style={{ fontFamily: 'monospace' }}>{t.cronExpression}</td>
                    <td style={{ color: 'var(--text-muted)' }}>{formatPKDate(t.createdAt)}</td>
                    <td style={{ color: 'var(--text-muted)' }}>{t.nextRunAt ? formatPKDate(t.nextRunAt) : 'Not scheduled'}</td>
                    <td>
                      <span className="badge badge-warning" style={{ fontSize: '0.7rem' }}>
                        {t.isActive ? 'Saved (not running)' : 'Inactive'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
    </div>
  );
}
