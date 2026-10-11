'use client';

import React, { useState } from 'react';
import { formatPKR } from '../../lib/api';

interface RecurringTemplate {
  id: string;
  name: string;
  cronExpression: string;
  scheduleDescription: string;
  origin: string;
  destination: string;
  vehicleCategory: string;
  weightKg: number;
  estFareMinor: number;
  isActive: boolean;
  lastTriggered?: string;
}

export default function RecurringPage() {
  const [showModal, setShowModal] = useState(false);
  const [templates, setTemplates] = useState<RecurringTemplate[]>([
    {
      id: 'REC-001',
      name: 'Daily Morning FMCG Shuttle',
      cronExpression: '0 8 * * *',
      scheduleDescription: 'Daily at 08:00 AM PKT',
      origin: 'Sundar Industrial Estate, Lahore',
      destination: 'I-9 Industrial Area, Islamabad',
      vehicleCategory: 'SHEHZORE',
      weightKg: 2200,
      estFareMinor: 8500000,
      isActive: true,
      lastTriggered: 'Today at 08:00 AM',
    },
    {
      id: 'REC-002',
      name: 'Mid-Week Textile Intercity',
      cronExpression: '0 10 * * 3',
      scheduleDescription: 'Every Wednesday at 10:00 AM PKT',
      origin: 'Small Industries Estate, Faisalabad',
      destination: 'SITE Industrial Area, Karachi',
      vehicleCategory: '22-WHEELER',
      weightKg: 28000,
      estFareMinor: 24000000,
      isActive: true,
      lastTriggered: 'Oct 07, 2026',
    },
    {
      id: 'REC-003',
      name: 'Weekend Retail Restock',
      cronExpression: '0 6 * * 6,0',
      scheduleDescription: 'Saturday & Sunday at 06:00 AM PKT',
      origin: 'Port Qasim Depot, Karachi',
      destination: 'Hyderabad Auto-Bhan Road',
      vehicleCategory: 'MAZDA',
      weightKg: 6500,
      estFareMinor: 6200000,
      isActive: false,
    },
  ]);

  const [formData, setFormData] = useState({
    name: '',
    frequency: '0 8 * * *',
    originCity: 'Lahore',
    originAddress: '',
    destCity: 'Karachi',
    destAddress: '',
    vehicleCategory: 'SHEHZORE',
    weightKg: '2000',
  });

  const handleToggleStatus = (id: string) => {
    setTemplates(
      templates.map((t) => (t.id === id ? { ...t, isActive: !t.isActive } : t))
    );
  };

  const handleCreateTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    const freqLabels: Record<string, string> = {
      '0 8 * * *': 'Daily at 08:00 AM PKT',
      '0 8 * * 1-5': 'Mon-Fri at 08:00 AM PKT',
      '0 9 * * 1': 'Weekly Mondays at 09:00 AM PKT',
    };

    const newTemplate: RecurringTemplate = {
      id: `REC-00${templates.length + 1}`,
      name: formData.name,
      cronExpression: formData.frequency,
      scheduleDescription: freqLabels[formData.frequency] || 'Custom Cron Schedule',
      origin: `${formData.originAddress}, ${formData.originCity}`,
      destination: `${formData.destAddress}, ${formData.destCity}`,
      vehicleCategory: formData.vehicleCategory,
      weightKg: parseFloat(formData.weightKg) || 1000,
      estFareMinor: 9500000,
      isActive: true,
    };

    setTemplates([newTemplate, ...templates]);
    setShowModal(false);
    setFormData({
      name: '',
      frequency: '0 8 * * *',
      originCity: 'Lahore',
      originAddress: '',
      destCity: 'Karachi',
      destAddress: '',
      vehicleCategory: 'SHEHZORE',
      weightKg: '2000',
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      {/* Header */}
      <div className="flex-between" style={{ flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Recurring Freight Schedules</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
            Automate recurring supply chain shipments on preset cron schedules
          </p>
        </div>
        <button onClick={() => setShowModal(true)} className="btn btn-primary">
          <span>+</span> New Recurring Schedule
        </button>
      </div>

      {/* Grid of Templates */}
      <div className="grid-cols-3">
        {templates.map((tpl) => (
          <div
            key={tpl.id}
            className="card"
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '1.25rem',
              borderTop: `4px solid ${tpl.isActive ? 'var(--brand-blue)' : 'var(--text-muted)'}`,
            }}
          >
            <div>
              <div className="flex-between" style={{ marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  {tpl.id}
                </span>
                <span
                  className={tpl.isActive ? 'badge badge-success' : 'badge badge-warning'}
                  style={{ fontSize: '0.7rem' }}
                >
                  {tpl.isActive ? 'ACTIVE' : 'PAUSED'}
                </span>
              </div>

              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.25rem' }}>
                {tpl.name}
              </h3>
              <div style={{ color: 'var(--brand-blue)', fontSize: '0.8rem', fontWeight: 600, marginBottom: '1rem' }}>
                🕒 {tpl.scheduleDescription}
              </div>

              <div
                style={{
                  background: 'rgba(255, 255, 255, 0.02)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '0.5rem',
                  padding: '0.75rem',
                  fontSize: '0.8rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.4rem',
                }}
              >
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>From:</span> <strong>{tpl.origin}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>To:</span> <strong>{tpl.destination}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.4rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.4rem' }}>
                  <span>{tpl.vehicleCategory} ({tpl.weightKg} kg)</span>
                  <strong>{formatPKR(tpl.estFareMinor)}</strong>
                </div>
              </div>
            </div>

            <div className="flex-between" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {tpl.lastTriggered ? `Last: ${tpl.lastTriggered}` : 'Not yet triggered'}
              </span>
              <button
                onClick={() => handleToggleStatus(tpl.id)}
                className="btn btn-secondary btn-sm"
              >
                {tpl.isActive ? 'Pause' : 'Activate'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="flex-between" style={{ marginBottom: '1.5rem' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Create Recurring Schedule</h2>
              <button onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', color: '#FFF', fontSize: '1.25rem', cursor: 'pointer' }}>✕</button>
            </div>

            <form onSubmit={handleCreateTemplate}>
              <div className="form-group">
                <label className="form-label">Template Name</label>
                <input
                  type="text"
                  required
                  className="form-input"
                  placeholder="e.g. Daily Rawalpindi-Lahore Distribution"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Recurrence Cadence</label>
                <select
                  className="form-select"
                  value={formData.frequency}
                  onChange={(e) => setFormData({ ...formData, frequency: e.target.value })}
                >
                  <option value="0 8 * * *">Daily at 08:00 AM (Asia/Karachi)</option>
                  <option value="0 8 * * 1-5">Monday to Friday at 08:00 AM</option>
                  <option value="0 9 * * 1">Weekly on Monday at 09:00 AM</option>
                </select>
              </div>

              <div className="grid-cols-2">
                <div className="form-group">
                  <label className="form-label">Origin City</label>
                  <select
                    className="form-select"
                    value={formData.originCity}
                    onChange={(e) => setFormData({ ...formData, originCity: e.target.value })}
                  >
                    <option value="Lahore">Lahore</option>
                    <option value="Karachi">Karachi</option>
                    <option value="Islamabad">Islamabad</option>
                    <option value="Faisalabad">Faisalabad</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Origin Facility</label>
                  <input
                    type="text"
                    required
                    className="form-input"
                    placeholder="Sundar Estate Depot 3"
                    value={formData.originAddress}
                    onChange={(e) => setFormData({ ...formData, originAddress: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid-cols-2">
                <div className="form-group">
                  <label className="form-label">Destination City</label>
                  <select
                    className="form-select"
                    value={formData.destCity}
                    onChange={(e) => setFormData({ ...formData, destCity: e.target.value })}
                  >
                    <option value="Karachi">Karachi</option>
                    <option value="Lahore">Lahore</option>
                    <option value="Islamabad">Islamabad</option>
                    <option value="Multan">Multan</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Destination Facility</label>
                  <input
                    type="text"
                    required
                    className="form-input"
                    placeholder="Korangi Sector 4"
                    value={formData.destAddress}
                    onChange={(e) => setFormData({ ...formData, destAddress: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid-cols-2">
                <div className="form-group">
                  <label className="form-label">Vehicle Category</label>
                  <select
                    className="form-select"
                    value={formData.vehicleCategory}
                    onChange={(e) => setFormData({ ...formData, vehicleCategory: e.target.value })}
                  >
                    <option value="SHEHZORE">Hyundai Shehzore (2.5T)</option>
                    <option value="MAZDA">Mazda Titan (7T)</option>
                    <option value="22-WHEELER">22-Wheeler (40T)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Cargo Weight (kg)</label>
                  <input
                    type="number"
                    required
                    className="form-input"
                    value={formData.weightKg}
                    onChange={(e) => setFormData({ ...formData, weightKg: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setShowModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Recurring Schedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
