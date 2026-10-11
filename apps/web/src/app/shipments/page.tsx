'use client';

import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { formatPKR, formatPKDate } from '../../lib/api';

interface ShipmentItem {
  id: string;
  createdAt: string;
  pickupAddress: string;
  pickupCity: string;
  dropoffAddress: string;
  dropoffCity: string;
  cargoDescription: string;
  weightKg: number;
  vehicleCategory: string;
  fareMinor: number;
  status: string;
  otp?: string;
  driverName?: string;
  driverPhone?: string;
}

export default function ShipmentsPage() {
  const { activeOrg } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [cityFilter, setCityFilter] = useState('ALL');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedShipment, setSelectedShipment] = useState<ShipmentItem | null>(null);

  // Form State for New Shipment
  const [formData, setFormData] = useState({
    pickupAddress: '',
    pickupCity: 'Lahore',
    dropoffAddress: '',
    dropoffCity: 'Karachi',
    cargoDescription: '',
    weightKg: '1500',
    vehicleCategory: 'SHEHZORE',
    instructions: '',
  });
  const [estimatedFare, setEstimatedFare] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Initial Shipments List
  const [shipments, setShipments] = useState<ShipmentItem[]>([
    {
      id: 'SHP-PK-9001',
      createdAt: '2026-10-12T04:30:00Z',
      pickupAddress: 'Sundar Industrial Estate, Gate 3',
      pickupCity: 'Lahore',
      dropoffAddress: 'SITE Area, Manghopir Road',
      dropoffCity: 'Karachi',
      cargoDescription: 'Packaging Materials & Cartons',
      weightKg: 2400,
      vehicleCategory: 'SHEHZORE',
      fareMinor: 14500000,
      status: 'IN_TRANSIT',
      otp: '6219',
      driverName: 'Muhammad Tariq',
      driverPhone: '+92 300 4589211',
    },
    {
      id: 'SHP-PK-9002',
      createdAt: '2026-10-12T02:15:00Z',
      pickupAddress: 'I-9/2 Industrial Area',
      pickupCity: 'Islamabad',
      dropoffAddress: 'Kot Lakhpat Industrial Estate',
      dropoffCity: 'Lahore',
      cargoDescription: 'Electric Cables & Hardware',
      weightKg: 4500,
      vehicleCategory: 'MAZDA',
      fareMinor: 8500000,
      status: 'CONFIRMED',
      otp: '3188',
      driverName: 'Zahid Iqbal',
      driverPhone: '+92 321 8765432',
    },
    {
      id: 'SHP-PK-9003',
      createdAt: '2026-10-11T16:00:00Z',
      pickupAddress: 'Small Industries Estate',
      pickupCity: 'Faisalabad',
      dropoffAddress: 'Dry Port Multan',
      dropoffCity: 'Multan',
      cargoDescription: 'Grey Cloth Bales',
      weightKg: 18000,
      vehicleCategory: '22-WHEELER',
      fareMinor: 16500000,
      status: 'DELIVERED',
      driverName: 'Rashid Khan',
      driverPhone: '+92 333 1245789',
    },
    {
      id: 'SHP-PK-9004',
      createdAt: '2026-10-11T09:40:00Z',
      pickupAddress: 'Hub Chowki Industrial Zone',
      pickupCity: 'Hub',
      dropoffAddress: 'Korangi Creek Industrial Park',
      dropoffCity: 'Karachi',
      cargoDescription: 'Chemical Lubricants',
      weightKg: 950,
      vehicleCategory: 'SUZUKI_RAVI',
      fareMinor: 3800000,
      status: 'QUOTING',
    },
  ]);

  // Recalculate Fare Estimate
  const calculateEstimate = (weight: number, vehicle: string, origin: string, dest: string) => {
    let base = 2500000;
    if (origin !== dest) base = 9000000;
    if (vehicle === 'MAZDA') base *= 1.6;
    if (vehicle === '22-WHEELER') base *= 2.8;
    const weightFactor = (weight / 1000) * 350000;
    return Math.round(base + weightFactor);
  };

  const handleInputChange = (field: string, value: string) => {
    const updated = { ...formData, [field]: value };
    setFormData(updated);
    const est = calculateEstimate(
      parseFloat(updated.weightKg) || 1000,
      updated.vehicleCategory,
      updated.pickupCity,
      updated.dropoffCity
    );
    setEstimatedFare(est);
  };

  const handleCreateShipment = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    const est = calculateEstimate(
      parseFloat(formData.weightKg) || 1000,
      formData.vehicleCategory,
      formData.pickupCity,
      formData.dropoffCity
    );

    const newShipment: ShipmentItem = {
      id: `SHP-PK-${Math.floor(1000 + Math.random() * 9000)}`,
      createdAt: new Date().toISOString(),
      pickupAddress: formData.pickupAddress,
      pickupCity: formData.pickupCity,
      dropoffAddress: formData.dropoffAddress,
      dropoffCity: formData.dropoffCity,
      cargoDescription: formData.cargoDescription,
      weightKg: parseFloat(formData.weightKg) || 1000,
      vehicleCategory: formData.vehicleCategory,
      fareMinor: est,
      status: 'QUOTING',
    };

    setTimeout(() => {
      setShipments([newShipment, ...shipments]);
      setIsSubmitting(false);
      setShowCreateModal(false);
      setFormData({
        pickupAddress: '',
        pickupCity: 'Lahore',
        dropoffAddress: '',
        dropoffCity: 'Karachi',
        cargoDescription: '',
        weightKg: '1500',
        vehicleCategory: 'SHEHZORE',
        instructions: '',
      });
      setEstimatedFare(null);
    }, 400);
  };

  const filteredShipments = shipments.filter((s) => {
    const matchSearch =
      s.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.cargoDescription.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.pickupCity.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.dropoffCity.toLowerCase().includes(searchTerm.toLowerCase());
    const matchStatus = statusFilter === 'ALL' || s.status === statusFilter;
    const matchCity =
      cityFilter === 'ALL' || s.pickupCity === cityFilter || s.dropoffCity === cityFilter;
    return matchSearch && matchStatus && matchCity;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'DELIVERED':
        return <span className="badge badge-success">Delivered</span>;
      case 'IN_TRANSIT':
        return <span className="badge badge-info">In Transit</span>;
      case 'CONFIRMED':
        return <span className="badge badge-info">Confirmed</span>;
      case 'QUOTING':
        return <span className="badge badge-warning">Quoting</span>;
      default:
        return <span className="badge badge-info">{status}</span>;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Header */}
      <div className="flex-between" style={{ flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Commercial Shipments</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
            Book, monitor, and dispatch verified freight across Pakistan
          </p>
        </div>
        <button onClick={() => setShowCreateModal(true)} className="btn btn-primary">
          <span>+</span> Book Commercial Truck
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div
        className="card"
        style={{
          display: 'flex',
          gap: '1rem',
          alignItems: 'center',
          flexWrap: 'wrap',
          padding: '1rem 1.25rem',
        }}
      >
        <div style={{ flex: 1, minWidth: '240px' }}>
          <input
            type="text"
            className="form-input"
            placeholder="🔍 Search by Shipment ID, cargo, or city..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <select
            className="form-select"
            style={{ width: 'auto' }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="ALL">All Statuses</option>
            <option value="QUOTING">Quoting</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="IN_TRANSIT">In Transit</option>
            <option value="DELIVERED">Delivered</option>
          </select>

          <select
            className="form-select"
            style={{ width: 'auto' }}
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
          >
            <option value="ALL">All Hubs</option>
            <option value="Lahore">Lahore</option>
            <option value="Karachi">Karachi</option>
            <option value="Islamabad">Islamabad</option>
            <option value="Faisalabad">Faisalabad</option>
            <option value="Multan">Multan</option>
          </select>
        </div>
      </div>

      {/* Shipments Table */}
      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Created (PKT)</th>
              <th>Route</th>
              <th>Vehicle Class</th>
              <th>Cargo & Weight</th>
              <th>Estimated Fare</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredShipments.map((s) => (
              <tr key={s.id}>
                <td style={{ fontWeight: 800, color: '#FFFFFF' }}>{s.id}</td>
                <td style={{ color: 'var(--text-muted)' }}>{formatPKDate(s.createdAt)}</td>
                <td>
                  <div><strong>{s.pickupCity}</strong> ({s.pickupAddress.slice(0, 20)}...)</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>➔ {s.dropoffCity}</div>
                </td>
                <td>
                  <span className="badge badge-info" style={{ fontSize: '0.7rem' }}>
                    {s.vehicleCategory}
                  </span>
                </td>
                <td>
                  <div>{s.cargoDescription}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    {s.weightKg.toLocaleString()} kg
                  </div>
                </td>
                <td style={{ fontWeight: 700 }}>{formatPKR(s.fareMinor)}</td>
                <td>{getStatusBadge(s.status)}</td>
                <td>
                  <button
                    onClick={() => setSelectedShipment(s)}
                    className="btn btn-secondary btn-sm"
                  >
                    View Details
                  </button>
                </td>
              </tr>
            ))}
            {filteredShipments.length === 0 && (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                  No shipments match your search criteria.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Create Shipment Modal */}
      {showCreateModal && (
        <div className="modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="flex-between" style={{ marginBottom: '1.5rem' }}>
              <div>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Book Commercial Freight</h2>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Organization: {activeOrg?.name}
                </p>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                style={{ background: 'none', border: 'none', color: '#FFF', fontSize: '1.25rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateShipment}>
              <div className="grid-cols-2">
                <div className="form-group">
                  <label className="form-label">Pickup City</label>
                  <select
                    className="form-select"
                    value={formData.pickupCity}
                    onChange={(e) => handleInputChange('pickupCity', e.target.value)}
                  >
                    <option value="Lahore">Lahore</option>
                    <option value="Karachi">Karachi</option>
                    <option value="Islamabad">Islamabad</option>
                    <option value="Faisalabad">Faisalabad</option>
                    <option value="Multan">Multan</option>
                    <option value="Peshawar">Peshawar</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Pickup Address / Facility</label>
                  <input
                    type="text"
                    required
                    className="form-input"
                    placeholder="e.g. Sundar Industrial Estate, Plot 14"
                    value={formData.pickupAddress}
                    onChange={(e) => handleInputChange('pickupAddress', e.target.value)}
                  />
                </div>
              </div>

              <div className="grid-cols-2">
                <div className="form-group">
                  <label className="form-label">Dropoff City</label>
                  <select
                    className="form-select"
                    value={formData.dropoffCity}
                    onChange={(e) => handleInputChange('dropoffCity', e.target.value)}
                  >
                    <option value="Karachi">Karachi</option>
                    <option value="Lahore">Lahore</option>
                    <option value="Islamabad">Islamabad</option>
                    <option value="Faisalabad">Faisalabad</option>
                    <option value="Multan">Multan</option>
                    <option value="Rawalpindi">Rawalpindi</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Dropoff Address / Consignee</label>
                  <input
                    type="text"
                    required
                    className="form-input"
                    placeholder="e.g. Port Qasim Gate 2, Karachi"
                    value={formData.dropoffAddress}
                    onChange={(e) => handleInputChange('dropoffAddress', e.target.value)}
                  />
                </div>
              </div>

              <div className="grid-cols-2">
                <div className="form-group">
                  <label className="form-label">Vehicle Category Required</label>
                  <select
                    className="form-select"
                    value={formData.vehicleCategory}
                    onChange={(e) => handleInputChange('vehicleCategory', e.target.value)}
                  >
                    <option value="SUZUKI_RAVI">Suzuki Ravi (Payload 800 kg)</option>
                    <option value="SHEHZORE">Hyundai Shehzore (Payload 2,500 kg)</option>
                    <option value="MAZDA">Mazda Titan (Payload 7,000 kg)</option>
                    <option value="BEDFORD">Bedford Truck (Payload 15,000 kg)</option>
                    <option value="22-WHEELER">22-Wheeler Trailer (Payload 40,000 kg)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Total Cargo Weight (kg)</label>
                  <input
                    type="number"
                    required
                    min="50"
                    max="50000"
                    className="form-input"
                    value={formData.weightKg}
                    onChange={(e) => handleInputChange('weightKg', e.target.value)}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Cargo Description & Special Handling</label>
                <input
                  type="text"
                  required
                  className="form-input"
                  placeholder="e.g. Pharmaceutical boxes, keep upright, dry freight"
                  value={formData.cargoDescription}
                  onChange={(e) => handleInputChange('cargoDescription', e.target.value)}
                />
              </div>

              {/* Instant Quote Box */}
              <div
                style={{
                  background: 'rgba(18, 109, 229, 0.08)',
                  border: '1px solid var(--brand-blue)',
                  borderRadius: '0.75rem',
                  padding: '1rem',
                  marginBottom: '1.5rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Estimated Rate Quote</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#FFFFFF' }}>
                    {formatPKR(
                      estimatedFare ||
                        calculateEstimate(
                          parseFloat(formData.weightKg) || 1000,
                          formData.vehicleCategory,
                          formData.pickupCity,
                          formData.dropoffCity
                        )
                    )}
                  </div>
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--status-success)', textAlign: 'right' }}>
                  ✓ Guaranteed fuel surcharge rate<br />
                  ✓ NTN Tax invoice included
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" disabled={isSubmitting} className="btn btn-primary">
                  {isSubmitting ? 'Requesting Trucks...' : 'Confirm & Request Driver'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Shipment Details Modal */}
      {selectedShipment && (
        <div className="modal-overlay" onClick={() => setSelectedShipment(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="flex-between" style={{ marginBottom: '1.5rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <h2 style={{ fontSize: '1.35rem', fontWeight: 800 }}>{selectedShipment.id}</h2>
                  {getStatusBadge(selectedShipment.status)}
                </div>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Created on {formatPKDate(selectedShipment.createdAt)}
                </p>
              </div>
              <button
                onClick={() => setSelectedShipment(null)}
                style={{ background: 'none', border: 'none', color: '#FFF', fontSize: '1.25rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            {/* OTP Alert */}
            {selectedShipment.otp && (
              <div
                style={{
                  background: 'rgba(16, 185, 129, 0.12)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  borderRadius: '0.75rem',
                  padding: '1rem',
                  marginBottom: '1.5rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--status-success)', fontWeight: 600 }}>
                    RECIPIENT DELIVERY OTP
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    Share with consignee; required by driver to complete dropoff
                  </div>
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#FFFFFF', letterSpacing: '0.15em' }}>
                  {selectedShipment.otp}
                </div>
              </div>
            )}

            {/* Route Details */}
            <div
              style={{
                background: 'rgba(255, 255, 255, 0.02)',
                border: '1px solid var(--border-color)',
                borderRadius: '0.75rem',
                padding: '1rem',
                marginBottom: '1rem',
              }}
            >
              <div style={{ marginBottom: '0.75rem' }}>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>PICKUP LOCATION</span>
                <div style={{ fontWeight: 600 }}>
                  {selectedShipment.pickupCity}: {selectedShipment.pickupAddress}
                </div>
              </div>
              <div>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>DROPOFF LOCATION</span>
                <div style={{ fontWeight: 600 }}>
                  {selectedShipment.dropoffCity}: {selectedShipment.dropoffAddress}
                </div>
              </div>
            </div>

            {/* Cargo & Driver */}
            <div className="grid-cols-2" style={{ marginBottom: '1.5rem' }}>
              <div
                style={{
                  background: 'rgba(255, 255, 255, 0.02)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '0.75rem',
                  padding: '1rem',
                }}
              >
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>CARGO & VEHICLE</div>
                <div style={{ fontWeight: 600, marginTop: '0.25rem' }}>{selectedShipment.cargoDescription}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  {selectedShipment.weightKg} kg • {selectedShipment.vehicleCategory}
                </div>
              </div>

              <div
                style={{
                  background: 'rgba(255, 255, 255, 0.02)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '0.75rem',
                  padding: '1rem',
                }}
              >
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>ASSIGNED TRANSPORTER</div>
                <div style={{ fontWeight: 600, marginTop: '0.25rem' }}>
                  {selectedShipment.driverName || 'Dispatching Driver...'}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  {selectedShipment.driverPhone || 'Radar scanning in sector'}
                </div>
              </div>
            </div>

            {/* Commercial Terms */}
            <div className="flex-between" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '1rem' }}>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Commercial Fare</div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>
                  {formatPKR(selectedShipment.fareMinor)}
                </div>
              </div>
              <button onClick={() => setSelectedShipment(null)} className="btn btn-secondary">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
