'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../context/AuthContext';
import { formatPKR, formatPKDate } from '../lib/api';

export default function DashboardPage() {
  const { activeOrg } = useAuth();

  // Metrics
  const stats = [
    { label: 'Active Shipments', value: '14', change: '+3 today', isUp: true, icon: '🚚' },
    { label: 'Scheduled Jobs', value: '8', change: 'Next: 08:00 AM', isUp: true, icon: '📅' },
    { label: 'Monthly Freight Spend', value: formatPKR(245000000), change: 'Within credit limit', isUp: true, icon: '💳' },
    { label: 'On-Time Delivery Rate', value: '98.6%', change: '+1.2% this month', isUp: true, icon: '🎯' },
  ];

  // Active Dispatches
  const [activeDispatches] = useState([
    {
      id: 'SHP-PK-8401',
      origin: 'Sundar Industrial Estate, Lahore',
      destination: 'SITE Industrial Area, Karachi',
      vehicle: '22-WHEELER (40T)',
      driver: 'Muhammad Tariq',
      driverPhone: '+92 300 4589211',
      status: 'IN_TRANSIT',
      progress: 68,
      fare: 18500000,
      eta: 'Today, 06:30 PM',
      otp: '7829',
    },
    {
      id: 'SHP-PK-8402',
      origin: 'Korangi Industrial Zone, Karachi',
      destination: 'Gadoon Amazai, Swabi',
      vehicle: 'MAZDA TITAN (7T)',
      driver: 'Rashid Khan',
      driverPhone: '+92 333 1245789',
      status: 'PICKED_UP',
      progress: 32,
      fare: 9200000,
      eta: 'Tomorrow, 09:00 AM',
      otp: '4410',
    },
    {
      id: 'SHP-PK-8403',
      origin: 'I-9 Industrial Area, Islamabad',
      destination: 'Small Industrial Estate, Faisalabad',
      vehicle: 'SHEHZORE (2.5T)',
      driver: 'Ali Hassan',
      driverPhone: '+92 312 9876543',
      status: 'DRIVER_EN_ROUTE',
      progress: 15,
      fare: 4200000,
      eta: 'Today, 02:15 PM',
      otp: '9152',
    },
  ]);

  // Recent shipments
  const [recentShipments] = useState([
    {
      id: 'SHP-PK-8399',
      date: '2026-10-11T14:30:00Z',
      origin: 'Multan Dry Port',
      destination: 'Lahore Badami Bagh',
      cargo: 'Agricultural Implements (4,200 kg)',
      vehicle: 'MAZDA',
      status: 'DELIVERED',
      amount: 6500000,
    },
    {
      id: 'SHP-PK-8398',
      date: '2026-10-11T11:15:00Z',
      origin: 'Gujranwala Industrial Estate',
      destination: 'Peshawar Hayatabad',
      cargo: 'Ceramic Tiles & Sanitary (12,000 kg)',
      vehicle: 'BEDFORD TRUCK',
      status: 'DELIVERED',
      amount: 11500000,
    },
    {
      id: 'SHP-PK-8397',
      date: '2026-10-10T18:00:00Z',
      origin: 'Hub Industrial Area, Balochistan',
      destination: 'Port Qasim, Karachi',
      cargo: 'Chemical Drums (18,000 kg)',
      vehicle: '22-WHEELER',
      status: 'DELIVERED',
      amount: 8500000,
    },
  ]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'DELIVERED':
        return <span className="badge badge-success">Delivered</span>;
      case 'IN_TRANSIT':
        return <span className="badge badge-info">In Transit</span>;
      case 'PICKED_UP':
        return <span className="badge badge-warning">Picked Up</span>;
      case 'DRIVER_EN_ROUTE':
        return <span className="badge badge-warning">En Route</span>;
      default:
        return <span className="badge badge-info">{status}</span>;
    }
  };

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

      {/* KPI Cards */}
      <div className="grid-cols-4">
        {stats.map((s, idx) => (
          <div key={idx} className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
              <span style={{ fontSize: '1.75rem' }}>{s.icon}</span>
              <span style={{ fontSize: '0.75rem', color: s.isUp ? 'var(--status-success)' : 'var(--text-muted)' }}>
                {s.change}
              </span>
            </div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '0.2rem' }}>
              {s.value}
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Live Dispatches Section */}
      <div>
        <div className="flex-between" style={{ marginBottom: '1rem' }}>
          <div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Active Shipments & Live Radar</h2>
            <p style={{ fontSize: '0.825rem', color: 'var(--text-muted)' }}>
              Real-time telemetry and delivery verification OTPs for active trips
            </p>
          </div>
          <Link href="/shipments" style={{ fontSize: '0.85rem', color: 'var(--brand-blue)', fontWeight: 600 }}>
            View all shipments →
          </Link>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {activeDispatches.map((trip) => (
            <div
              key={trip.id}
              className="card"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '1rem',
                borderLeft: '4px solid var(--brand-blue)',
              }}
            >
              <div className="flex-between" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <span style={{ fontWeight: 800, color: '#FFFFFF', fontSize: '1rem' }}>{trip.id}</span>
                  <span className="badge badge-info" style={{ fontSize: '0.7rem' }}>{trip.vehicle}</span>
                  {getStatusBadge(trip.status)}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Fare</div>
                    <div style={{ fontWeight: 700, color: '#FFFFFF', fontSize: '0.95rem' }}>
                      {formatPKR(trip.fare)}
                    </div>
                  </div>
                  <div
                    style={{
                      background: 'rgba(16, 185, 129, 0.1)',
                      border: '1px solid rgba(16, 185, 129, 0.3)',
                      borderRadius: '0.5rem',
                      padding: '0.35rem 0.65rem',
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ fontSize: '0.65rem', color: 'var(--status-success)', fontWeight: 600 }}>
                      RECIPIENT OTP
                    </div>
                    <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#FFFFFF', letterSpacing: '0.1em' }}>
                      {trip.otp}
                    </div>
                  </div>
                </div>
              </div>

              {/* Route */}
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
                  <div style={{ fontSize: '0.875rem', fontWeight: 600 }}>{trip.origin}</div>
                </div>
                <div style={{ color: 'var(--brand-blue)', fontSize: '1.25rem' }}>➔</div>
                <div>
                  <div style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>DESTINATION</div>
                  <div style={{ fontSize: '0.875rem', fontWeight: 600 }}>{trip.destination}</div>
                </div>
              </div>

              {/* Progress and Driver Info */}
              <div className="flex-between" style={{ flexWrap: 'wrap', gap: '0.75rem', fontSize: '0.8rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span>Driver:</span>
                  <strong style={{ color: '#FFFFFF' }}>{trip.driver}</strong>
                  <span style={{ color: 'var(--text-muted)' }}>({trip.driverPhone})</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <span style={{ color: 'var(--text-muted)' }}>ETA: <strong style={{ color: '#FFFFFF' }}>{trip.eta}</strong></span>
                  <div
                    style={{
                      width: '120px',
                      height: '6px',
                      background: 'var(--bg-surface)',
                      borderRadius: '999px',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${trip.progress}%`,
                        height: '100%',
                        background: 'linear-gradient(90deg, var(--brand-blue), var(--status-success))',
                      }}
                    />
                  </div>
                  <span>{trip.progress}%</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent History Table */}
      <div>
        <div className="flex-between" style={{ marginBottom: '1rem' }}>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Completed Trips & Archives</h2>
          <Link href="/shipments" style={{ fontSize: '0.85rem', color: 'var(--brand-blue)', fontWeight: 600 }}>
            Filter all →
          </Link>
        </div>

        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>Shipment ID</th>
                <th>Date (PKT)</th>
                <th>Route</th>
                <th>Cargo & Weight</th>
                <th>Vehicle Class</th>
                <th>Total Fare</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {recentShipments.map((row) => (
                <tr key={row.id}>
                  <td style={{ fontWeight: 700, color: '#FFFFFF' }}>{row.id}</td>
                  <td style={{ color: 'var(--text-muted)' }}>{formatPKDate(row.date)}</td>
                  <td>
                    <div><strong>{row.origin}</strong></div>
                    <div style={{ fontSize: '0.775rem', color: 'var(--text-muted)' }}>➔ {row.destination}</div>
                  </td>
                  <td>{row.cargo}</td>
                  <td><span className="badge badge-info" style={{ fontSize: '0.7rem' }}>{row.vehicle}</span></td>
                  <td style={{ fontWeight: 700 }}>{formatPKR(row.amount)}</td>
                  <td>{getStatusBadge(row.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
