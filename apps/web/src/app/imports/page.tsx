'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { ApiImportBatch, ApiImportResult } from '@loadify/types';
import { useAuth } from '../../context/AuthContext';
import { apiClient, formatPKDate } from '../../lib/api';
import { errorMessage } from '../../lib/errors';
import {
  CsvValidationError,
  MAX_IMPORT_ROWS,
  ParsedShipmentRow,
  generateSampleCsv,
  parseShipmentsCsv,
  toImportRows,
} from '../../lib/csv-parser';

type History =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; batches: ApiImportBatch[] };

const MAX_SHOWN_ERRORS = 20;

export default function BulkImportPage() {
  const { activeOrg } = useAuth();
  const orgId = activeOrg?.id;

  const [file, setFile] = useState<File | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedShipmentRow[]>([]);
  const [errors, setErrors] = useState<CsvValidationError[]>([]);
  const [isParsed, setIsParsed] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [result, setResult] = useState<{ created: number; failed: string[] } | null>(null);
  const [history, setHistory] = useState<History>({ kind: 'idle' });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!orgId) return;
    let cancelled = false;
    setHistory({ kind: 'loading' });
    apiClient
      .getBusinessImports(orgId)
      .then((batches) => {
        if (!cancelled) setHistory({ kind: 'ready', batches });
      })
      .catch((err) => {
        if (!cancelled) setHistory({ kind: 'error', message: errorMessage(err, 'Could not load import history') });
      });
    return () => {
      cancelled = true;
    };
  }, [orgId, reloadKey]);

  const handleDownloadTemplate = () => {
    const blob = new Blob([generateSampleCsv()], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'loadify_bulk_shipment_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setFile(selected);
    setIsParsed(false);
    setParsedRows([]);
    setErrors([]);
    setResult(null);
    setUploadError(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const parsed = parseShipmentsCsv(String(event.target?.result ?? ''));
      setParsedRows(parsed.validRows);
      setErrors(parsed.errors);
      setIsParsed(true);
    };
    reader.readAsText(selected);
  };

  const handleSubmitBatch = async () => {
    if (!orgId || parsedRows.length === 0 || isUploading) return;
    setIsUploading(true);
    setUploadError(null);
    try {
      const res: ApiImportResult = await apiClient.uploadBusinessCsv(orgId, toImportRows(parsedRows));
      setResult({
        created: res.successfulRows,
        // The server numbers rows by position in what we sent; map back to the CSV line numbers.
        failed: res.failures.map((f) => `Row ${parsedRows[f.rowIndex]?.rowNumber ?? f.rowIndex + 2}: ${f.message}`),
      });
      setFile(null);
      setIsParsed(false);
      setParsedRows([]);
      setErrors([]);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setUploadError(errorMessage(err, 'The upload failed'));
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <div className="flex-between" style={{ flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Bulk CSV Shipments</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
            Create many draft shipments from one spreadsheet (up to {MAX_IMPORT_ROWS.toLocaleString('en-US')} rows)
          </p>
        </div>
        <button onClick={handleDownloadTemplate} className="btn btn-secondary">
          <span>📥</span> Download Sample CSV Template
        </button>
      </div>

      {!orgId && (
        <div className="card" data-testid="no-org" style={{ color: 'var(--text-secondary)' }}>
          You are not a member of any organization yet.
        </div>
      )}

      {result && (
        <div className="card" role="status" data-testid="import-result" style={{ borderColor: 'var(--status-success)' }}>
          <div style={{ fontWeight: 700 }}>
            {result.created} draft shipment{result.created === 1 ? '' : 's'} created
            {result.failed.length > 0 ? `, ${result.failed.length} row${result.failed.length === 1 ? '' : 's'} failed` : ''}.
          </div>
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginTop: '0.25rem' }}>
            Imported shipments are drafts: they are not quoted, confirmed or offered to drivers yet.{' '}
            <Link href="/shipments" style={{ color: 'var(--brand-blue)' }}>View shipments</Link>
          </div>
          {result.failed.length > 0 && (
            <ul data-testid="server-failures" style={{ margin: '0.75rem 0 0 1.25rem', fontSize: '0.8rem' }}>
              {result.failed.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {uploadError && (
        <div className="card" role="alert" data-testid="upload-error" style={{ borderColor: 'var(--status-danger, #ef4444)' }}>
          {uploadError}
        </div>
      )}

      {orgId && (
        <div className="card">
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.5rem' }}>Upload a CSV</h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginBottom: '1rem' }}>
            Required columns: Pickup Address, Pickup Latitude, Pickup Longitude, Dropoff Address, Dropoff Latitude,
            Dropoff Longitude, Weight (kg). Optional: Cargo Description. Other columns are ignored.
          </p>
          <input type="file" accept=".csv,text/csv" onChange={handleFileChange} data-testid="csv-input" />

          {file && !isParsed && (
            <div data-testid="parsing" style={{ marginTop: '1rem', color: 'var(--text-muted)' }}>Reading file…</div>
          )}

          {file && isParsed && (
            <div style={{ marginTop: '1rem', display: 'flex', gap: '1.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <span data-testid="valid-count">{parsedRows.length} valid row{parsedRows.length === 1 ? '' : 's'}</span>
              {errors.length > 0 && <span data-testid="issue-count" style={{ color: 'var(--status-warning, #f59e0b)' }}>{errors.length} issue{errors.length === 1 ? '' : 's'}</span>}
              <button
                onClick={handleSubmitBatch}
                disabled={parsedRows.length === 0 || isUploading}
                className="btn btn-primary"
                data-testid="submit-batch"
              >
                {isUploading ? 'Creating shipments…' : `Create ${parsedRows.length} draft shipment${parsedRows.length === 1 ? '' : 's'}`}
              </button>
            </div>
          )}

          {errors.length > 0 && (
            <div data-testid="csv-errors" style={{ marginTop: '1rem', fontSize: '0.8rem' }}>
              Rows with problems are skipped:
              <ul style={{ margin: '0.5rem 0 0 1.25rem' }}>
                {errors.slice(0, MAX_SHOWN_ERRORS).map((err, idx) => (
                  <li key={idx}>
                    Row {err.rowNumber}{err.column ? ` · ${err.column}` : ''}: {err.message}
                  </li>
                ))}
              </ul>
              {errors.length > MAX_SHOWN_ERRORS && <div>…and {errors.length - MAX_SHOWN_ERRORS} more.</div>}
            </div>
          )}

          {parsedRows.length > 0 && (
            <div className="table-container" style={{ marginTop: '1rem' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Row</th>
                    <th>Pickup</th>
                    <th>Dropoff</th>
                    <th>Weight</th>
                    <th>Cargo</th>
                  </tr>
                </thead>
                <tbody>
                  {parsedRows.slice(0, 5).map((row) => (
                    <tr key={row.rowNumber} data-testid="preview-row">
                      <td>#{row.rowNumber}</td>
                      <td>{row.pickupAddress}</td>
                      <td>{row.dropoffAddress}</td>
                      <td>{row.cargoWeightKg} kg</td>
                      <td>{row.cargoDescription || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {parsedRows.length > 5 && <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Showing 5 of {parsedRows.length} rows.</div>}
            </div>
          )}
        </div>
      )}

      {orgId && (
        <div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '1rem' }}>Import history</h2>

          {history.kind === 'loading' && (
            <div className="card" data-testid="history-loading" aria-busy="true" style={{ color: 'var(--text-muted)' }}>
              Loading…
            </div>
          )}
          {history.kind === 'error' && (
            <div className="card" role="alert" data-testid="history-error">
              <div style={{ marginBottom: '0.75rem' }}>{history.message}</div>
              <button className="btn btn-secondary" onClick={() => setReloadKey((k) => k + 1)}>
                Retry
              </button>
            </div>
          )}
          {history.kind === 'ready' &&
            (history.batches.length === 0 ? (
              <div className="card" data-testid="no-history" style={{ color: 'var(--text-muted)' }}>
                No imports yet.
              </div>
            ) : (
              <div className="table-container">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Batch</th>
                      <th>Uploaded (PKT)</th>
                      <th>Rows</th>
                      <th>Created</th>
                      <th>Failed</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.batches.map((b) => (
                      <tr key={b.id} data-testid="batch-row">
                        <td style={{ fontWeight: 700, color: '#FFFFFF' }}>{b.id.slice(0, 8).toUpperCase()}</td>
                        <td style={{ color: 'var(--text-muted)' }}>{formatPKDate(b.createdAt)}</td>
                        <td>{b.totalRows}</td>
                        <td style={{ color: 'var(--status-success)', fontWeight: 600 }}>{b.successfulRows}</td>
                        <td style={{ color: b.failedRows > 0 ? 'var(--status-danger)' : 'var(--text-muted)' }}>{b.failedRows}</td>
                        <td>
                          <span className={b.failedRows > 0 ? 'badge badge-warning' : 'badge badge-success'} style={{ fontSize: '0.7rem' }}>
                            {b.failedRows > 0 && b.successfulRows > 0 ? 'PARTIAL' : b.failedRows > 0 ? 'FAILED' : b.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
