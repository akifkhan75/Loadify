'use client';

import React, { useEffect, useState } from 'react';
import type { ApiDashboard } from '@loadify/types';
import { useAuth } from '../../context/AuthContext';
import { apiClient, formatPKDate } from '../../lib/api';
import { errorMessage } from '../../lib/errors';
import { formatMoney } from '../../lib/format';

type LoadState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; data: ApiDashboard };

export default function BillingPage() {
  const { activeOrg } = useAuth();
  const orgId = activeOrg?.id;
  const [state, setState] = useState<LoadState>({ kind: 'idle' });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!orgId) return;
    let cancelled = false;
    setState({ kind: 'loading' });
    apiClient
      .getBusinessDashboard(orgId)
      .then((data) => {
        if (!cancelled) setState({ kind: 'ready', data });
      })
      .catch((err) => {
        if (!cancelled) setState({ kind: 'error', message: errorMessage(err, 'Could not load billing information') });
      });
    return () => {
      cancelled = true;
    };
  }, [orgId, reloadKey]);

  const view: LoadState = orgId ? state : { kind: 'idle' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <div>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Billing</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
          Freight spend for <strong>{activeOrg?.name ?? 'your organization'}</strong>
        </p>
      </div>

      {!orgId && (
        <div className="card" data-testid="no-org" style={{ color: 'var(--text-secondary)' }}>
          You are not a member of any organization yet.
        </div>
      )}

      {view.kind === 'loading' && (
        <div className="card" data-testid="billing-loading" aria-busy="true" style={{ color: 'var(--text-muted)' }}>
          Loading billing information…
        </div>
      )}

      {view.kind === 'error' && (
        <div className="card" role="alert" data-testid="billing-error">
          <div style={{ marginBottom: '0.75rem' }}>{view.message}</div>
          <button className="btn btn-secondary" onClick={() => setReloadKey((k) => k + 1)}>
            Retry
          </button>
        </div>
      )}

      {view.kind === 'ready' && (
        <div className="card" data-testid="spend-card">
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
            Paid and collected since {formatPKDate(view.data.periodStartUtc)} (calendar month, UTC)
          </div>
          {view.data.spendThisMonth.length === 0 ? (
            <div data-testid="no-spend" style={{ color: 'var(--text-secondary)' }}>
              No paid shipments this month.
            </div>
          ) : (
            <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap' }}>
              {view.data.spendThisMonth.map((s) => (
                <div key={s.currency} data-testid="spend-line">
                  <div style={{ fontSize: '1.75rem', fontWeight: 800 }}>{formatMoney(s.amountMinor, s.currency)}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{s.currency}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="card" data-testid="billing-unavailable" style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
        Credit limits, invoices and statements, tax invoices and bank or 1BILL settlement are not available yet.
        Shipments are paid per job, online or in cash to the driver on delivery, and the figures above reflect payments that have been completed.
      </div>
    </div>
  );
}
