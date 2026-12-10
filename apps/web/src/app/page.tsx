'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { ApiDashboard } from '@loadify/types';
import { useAuth } from '../context/AuthContext';
import { apiClient, formatPKDate } from '../lib/api';
import { errorMessage } from '../lib/errors';
import { buildKpis, describePlace, formatFare, shortId, statusBadge } from '../lib/dashboard';

type LoadState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; data: ApiDashboard };

export default function DashboardPage() {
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
        if (!cancelled) setState({ kind: 'error', message: errorMessage(err, 'Could not load the dashboard') });
      });
    return () => {
      cancelled = true;
    };
  }, [orgId, reloadKey]);

  const view: LoadState = orgId ? state : { kind: 'idle' };
  const dashboard = view.kind === 'ready' ? view.data : null;
  const kpis = dashboard ? buildKpis(dashboard, formatPKDate) : [];
  const activeDispatches = dashboard?.activeShipments ?? [];
  const recentShipments = dashboard?.recentShipments ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      {/* Header Banner */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, rgba(8, 35, 63, 0.95), rgba(18, 109, 229, 0.25))',
          borderColor: 'rgba(18, 109, 229, 0.3)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1.5rem',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.4rem' }}>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 800 }}>
              Freight Dispatch Center
            </h1>
            <span className="badge badge-success" style={{ textTransform: 'none' }}>
              Live Operations
            </span>
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.925rem' }}>
            Managing logistics for <strong style={{ color: '#FFFFFF' }}>{activeOrg?.name || 'No organization selected'}</strong> ({activeOrg?.taxId || 'NTN not provided'}).
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <Link href="/shipments" className="btn btn-primary">
            <span>+</span> Book Commercial Truck
          </Link>
          <Link href="/imports" className="btn btn-secondary">
            <span>📁</span> Batch CSV Dispatch
          </Link>
        </div>
      </div>

      {!orgId && (
        <div className="card" data-testid="no-org" style={{ color: 'var(--text-secondary)' }}>
          You are not a member of any organization yet. Register an organization to start booking freight.
        </div>
      )}

      {view.kind === 'loading' && (
        <div className="card" data-testid="dashboard-loading" aria-busy="true" style={{ color: 'var(--text-muted)' }}>
          Loading your dashboard…
        </div>
      )}

      {view.kind === 'error' && (
        <div className="card" role="alert" data-testid="dashboard-error" style={{ borderColor: 'var(--status-danger, #ef4444)' }}>
          <div style={{ marginBottom: '0.75rem' }}>{view.message}</div>
          <button className="btn btn-secondary" onClick={() => setReloadKey((k) => k + 1)}>
            Retry
          </button>
        </div>
      )}

      {dashboard && (
        <>
      {/* KPI Cards */}
      <div className="grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
              <span style={{ fontSize: '1.75rem' }}>{k.icon}</span>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{k.note}</span>
            </div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '0.2rem' }}>
              {k.value}
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{k.label}</div>
          </div>
        ))}
      </div>

      {/* Active shipments */}
      <div>
        <div className="flex-between" style={{ marginBottom: '1rem' }}>
          <div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Active Shipments</h2>
            <p style={{ fontSize: '0.825rem', color: 'var(--text-muted)' }}>
              Shipments in progress for your organization
            </p>
          </div>
          <Link href="/shipments" style={{ fontSize: '0.85rem', color: 'var(--brand-blue)', fontWeight: 600 }}>
            View all shipments →
          </Link>
        </div>

        {activeDispatches.length === 0 ? (
          <div className="card" data-testid="no-active" style={{ color: 'var(--text-muted)' }}>
            No active shipments right now. Book a truck to get started.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {activeDispatches.map((trip) => {
              const badge = statusBadge(trip.status);
              return (
                <div
                  key={trip.id}
                  className="card"
                  data-testid="active-shipment"
                  style={{ display: 'flex', flexDirection: 'column', gap: '1rem', borderLeft: '4px solid var(--brand-blue)' }}
                >
                  <div className="flex-between" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <span style={{ fontWeight: 800, color: '#FFFFFF', fontSize: '1rem' }}>{shortId(trip.id)}</span>
                      {trip.cargo && (
                        <span className="badge badge-info" style={{ fontSize: '0.7rem' }}>
                          {trip.cargo.type} · {trip.cargo.weightKg.toLocaleString()} kg
                        </span>
                      )}
                      <span className={badge.className}>{badge.label}</span>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Fare</div>
                      <div style={{ fontWeight: 700, color: '#FFFFFF', fontSize: '0.95rem' }}>{formatFare(trip.fare)}</div>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr auto 1fr',
                      alignItems: 'center',
                      gap: '1rem',
                      padding: '0.75rem 1rem',
                      background: 'rgba(255, 255, 255, 0.02)',
                      borderRadius: '0.5rem',
                      border: '1px solid var(--border-color)',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>ORIGIN</div>
                      <div style={{ fontSize: '0.875rem', fontWeight: 600 }}>
                        {describePlace(trip.pickupAddress, trip.pickupLat, trip.pickupLng)}
                      </div>
                    </div>
                    <div style={{ color: 'var(--brand-blue)', fontSize: '1.25rem' }}>➔</div>
                    <div>
                      <div style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>DESTINATION</div>
                      <div style={{ fontSize: '0.875rem', fontWeight: 600 }}>
                        {describePlace(trip.dropoffAddress, trip.dropoffLat, trip.dropoffLng)}
                      </div>
                    </div>
                  </div>

                  <div className="flex-between" style={{ flexWrap: 'wrap', gap: '0.75rem', fontSize: '0.8rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span>Driver:</span>
                      <strong style={{ color: '#FFFFFF' }}>{trip.driverName ?? 'Not yet assigned'}</strong>
                    </div>
                    {trip.pickupTime && (
                      <span style={{ color: 'var(--text-muted)' }}>
                        Pickup: <strong style={{ color: '#FFFFFF' }}>{formatPKDate(trip.pickupTime)}</strong>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Recent history */}
      <div>
        <div className="flex-between" style={{ marginBottom: '1rem' }}>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Completed Trips & Archives</h2>
          <Link href="/shipments" style={{ fontSize: '0.85rem', color: 'var(--brand-blue)', fontWeight: 600 }}>
            Filter all →
          </Link>
        </div>

        {recentShipments.length === 0 ? (
          <div className="card" data-testid="no-recent" style={{ color: 'var(--text-muted)' }}>
            Completed shipments will appear here.
          </div>
        ) : (
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Shipment ID</th>
                  <th>Updated (PKT)</th>
                  <th>Route</th>
                  <th>Cargo & Weight</th>
                  <th>Total Fare</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {recentShipments.map((row) => {
                  const badge = statusBadge(row.status);
                  return (
                    <tr key={row.id} data-testid="recent-shipment">
                      <td style={{ fontWeight: 700, color: '#FFFFFF' }}>{shortId(row.id)}</td>
                      <td style={{ color: 'var(--text-muted)' }}>{formatPKDate(row.updatedAt)}</td>
                      <td>
                        <div><strong>{describePlace(row.pickupAddress, row.pickupLat, row.pickupLng)}</strong></div>
                        <div style={{ fontSize: '0.775rem', color: 'var(--text-muted)' }}>
                          ➔ {describePlace(row.dropoffAddress, row.dropoffLat, row.dropoffLng)}
                        </div>
                      </td>
                      <td>{row.cargo ? `${row.cargo.type} (${row.cargo.weightKg.toLocaleString()} kg)` : '—'}</td>
                      <td style={{ fontWeight: 700 }}>{formatFare(row.fare)}</td>
                      <td><span className={badge.className}>{badge.label}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}
