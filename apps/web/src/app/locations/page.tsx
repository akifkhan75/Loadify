'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { ApiSavedLocation } from '@loadify/types';
import { apiClient } from '../../lib/api';
import { errorMessage } from '../../lib/errors';
import { emptyLocationDraft, validateLocationDraft } from '../../lib/location-form';

type LoadState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; rows: ApiSavedLocation[] };

export default function LocationsPage() {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [draft, setDraft] = useState(emptyLocationDraft());
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    setState({ kind: 'loading' });
    return apiClient
      .getSavedLocations()
      .then((rows) => setState({ kind: 'ready', rows }))
      .catch((err) => setState({ kind: 'error', message: errorMessage(err, 'Could not load saved locations') }));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = validateLocationDraft(draft);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    setFormError(null);
    setBusy('add');
    try {
      await apiClient.saveLocation(result.payload);
      setDraft(emptyLocationDraft());
      await load();
    } catch (err) {
      setFormError(errorMessage(err, 'Could not save this location'));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (id: string) => {
    setBusy(id);
    try {
      await apiClient.deleteSavedLocation(id);
      await load();
    } catch (err) {
      setFormError(errorMessage(err, 'Could not delete this location'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 800 }}>Saved Locations</h1>
        <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>Places you ship from or to often (your own list)</p>
      </div>

      <form className="card" onSubmit={add} aria-label="Add a location" style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <input aria-label="Name" className="input" placeholder="Name (e.g. Main warehouse)" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        <input aria-label="Latitude" className="input" inputMode="decimal" placeholder="Latitude" value={draft.lat} onChange={(e) => setDraft({ ...draft, lat: e.target.value })} />
        <input aria-label="Longitude" className="input" inputMode="decimal" placeholder="Longitude" value={draft.lng} onChange={(e) => setDraft({ ...draft, lng: e.target.value })} />
        <input aria-label="Address" className="input" placeholder="Address (optional)" value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} style={{ flex: 1, minWidth: 200 }} />
        <button className="btn btn-primary" type="submit" disabled={busy === 'add'}>{busy === 'add' ? 'Saving…' : 'Add location'}</button>
        {formError && <div role="alert" data-testid="location-form-error" style={{ color: 'var(--status-danger, #ef4444)', width: '100%' }}>{formError}</div>}
      </form>

      {state.kind === 'loading' && <div className="card" data-testid="locations-loading" aria-busy="true" style={{ color: 'var(--text-muted)' }}>Loading locations…</div>}

      {state.kind === 'error' && (
        <div className="card" role="alert" data-testid="locations-error" style={{ borderColor: 'var(--status-danger, #ef4444)' }}>
          <div style={{ marginBottom: '0.75rem' }}>{state.message}</div>
          <button className="btn btn-secondary" onClick={load}>Retry</button>
        </div>
      )}

      {state.kind === 'ready' && state.rows.length === 0 && (
        <div className="card" data-testid="locations-empty" style={{ color: 'var(--text-muted)' }}>No saved locations yet. Add your first place above.</div>
      )}

      {state.kind === 'ready' && state.rows.length > 0 && (
        <div className="grid-cols-3">
          {state.rows.map((l) => (
            <div key={l.id} className="card" data-testid="location-card">
              <div style={{ fontWeight: 700 }}>{l.name}</div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{l.address ?? '—'}</div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{l.lat.toFixed(4)}°, {l.lng.toFixed(4)}°</div>
              <button className="btn btn-secondary" disabled={busy === l.id} onClick={() => remove(l.id)} style={{ marginTop: '0.75rem' }}>
                {busy === l.id ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
