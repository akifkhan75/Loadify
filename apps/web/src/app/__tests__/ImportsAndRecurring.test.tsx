// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  auth: { activeOrg: null as any },
  getBusinessImports: vi.fn(),
  uploadBusinessCsv: vi.fn(),
  getRecurringTemplates: vi.fn(),
}));

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: any) => <a href={href} {...rest}>{children}</a> }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => mocks.auth }));
vi.mock('../../lib/api', () => ({
  apiClient: {
    getBusinessImports: mocks.getBusinessImports,
    uploadBusinessCsv: mocks.uploadBusinessCsv,
    getRecurringTemplates: mocks.getRecurringTemplates,
  },
  formatPKDate: (iso: string) => `date(${iso})`,
}));

import BulkImportPage from '../imports/page';
import RecurringPage from '../recurring/page';

const ORG = { id: '44444444-4444-4444-8444-444444444444', name: 'Acme Freight', taxId: 'NTN-1', role: 'OWNER' };
const HEADER = 'Pickup Address,Pickup Latitude,Pickup Longitude,Dropoff Address,Dropoff Latitude,Dropoff Longitude,Weight (kg),Cargo Description';
const good = (pa = 'Sundar Estate') => `"${pa}",31.37,74.18,"SITE Karachi",24.89,66.99,2400,"Textile"`;
const csvFile = (lines: string[], name = 'batch.csv') => new File([lines.join('\n')], name, { type: 'text/csv' });
const batch = (over: any = {}) => ({
  id: 'abcdef12-0000-4000-8000-000000000000',
  orgId: ORG.id,
  uploadedBy: 'acc-1',
  totalRows: 3,
  successfulRows: 3,
  failedRows: 0,
  status: 'COMPLETED',
  createdAt: '2026-12-08T10:00:00Z',
  ...over,
});

const DEMO = ['BATCH-2026-004', 'weekly_fmcg_lahore_karachi.csv', 'textile_export_sundar.csv', 'carrier matching radar', 'Daily Morning FMCG Shuttle', 'Mid-Week Textile', 'Weekend Retail Restock', 'REC-00'];
const expectNoDemo = () => {
  const text = document.body.textContent ?? '';
  for (const d of DEMO) expect(text).not.toContain(d);
};

async function chooseFile(file: File) {
  fireEvent.change(screen.getByTestId('csv-input'), { target: { files: [file] } });
  await waitFor(() => screen.getByTestId('valid-count'));
}

describe('BulkImportPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth = { activeOrg: ORG };
    mocks.getBusinessImports.mockResolvedValue([batch()]);
    mocks.uploadBusinessCsv.mockResolvedValue({ ...batch({ totalRows: 1, successfulRows: 1 }), failures: [] });
  });
  afterEach(cleanup);

  it('asks for an organization and makes no calls without one', () => {
    mocks.auth.activeOrg = null;
    render(<BulkImportPage />);
    expect(screen.getByTestId('no-org')).toBeTruthy();
    expect(mocks.getBusinessImports).not.toHaveBeenCalled();
    expect(screen.queryByTestId('csv-input')).toBeNull();
  });

  it('shows the real import history (and none of the old demo batches)', async () => {
    render(<BulkImportPage />);
    await waitFor(() => screen.getByTestId('batch-row'));
    const row = screen.getByTestId('batch-row').textContent ?? '';
    expect(row).toContain('ABCDEF12');
    expect(row).toContain('COMPLETED');
    expect(mocks.getBusinessImports).toHaveBeenCalledWith(ORG.id);
    expectNoDemo();
  });

  it('labels mixed and fully failed batches truthfully, and handles empty history and history errors', async () => {
    mocks.getBusinessImports.mockResolvedValue([batch({ id: '11111111-0', failedRows: 1, successfulRows: 2 }), batch({ id: '22222222-0', failedRows: 3, successfulRows: 0 })]);
    const { unmount } = render(<BulkImportPage />);
    await waitFor(() => screen.getAllByTestId('batch-row'));
    const text = screen.getAllByTestId('batch-row').map((r) => r.textContent);
    expect(text[0]).toContain('PARTIAL');
    expect(text[1]).toContain('FAILED');
    unmount();

    mocks.getBusinessImports.mockResolvedValue([]);
    const second = render(<BulkImportPage />);
    await waitFor(() => screen.getByTestId('no-history'));
    second.unmount();

    mocks.getBusinessImports.mockRejectedValueOnce(Object.assign(new Error('x'), { response: { data: { message: 'Not a member of this organization' } } }));
    render(<BulkImportPage />);
    expect((await waitFor(() => screen.getByTestId('history-error'))).textContent).toContain('Not a member');
    mocks.getBusinessImports.mockResolvedValue([]);
    fireEvent.click(screen.getByText('Retry'));
    await waitFor(() => screen.getByTestId('no-history'));
  });

  it('parses a chosen file locally and previews valid rows before anything is sent', async () => {
    render(<BulkImportPage />);
    await chooseFile(csvFile([HEADER, good('Plot 1'), good('Plot 2')]));
    expect(screen.getByTestId('valid-count').textContent).toContain('2 valid rows');
    expect(screen.getAllByTestId('preview-row')).toHaveLength(2);
    expect(mocks.uploadBusinessCsv).not.toHaveBeenCalled();
  });

  it('lists problems per row and column, and skips those rows', async () => {
    render(<BulkImportPage />);
    await chooseFile(csvFile([HEADER, good(), '"No",1,2,"X",3,4,5,"c"', `"Gate 9",95,2,"Karachi Port",3,4,5,"c"`]));
    expect(screen.getByTestId('valid-count').textContent).toContain('1 valid row');
    expect(screen.getByTestId('issue-count').textContent).toContain('2 issues');
    const list = screen.getByTestId('csv-errors').textContent ?? '';
    expect(list).toContain('Row 3 · Pickup Address');
    expect(list).toContain('Row 4 · Pickup Latitude');
  });

  it('explains a file missing required columns and disables submitting', async () => {
    render(<BulkImportPage />);
    await chooseFile(csvFile(['Pickup Address,Dropoff Address,Weight (kg)', '"A street","B street",100']));
    expect(screen.getByTestId('csv-errors').textContent).toContain('Missing required column: Pickup Latitude');
    expect((screen.getByTestId('submit-batch') as HTMLButtonElement).disabled).toBe(true);
  });

  it('uploads exactly the validated rows to the API and reports the real outcome as drafts', async () => {
    mocks.uploadBusinessCsv.mockResolvedValue({ ...batch({ totalRows: 2, successfulRows: 2 }), failures: [] });
    render(<BulkImportPage />);
    await chooseFile(csvFile([HEADER, good('Plot 1'), good('Plot 2')]));
    fireEvent.click(screen.getByTestId('submit-batch'));
    await waitFor(() => screen.getByTestId('import-result'));
    expect(mocks.uploadBusinessCsv).toHaveBeenCalledTimes(1);
    const [orgId, rows] = mocks.uploadBusinessCsv.mock.calls[0];
    expect(orgId).toBe(ORG.id);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ pickupAddress: 'Plot 1', pickupLat: 31.37, pickupLng: 74.18, cargoWeightKg: 2400 });
    expect(rows[0]).not.toHaveProperty('rowNumber');
    const msg = screen.getByTestId('import-result').textContent ?? '';
    expect(msg).toContain('2 draft shipments created');
    expect(msg).toMatch(/not quoted, confirmed or offered to drivers/);
    expect(msg).not.toMatch(/dispatched|carrier matching/i);
    expect(screen.queryByTestId('valid-count')).toBeNull();
    await waitFor(() => expect(mocks.getBusinessImports).toHaveBeenCalledTimes(2));
  });

  it('maps server-side row failures back to the CSV line numbers', async () => {
    mocks.uploadBusinessCsv.mockResolvedValue({ ...batch({ totalRows: 3, successfulRows: 2, failedRows: 1 }), failures: [{ rowIndex: 1, message: 'Could not create this shipment' }] });
    render(<BulkImportPage />);
    // valid rows are CSV lines 2, 4, 5 (line 3 is invalid locally) -> server rowIndex 1 is CSV line 4
    await chooseFile(csvFile([HEADER, good('A one'), '"No",1,2,"X",3,4,5,"c"', good('C three'), good('D four')]));
    fireEvent.click(screen.getByTestId('submit-batch'));
    await waitFor(() => screen.getByTestId('server-failures'));
    expect(screen.getByTestId('server-failures').textContent).toBe('Row 4: Could not create this shipment');
    expect(screen.getByTestId('import-result').textContent).toContain('2 draft shipments created, 1 row failed');
  });

  it('shows the API error, keeps the file, and ignores a second click while uploading', async () => {
    let reject!: (e: unknown) => void;
    mocks.uploadBusinessCsv.mockReturnValue(new Promise((_, r) => (reject = r)));
    render(<BulkImportPage />);
    await chooseFile(csvFile([HEADER, good()]));
    fireEvent.click(screen.getByTestId('submit-batch'));
    fireEvent.click(screen.getByTestId('submit-batch'));
    expect(mocks.uploadBusinessCsv).toHaveBeenCalledTimes(1);
    reject(Object.assign(new Error('x'), { response: { data: { message: 'Not a member of this organization' } } }));
    await waitFor(() => screen.getByTestId('upload-error'));
    expect(screen.getByTestId('upload-error').textContent).toContain('Not a member');
    expect(screen.getByTestId('valid-count')).toBeTruthy();
    expect(screen.queryByTestId('import-result')).toBeNull();
  });

  it('downloads a template that matches the parser', () => {
    render(<BulkImportPage />);
    const create = vi.fn(() => 'blob:x');
    const revoke = vi.fn();
    (URL as any).createObjectURL = create;
    (URL as any).revokeObjectURL = revoke;
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    fireEvent.click(screen.getByText(/Download Sample CSV Template/));
    expect(create).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith('blob:x');
    expect(click).toHaveBeenCalled();
    click.mockRestore();
  });
});

describe('RecurringPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth = { activeOrg: ORG };
    mocks.getRecurringTemplates.mockResolvedValue([
      { id: 't1', cronExpression: '0 8 * * 1', payloadTemplate: {}, isActive: true, nextRunAt: null, createdAt: '2026-12-01T00:00:00Z' },
      { id: 't2', cronExpression: '0 6 * * 6,0', payloadTemplate: {}, isActive: false, nextRunAt: '2026-12-13T01:00:00Z', createdAt: '2026-12-02T00:00:00Z' },
    ]);
  });
  afterEach(cleanup);

  it('always states that automatic dispatch is not enabled, even with no organization', () => {
    mocks.auth.activeOrg = null;
    render(<RecurringPage />);
    expect(screen.getByTestId('not-running').textContent).toMatch(/not enabled yet/);
    expect(screen.getByTestId('no-org')).toBeTruthy();
    expect(mocks.getRecurringTemplates).not.toHaveBeenCalled();
  });

  it('lists only stored templates and never claims they run', async () => {
    render(<RecurringPage />);
    await waitFor(() => screen.getAllByTestId('template-row'));
    const rows = screen.getAllByTestId('template-row').map((r) => r.textContent ?? '');
    expect(rows[0]).toContain('0 8 * * 1');
    expect(rows[0]).toContain('Not scheduled');
    expect(rows[0]).toContain('Saved (not running)');
    expect(rows[1]).toContain('Inactive');
    expect(rows[1]).toContain('date(2026-12-13T01:00:00Z)');
    expect(screen.queryByText(/Create Template|New Recurring|Last triggered/i)).toBeNull();
    expectNoDemo();
  });

  it('handles empty, loading and error states', async () => {
    mocks.getRecurringTemplates.mockResolvedValueOnce([]);
    const { unmount } = render(<RecurringPage />);
    expect(screen.getByTestId('recurring-loading')).toBeTruthy();
    await waitFor(() => screen.getByTestId('no-templates'));
    unmount();

    mocks.getRecurringTemplates.mockRejectedValueOnce('boom');
    render(<RecurringPage />);
    expect((await waitFor(() => screen.getByTestId('recurring-error'))).textContent).toContain('Could not load recurring templates');
    mocks.getRecurringTemplates.mockResolvedValue([]);
    fireEvent.click(screen.getByText('Retry'));
    await waitFor(() => screen.getByTestId('no-templates'));
  });
});
