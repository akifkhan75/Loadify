'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { ApiDashboardShipment } from '@loadify/types';
import { useAuth } from '../../context/AuthContext';
import { apiClient, formatPKDate } from '../../lib/api';
import { errorMessage } from '../../lib/errors';
import { describePlace, formatFare, shortId, statusBadge } from '../../lib/dashboard';
import { filterShipments, STATUS_FILTERS } from '../../lib/shipment-filter';

type LoadState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; rows: ApiDashboardShipment[] };

export default function ShipmentsPage() {
  const { activeOrg } = useAuth();
  const orgId = activeOrg?.id;
  const [state, setState] = useState<LoadState>({ kind: 'idle' });
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>('ALL');
  const [selected, setSelected] = useState<ApiDashboardShipment | null>(null);

  useEffect(() => {
    if (!orgId) return;
    let cancelled = false;
    setState({ kind: 'loading' });
    apiClient
      .getBusinessShipments(orgId)
      .then((rows) => !cancelled && setState({ kind: 'ready', rows }))
      .catch((err) => !cancelled && setState({ kind: 'error', message: errorMessage(err, 'Could not load shipments') }));
    return () => {
      cancelled = true;
    };
  }, [orgId, reloadKey]);

  const rows = state.kind === 'ready' ? state.rows : [];
  const visible = useMemo(() => filterShipments(rows, status, search), [rows, status, search]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div className="flex-between">
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Shipments</h1>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>Every shipment created by your organization's members</p>
        </div>
        <Link href="/imports" className="btn btn-primary">Import shipments</Link>
      </div>

      {!orgId && (
        <div className="card" data-testid="shipments-no-org" style={{ color: 'var(--text-muted)' }}>Select an organization to see its shipments.</div>
      )}

      {state.kind === 'loading' && (
        <div className="card" data-testid="shipments-loading" aria-busy="true" style={{ color: 'var(--text-muted)' }}>Loading shipments…</div>
      )}

      {state.kind === 'error' && (
        <div className="card" role="alert" data-testid="shipments-error" style={{ borderColor: 'var(--status-danger, #ef4444)' }}>
          <div style={{ marginBottom: '0.75rem' }}>{state.message}</div>
          <button className="btn btn-secondary" onClick={() => setReloadKey((k) => k + 1)}>Retry</button>
        </div>
      )}

      {state.kind === 'ready' && (
        <>
          <div className="card" style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
            <input
              aria-label="Search shipments"
              className="input"
              placeholder="Search id, address, driver, cargo…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ flex: 1, minWidth: 220 }}
            />
            <select aria-label="Filter by status" className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
              {STATUS_FILTERS.map((s) => (
                <option key={s} value={s}>{s === 'ALL' ? 'All statuses' : statusBadge(s).label}</option>
              ))}
            </select>
          </div>

          {rows.length === 0 ? (
            <div className="card" data-testid="shipments-empty" style={{ color: 'var(--text-muted)' }}>
              No shipments yet. Import a CSV or set up a recurring schedule to create some.
            </div>
          ) : visible.length === 0 ? (
            <div className="card" data-testid="shipments-no-match" style={{ color: 'var(--text-muted)' }}>No shipments match your filters.</div>
          ) : (
            <div className="card" style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                    <th>Shipment</th><th>Route</th><th>Pickup</th><th>Driver</th><th>Fare</th><th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((s) => {
                    const badge = statusBadge(s.status);
                    return (
                      <tr key={s.id} data-testid="shipment-row" onClick={() => setSelected(s)} style={{ cursor: 'pointer' }}>
                        <td>{shortId(s.id)}</td>
                        <td>{describePlace(s.pickupAddress, s.pickupLat, s.pickupLng)} → {describePlace(s.dropoffAddress, s.dropoffLat, s.dropoffLng)}</td>
                        <td>{s.pickupTime ? formatPKDate(s.pickupTime) : '—'}</td>
                        <td>{s.driverName ?? '—'}</td>
                        <td>{formatFare(s.fare)}</td>
                        <td><span className={badge.className}>{badge.label}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {selected && (
        <div className="card" role="dialog" aria-label="Shipment details" data-testid="shipment-detail">
          <div className="flex-between">
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>{shortId(selected.id)}</h2>
            <button className="btn btn-secondary" onClick={() => setSelected(null)}>Close</button>
          </div>
          <dl style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '0.5rem 1.5rem', marginTop: '1rem' }}>
            <dt>Status</dt><dd>{statusBadge(selected.status).label}</dd>
            <dt>Pickup</dt><dd>{describePlace(selected.pickupAddress, selected.pickupLat, selected.pickupLng)}</dd>
            <dt>Drop-off</dt><dd>{describePlace(selected.dropoffAddress, selected.dropoffLat, selected.dropoffLng)}</dd>
            <dt>Scheduled pickup</dt><dd>{selected.pickupTime ? formatPKDate(selected.pickupTime) : '—'}</dd>
            <dt>Cargo</dt><dd>{selected.cargo ? `${selected.cargo.type}, ${selected.cargo.weightKg.toLocaleString()} kg` : '—'}</dd>
            <dt>Driver</dt><dd>{selected.driverName ?? 'Not assigned'}</dd>
            <dt>Fare</dt><dd>{formatFare(selected.fare)}</dd>
            <dt>Last updated</dt><dd>{formatPKDate(selected.updatedAt)}</dd>
          </dl>
        </div>
      )}
    </div>
  );
}
