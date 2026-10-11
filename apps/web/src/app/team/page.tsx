'use client';

import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';

interface TeamMember {
  id: string;
  name: string;
  phone: string;
  email: string;
  role: 'ADMIN' | 'DISPATCHER' | 'BILLING' | 'MEMBER';
  status: 'ACTIVE' | 'INVITED';
}

export default function TeamPage() {
  const { activeOrg } = useAuth();
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [members, setMembers] = useState<TeamMember[]>([
    {
      id: 'MEM-01',
      name: 'Hamza Malik (You)',
      phone: '+92 300 1234567',
      email: 'hamza@apexlogistics.pk',
      role: 'ADMIN',
      status: 'ACTIVE',
    },
    {
      id: 'MEM-02',
      name: 'Bilal Chaudhry',
      phone: '+92 321 9876543',
      email: 'bilal@apexlogistics.pk',
      role: 'DISPATCHER',
      status: 'ACTIVE',
    },
    {
      id: 'MEM-03',
      name: 'Ayesha Siddiqui',
      phone: '+92 333 4567890',
      email: 'ayesha.accounts@apexlogistics.pk',
      role: 'BILLING',
      status: 'ACTIVE',
    },
    {
      id: 'MEM-04',
      name: 'Usman Ghani',
      phone: '+92 315 1122334',
      email: 'usman.ops@apexlogistics.pk',
      role: 'MEMBER',
      status: 'INVITED',
    },
  ]);

  const [formData, setFormData] = useState<{
    name: string;
    phone: string;
    email: string;
    role: TeamMember['role'];
  }>({
    name: '',
    phone: '',
    email: '',
    role: 'DISPATCHER',
  });

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    const newMember: TeamMember = {
      id: `MEM-0${members.length + 1}`,
      name: formData.name,
      phone: formData.phone,
      email: formData.email,
      role: formData.role,
      status: 'INVITED',
    };
    setMembers([...members, newMember]);
    setShowInviteModal(false);
    setFormData({
      name: '',
      phone: '',
      email: '',
      role: 'DISPATCHER',
    });
  };

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'ADMIN':
        return <span className="badge badge-success">Admin</span>;
      case 'DISPATCHER':
        return <span className="badge badge-info">Dispatcher</span>;
      case 'BILLING':
        return <span className="badge badge-warning">Billing</span>;
      default:
        return <span className="badge badge-info">Member</span>;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      {/* Header */}
      <div className="flex-between" style={{ flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Team & Permissions</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
            Manage staff roles, dispatch authorizations, and billing access for <strong>{activeOrg?.name}</strong>
          </p>
        </div>
        <button onClick={() => setShowInviteModal(true)} className="btn btn-primary">
          <span>+</span> Invite Colleague
        </button>
      </div>

      {/* Permissions Breakdown Cards */}
      <div className="grid-cols-4">
        <div className="card">
          <div style={{ fontWeight: 700, marginBottom: '0.25rem' }}>👑 Admin</div>
          <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Full access to org settings, company tax ID, and team management
          </p>
        </div>
        <div className="card">
          <div style={{ fontWeight: 700, marginBottom: '0.25rem' }}>🚚 Dispatcher</div>
          <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Can book freight, upload bulk CSVs, and inspect active OTPs
          </p>
        </div>
        <div className="card">
          <div style={{ fontWeight: 700, marginBottom: '0.25rem' }}>💳 Billing</div>
          <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Can view statements, download tax invoices, and manage credit
          </p>
        </div>
        <div className="card">
          <div style={{ fontWeight: 700, marginBottom: '0.25rem' }}>👁️ Member</div>
          <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            View-only tracking access to shipments and saved facilities
          </p>
        </div>
      </div>

      {/* Members Table */}
      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              <th>Member Name</th>
              <th>Phone</th>
              <th>Email</th>
              <th>Role</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id}>
                <td style={{ fontWeight: 600 }}>{m.name}</td>
                <td>{m.phone}</td>
                <td style={{ color: 'var(--text-muted)' }}>{m.email}</td>
                <td>{getRoleBadge(m.role)}</td>
                <td>
                  <span
                    className={m.status === 'ACTIVE' ? 'badge badge-success' : 'badge badge-warning'}
                    style={{ fontSize: '0.7rem' }}
                  >
                    {m.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Invite Modal */}
      {showInviteModal && (
        <div className="modal-overlay" onClick={() => setShowInviteModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="flex-between" style={{ marginBottom: '1.5rem' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Invite Team Member</h2>
              <button onClick={() => setShowInviteModal(false)} style={{ background: 'none', border: 'none', color: '#FFF', fontSize: '1.25rem', cursor: 'pointer' }}>✕</button>
            </div>

            <form onSubmit={handleInvite}>
              <div className="form-group">
                <label className="form-label">Full Name</label>
                <input
                  type="text"
                  required
                  className="form-input"
                  placeholder="e.g. Asad Qureshi"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>

              <div className="grid-cols-2">
                <div className="form-group">
                  <label className="form-label">Phone (+92)</label>
                  <input
                    type="text"
                    required
                    className="form-input"
                    placeholder="+92 300 0000000"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Work Email</label>
                  <input
                    type="email"
                    required
                    className="form-input"
                    placeholder="name@company.pk"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Role & Permissions</label>
                <select
                  className="form-select"
                  value={formData.role}
                  onChange={(e) => setFormData({ ...formData, role: e.target.value as TeamMember['role'] })}
                >
                  <option value="DISPATCHER">Dispatcher (Create & track shipments, bulk CSV)</option>
                  <option value="BILLING">Billing & Accounts (View invoices, credit limit)</option>
                  <option value="ADMIN">Administrator (Full company control)</option>
                  <option value="MEMBER">Member (View-only)</option>
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setShowInviteModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Send Invitation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
