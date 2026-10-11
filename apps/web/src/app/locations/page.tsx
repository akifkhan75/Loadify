'use client';

import React, { useState } from 'react';

interface SavedFacility {
  id: string;
  name: string;
  city: string;
  address: string;
  contactPerson: string;
  contactPhone: string;
  isPrimary?: boolean;
}

export default function LocationsPage() {
  const [showModal, setShowModal] = useState(false);
  const [locations, setLocations] = useState<SavedFacility[]>([
    {
      id: 'LOC-01',
      name: 'Main Central Distribution Hub',
      city: 'Lahore',
      address: 'Plot 18-B, Sundar Industrial Estate',
      contactPerson: 'Tariq Mehmood (Warehouse Mgr)',
      contactPhone: '+92 300 4891234',
      isPrimary: true,
    },
    {
      id: 'LOC-02',
      name: 'Port Qasim Consolidation Depot',
      city: 'Karachi',
      address: 'Berth 4 Access Road, Port Qasim Area',
      contactPerson: 'Farhan Zaidi (Logistics Lead)',
      contactPhone: '+92 333 2198765',
    },
    {
      id: 'LOC-03',
      name: 'Northern Gateway Warehouse',
      city: 'Islamabad',
      address: 'Sector I-9/3, Industrial Triangle',
      contactPerson: 'Malik Sohail',
      contactPhone: '+92 312 5566778',
    },
    {
      id: 'LOC-04',
      name: 'Textile Transit Facility',
      city: 'Faisalabad',
      address: 'Small Industries Estate, Sargodha Road',
      contactPerson: 'Kashif Nazir',
      contactPhone: '+92 345 8899001',
    },
  ]);

  const [formData, setFormData] = useState({
    name: '',
    city: 'Lahore',
    address: '',
    contactPerson: '',
    contactPhone: '',
  });

  const handleAddLocation = (e: React.FormEvent) => {
    e.preventDefault();
    const newLoc: SavedFacility = {
      id: `LOC-0${locations.length + 1}`,
      ...formData,
    };
    setLocations([...locations, newLoc]);
    setShowModal(false);
    setFormData({
      name: '',
      city: 'Lahore',
      address: '',
      contactPerson: '',
      contactPhone: '',
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      {/* Header */}
      <div className="flex-between" style={{ flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Saved Warehouses & Depots</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
            Frequent loading docks and distribution facilities for faster dispatch
          </p>
        </div>
        <button onClick={() => setShowModal(true)} className="btn btn-primary">
          <span>+</span> Add Facility
        </button>
      </div>

      {/* Facilities Grid */}
      <div className="grid-cols-2">
        {locations.map((loc) => (
          <div key={loc.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="flex-between">
              <div>
                <span className="badge badge-info" style={{ fontSize: '0.7rem', marginBottom: '0.35rem' }}>
                  {loc.city}
                </span>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 700 }}>{loc.name}</h3>
              </div>
              {loc.isPrimary && (
                <span className="badge badge-success" style={{ fontSize: '0.7rem' }}>
                  PRIMARY DEPOT
                </span>
              )}
            </div>

            <div
              style={{
                background: 'rgba(255, 255, 255, 0.02)',
                border: '1px solid var(--border-color)',
                borderRadius: '0.5rem',
                padding: '0.75rem',
                fontSize: '0.85rem',
              }}
            >
              <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>ADDRESS</div>
              <div style={{ fontWeight: 500, marginTop: '0.2rem' }}>{loc.address}</div>
            </div>

            <div className="flex-between" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              <div>👤 {loc.contactPerson}</div>
              <div>📞 {loc.contactPhone}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Add Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="flex-between" style={{ marginBottom: '1.5rem' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Add Saved Facility</h2>
              <button onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', color: '#FFF', fontSize: '1.25rem', cursor: 'pointer' }}>✕</button>
            </div>

            <form onSubmit={handleAddLocation}>
              <div className="form-group">
                <label className="form-label">Facility / Depot Name</label>
                <input
                  type="text"
                  required
                  className="form-input"
                  placeholder="e.g. Rawalpindi Distribution Center"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>

              <div className="grid-cols-2">
                <div className="form-group">
                  <label className="form-label">City</label>
                  <select
                    className="form-select"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  >
                    <option value="Lahore">Lahore</option>
                    <option value="Karachi">Karachi</option>
                    <option value="Islamabad">Islamabad</option>
                    <option value="Faisalabad">Faisalabad</option>
                    <option value="Multan">Multan</option>
                    <option value="Rawalpindi">Rawalpindi</option>
                    <option value="Peshawar">Peshawar</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Street / Industrial Estate</label>
                  <input
                    type="text"
                    required
                    className="form-input"
                    placeholder="Sector 3, Plot 22"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid-cols-2">
                <div className="form-group">
                  <label className="form-label">On-Site Contact Person</label>
                  <input
                    type="text"
                    required
                    className="form-input"
                    placeholder="e.g. Asim Raza"
                    value={formData.contactPerson}
                    onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Phone (+92)</label>
                  <input
                    type="text"
                    required
                    className="form-input"
                    placeholder="+92 300 1234567"
                    value={formData.contactPhone}
                    onChange={(e) => setFormData({ ...formData, contactPhone: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setShowModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Facility
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
