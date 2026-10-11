'use client';

import React, { useState } from 'react';
import {
  parseShipmentsCsv,
  generateSampleCsv,
  ParsedShipmentRow,
  CsvValidationError,
} from '../../lib/csv-parser';
import { formatPKDate } from '../../lib/api';

interface BatchHistoryItem {
  id: string;
  uploadedAt: string;
  filename: string;
  totalRows: number;
  successRows: number;
  failedRows: number;
  status: 'COMPLETED' | 'PARTIAL' | 'FAILED';
}

export default function BulkImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedShipmentRow[]>([]);
  const [errors, setErrors] = useState<CsvValidationError[]>([]);
  const [totalRows, setTotalRows] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  // Past batch history
  const [batches, setBatches] = useState<BatchHistoryItem[]>([
    {
      id: 'BATCH-2026-004',
      uploadedAt: '2026-10-11T16:20:00Z',
      filename: 'weekly_fmcg_lahore_karachi.csv',
      totalRows: 18,
      successRows: 18,
      failedRows: 0,
      status: 'COMPLETED',
    },
    {
      id: 'BATCH-2026-003',
      uploadedAt: '2026-10-09T10:15:00Z',
      filename: 'textile_export_sundar.csv',
      totalRows: 12,
      successRows: 11,
      failedRows: 1,
      status: 'PARTIAL',
    },
    {
      id: 'BATCH-2026-002',
      uploadedAt: '2026-10-07T14:00:00Z',
      filename: 'cement_consignments_hub.csv',
      totalRows: 25,
      successRows: 25,
      failedRows: 0,
      status: 'COMPLETED',
    },
  ]);

  const handleDownloadTemplate = () => {
    const csvContent = generateSampleCsv();
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'loadify_bulk_shipment_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setFile(selected);
    setUploadSuccess(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      const res = parseShipmentsCsv(text);
      setParsedRows(res.validRows);
      setErrors(res.errors);
      setTotalRows(res.totalRows);
    };
    reader.readAsText(selected);
  };

  const handleSubmitBatch = () => {
    if (parsedRows.length === 0) return;
    setIsUploading(true);

    setTimeout(() => {
      const newBatch: BatchHistoryItem = {
        id: `BATCH-2026-${Math.floor(100 + Math.random() * 900)}`,
        uploadedAt: new Date().toISOString(),
        filename: file?.name || 'batch_upload.csv',
        totalRows: totalRows,
        successRows: parsedRows.length,
        failedRows: errors.length,
        status: errors.length === 0 ? 'COMPLETED' : 'PARTIAL',
      };

      setBatches([newBatch, ...batches]);
      setIsUploading(false);
      setUploadSuccess(
        `Successfully dispatched batch of ${parsedRows.length} shipments to carrier matching radar!`
      );
      setFile(null);
      setParsedRows([]);
      setErrors([]);
      setTotalRows(0);
    }, 800);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      {/* Header */}
      <div className="flex-between" style={{ flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Bulk CSV Shipments & Batch Dispatch</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
            Schedule and dispatch dozens of commercial truck deliveries in a single spreadsheet
          </p>
        </div>
        <button onClick={handleDownloadTemplate} className="btn btn-secondary">
          <span>📥</span> Download Sample CSV Template
        </button>
      </div>

      {/* Success Notification */}
      {uploadSuccess && (
        <div
          className="card"
          style={{
            background: 'var(--status-success-bg)',
            borderColor: 'var(--status-success)',
            color: 'var(--status-success)',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
          }}
        >
          <span>✓</span>
          <span>{uploadSuccess}</span>
        </div>
      )}

      {/* Upload Box */}
      <div
        className="card"
        style={{
          border: '2px dashed var(--border-color)',
          textAlign: 'center',
          padding: '3rem 2rem',
          background: 'rgba(17, 26, 46, 0.4)',
        }}
      >
        <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>📄</div>
        <h3 style={{ fontSize: '1.25rem', marginBottom: '0.5rem' }}>
          Select or Drop Shipment CSV
        </h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1.5rem' }}>
          File must be encoded in UTF-8 format with Pickup City, Dropoff City, Weight (kg), and Cargo Description
        </p>

        <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
          <span>Choose CSV File</span>
          <input
            type="file"
            accept=".csv,text/csv"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
        </label>

        {file && (
          <div style={{ marginTop: '1rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            Selected: <strong style={{ color: '#FFFFFF' }}>{file.name}</strong> ({(file.size / 1024).toFixed(1)} KB)
          </div>
        )}
      </div>

      {/* Validation Feedback & Preview */}
      {totalRows > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Summary Strip */}
          <div
            className="card"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '1rem',
            }}
          >
            <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'center' }}>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>TOTAL ROWS</span>
                <div style={{ fontSize: '1.25rem', fontWeight: 800 }}>{totalRows}</div>
              </div>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--status-success)' }}>VALID ROWS</span>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--status-success)' }}>
                  {parsedRows.length}
                </div>
              </div>
              {errors.length > 0 && (
                <div>
                  <span style={{ fontSize: '0.75rem', color: 'var(--status-danger)' }}>INVALID ROWS</span>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--status-danger)' }}>
                    {errors.length}
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={handleSubmitBatch}
              disabled={parsedRows.length === 0 || isUploading}
              className="btn btn-primary"
            >
              {isUploading ? 'Validating & Dispatching...' : `Dispatch ${parsedRows.length} Shipments`}
            </button>
          </div>

          {/* Errors List */}
          {errors.length > 0 && (
            <div
              className="card"
              style={{
                background: 'var(--status-danger-bg)',
                borderColor: 'var(--status-danger)',
              }}
            >
              <h4 style={{ color: 'var(--status-danger)', marginBottom: '0.5rem', fontSize: '0.95rem' }}>
                ⚠️ Found {errors.length} row issues (these rows will be skipped):
              </h4>
              <ul style={{ paddingLeft: '1.25rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                {errors.map((err, idx) => (
                  <li key={idx} style={{ marginBottom: '0.25rem' }}>
                    <strong>Row {err.rowNumber}</strong> ({err.column || 'General'}): {err.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Preview Table */}
          {parsedRows.length > 0 && (
            <div>
              <h3 style={{ fontSize: '1.1rem', marginBottom: '0.75rem' }}>Batch Preview (First 5 Rows)</h3>
              <div className="table-container">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Pickup</th>
                      <th>Dropoff</th>
                      <th>Weight</th>
                      <th>Cargo</th>
                      <th>Truck Class</th>
                      <th>Recipient Phone</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedRows.slice(0, 5).map((row) => (
                      <tr key={row.rowNumber}>
                        <td>#{row.rowNumber}</td>
                        <td>{row.pickupCity}: {row.pickupAddress}</td>
                        <td>{row.dropoffCity}: {row.dropoffAddress}</td>
                        <td>{row.cargoWeightKg} kg</td>
                        <td>{row.cargoDescription}</td>
                        <td>
                          <span className="badge badge-info" style={{ fontSize: '0.7rem' }}>
                            {row.vehicleCategory}
                          </span>
                        </td>
                        <td style={{ color: 'var(--text-muted)' }}>{row.recipientPhone || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Upload Batch History */}
      <div>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '1rem' }}>Previous Import Batches</h2>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>Batch ID</th>
                <th>Uploaded At (PKT)</th>
                <th>Filename</th>
                <th>Total Rows</th>
                <th>Dispatched</th>
                <th>Failed</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {batches.map((b) => (
                <tr key={b.id}>
                  <td style={{ fontWeight: 800, color: '#FFFFFF' }}>{b.id}</td>
                  <td style={{ color: 'var(--text-muted)' }}>{formatPKDate(b.uploadedAt)}</td>
                  <td>{b.filename}</td>
                  <td>{b.totalRows}</td>
                  <td style={{ color: 'var(--status-success)', fontWeight: 600 }}>{b.successRows}</td>
                  <td style={{ color: b.failedRows > 0 ? 'var(--status-danger)' : 'var(--text-muted)' }}>
                    {b.failedRows}
                  </td>
                  <td>
                    {b.status === 'COMPLETED' ? (
                      <span className="badge badge-success">Completed</span>
                    ) : b.status === 'PARTIAL' ? (
                      <span className="badge badge-warning">Partial</span>
                    ) : (
                      <span className="badge badge-danger">Failed</span>
                    )}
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
