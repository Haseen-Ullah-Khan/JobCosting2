import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const exportSource = await readFile(new URL('./exports.js', import.meta.url), 'utf8');

function makeExports() {
  let downloaded;
  const link = {
    style: {},
    click() {
      if (downloaded) downloaded.filename = link.download;
    },
    remove() {},
  };
  const context = {
    Blob,
    Date,
    Intl,
    TextEncoder,
    URL: {
      createObjectURL(blob) {
        downloaded = { blob, filename: undefined };
        return 'blob:test';
      },
      revokeObjectURL() {},
    },
    document: {
      createElement: () => link,
      body: { append() {} },
    },
    setTimeout() {},
    window: {},
  };

  vm.runInNewContext(exportSource, context);
  return {
    exports: context.window.JobTrackExports,
    getDownloaded: () => downloaded,
  };
}

const jobs = [
  { id: 'job-1', name: 'Kitchen repair', customer: 'A. Customer', status: 'active', price: 1200, budget: 500, startDate: '2026-12-01', dueDate: '2026-12-12', notes: 'Keep the original cabinets.' },
  { id: 'job-2', name: 'Garage paint', customer: 'B. Customer', status: 'completed', price: 900, budget: 300, startDate: '2026-12-02', dueDate: '2026-12-13', notes: '' },
];

const costs = [
  { id: 'cost-1', jobId: 'job-1', category: 'Materials', description: 'Paint, "premium"', amount: 125.5, date: '2026-12-03', reference: 'Receipt 1' },
  { id: 'cost-2', jobId: 'job-2', category: 'Labor', description: 'Two hours', amount: 80, date: '2026-12-04', reference: 'Receipt 2' },
];

test('all-jobs PDF contains every job on its own page and includes the JobTrack brand', async () => {
  const { exports, getDownloaded } = makeExports();

  assert.equal(exports.pdf(jobs, costs, 'USD'), true);
  const downloaded = getDownloaded();
  const pdf = await downloaded.blob.text();

  assert.match(downloaded.filename, /^jobtrack-all-jobs-receipt-\d{4}-\d{2}-\d{2}\.pdf$/);
  assert.equal((pdf.match(/\/Type \/Page\b/g) || []).length, jobs.length);
  for (const job of jobs) assert.ok(pdf.includes(job.name));
  assert.match(pdf, /JobTrack/);
  assert.match(pdf, /Kitchen repair/);
  assert.match(pdf, /Garage paint/);
});

test('single-job PDF only includes that job and its costs', async () => {
  const { exports, getDownloaded } = makeExports();

  assert.equal(exports.pdf(jobs, costs, 'USD', 'job-2'), true);
  const downloaded = getDownloaded();
  const pdf = await downloaded.blob.text();

  assert.match(downloaded.filename, /garage-paint/);
  assert.equal((pdf.match(/\/Type \/Page\b/g) || []).length, 1);
  assert.ok(pdf.includes('Garage paint'));
  assert.ok(!pdf.includes('Kitchen repair'));
  assert.ok(pdf.includes('Two hours'));
  assert.ok(!pdf.includes('premium'));
});

test('all-jobs CSV includes each job and safely quotes delimiters and quotes', async () => {
  const { exports, getDownloaded } = makeExports();

  assert.equal(exports.csv(jobs, costs, 'USD'), true);
  const downloaded = getDownloaded();
  const csvBytes = Buffer.from(await downloaded.blob.arrayBuffer());
  const csv = csvBytes.toString('utf8');

  assert.match(downloaded.filename, /^jobtrack-all-jobs-receipt-\d{4}-\d{2}-\d{2}\.csv$/);
  assert.deepEqual([...csvBytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  assert.ok(csv.includes('Kitchen repair'));
  assert.ok(csv.includes('Garage paint'));
  assert.ok(csv.includes('"Paint, ""premium"""'));
  assert.ok(csv.includes('Receipt 1'));
  assert.ok(csv.includes('Receipt 2'));
});

test('receipt exports do nothing when no jobs are available', () => {
  const { exports, getDownloaded } = makeExports();

  assert.equal(exports.pdf([], costs, 'USD'), false);
  assert.equal(exports.csv([], costs, 'USD'), false);
  assert.equal(getDownloaded(), undefined);
});
