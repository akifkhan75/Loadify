'use client';

import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { formatPKR, formatPKDate } from '../../lib/api';

interface InvoiceItem {
  id: string;
  period: string;
  issueDate: string;
  dueDate: string;
  jobsCount: number;
  amountMinor: number;
  status: 'PAID' | 'DUE' | 'OVERDUE';
}

export default function BillingPage() {
  const { activeOrg } = useAuth();

  const creditLimitMinor = 500000000; // Rs. 5,000,000
  const creditUsedMinor = 245000000; // Rs. 2,450,000
  const creditAvailableMinor = creditLimitMinor - creditUsedMinor;
  const utilizedPercent = Math.round((creditUsedMinor / creditLimitMinor) * 100);

  const [invoices] = useState<InvoiceItem[]>([
    {
      id: 'INV-2026-10-01',
      period: 'October 1 - October 15, 2026',
      issueDate: '2026-10-15T00:00:00Z',
      dueDate: '2026-11-15T00:00:00Z',
      jobsCount: 34,
      amountMinor: 245000000,
      status: 'DUE',
    },
    {
      id: 'INV-2026-09-02',
      period: 'September 16 - September 30, 2026',
      issueDate: '2026-09-30T00:00:00Z',
      dueDate: '2026-10-30T00:00:00Z',
      jobsCount: 42,
      amountMinor: 312000000,
      status: 'PAID',
    },
    {
      id: 'INV-2026-09-01',
      period: 'September 1 - September 15, 2026',
      issueDate: '2026-09-15T00:00:00Z',
      dueDate: '2026-10-15T00:00:00Z',
      jobsCount: 39,
      amountMinor: 285000000,
      status: 'PAID',
    },
  ]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      {/* Header */}
      <div>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Corporate Billing & Invoicing</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
          Monthly credit line, tax withholding statements, and FBR invoices for <strong>{activeOrg?.name}</strong>
        </p>
      </div>

      {/* Credit Facility Overview */}
      <div className="grid-cols-3">
        <div className="card">
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>APPROVED CREDIT LINE</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, marginTop: '0.25rem', color: '#FFFFFF' }}>
            {formatPKR(creditLimitMinor)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--status-success)', marginTop: '0.25rem' }}>
            ✓ Verified NTN Commercial Account
          </div>
        </div>

        <div className="card">
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>UTILIZED THIS CYCLE</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, marginTop: '0.25rem', color: 'var(--brand-orange)' }}>
            {formatPKR(creditUsedMinor)}
          </div>
          <div style={{ marginTop: '0.5rem' }}>
            <div
              style={{
                width: '100%',
                height: '6px',
                background: 'var(--bg-surface)',
                borderRadius: '999px',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${utilizedPercent}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, var(--brand-blue), var(--brand-orange))',
                }}
              />
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
              {utilizedPercent}% of credit limit utilized
            </div>
          </div>
        </div>

        <div className="card">
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>AVAILABLE BALANCE</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 800, marginTop: '0.25rem', color: 'var(--status-success)' }}>
            {formatPKR(creditAvailableMinor)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
            Payment Terms: Net 30 Days
          </div>
        </div>
      </div>

      {/* Settlement Info Card */}
      <div
        className="card"
        style={{
          background: 'rgba(18, 109, 229, 0.05)',
          borderColor: 'rgba(18, 109, 229, 0.25)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.25rem' }}>
            Direct Bank Wire & 1BILL Settlement
          </h3>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Pay verified invoices via 1BILL (Biller ID: 1004892) or direct Raast / IBAN wire transfer to Loadify Pakistan (Pvt.) Ltd.
          </p>
        </div>
        <button
          onClick={() => alert('1BILL Consumer Number: 1004892' + activeOrg?.taxId?.replace(/\D/g, ''))}
          className="btn btn-secondary"
        >
          View Wire Details
        </button>
      </div>

      {/* Invoices Table */}
      <div>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '1rem' }}>Invoices & Statements</h2>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>Invoice Number</th>
                <th>Billing Period</th>
                <th>Dispatched Loads</th>
                <th>Total Payable</th>
                <th>Due Date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => (
                <tr key={inv.id}>
                  <td style={{ fontWeight: 800, color: '#FFFFFF' }}>{inv.id}</td>
                  <td>{inv.period}</td>
                  <td>{inv.jobsCount} trips</td>
                  <td style={{ fontWeight: 700 }}>{formatPKR(inv.amountMinor)}</td>
                  <td style={{ color: 'var(--text-muted)' }}>{formatPKDate(inv.dueDate)}</td>
                  <td>
                    <span
                      className={inv.status === 'PAID' ? 'badge badge-success' : 'badge badge-warning'}
                      style={{ fontSize: '0.7rem' }}
                    >
                      {inv.status}
                    </span>
                  </td>
                  <td>
                    <button
                      onClick={() => alert(`Downloading official FBR Sales Tax invoice PDF for ${inv.id}`)}
                      className="btn btn-secondary btn-sm"
                    >
                      Download PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
