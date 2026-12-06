import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * `public/pdf.worker.min.mjs` is what the browser loads for PDF text
 * extraction. If it drifts from the installed pdfjs-dist build, pdf.js falls
 * back to a fake worker and fails with a syntax error, so PDF upload breaks.
 * `postinstall` and `prebuild` copy the file; this test catches a stale or
 * hand-edited bundle.
 */
describe('PDF worker asset', () => {
  it('matches the installed pdfjs-dist worker', () => {
    const root = process.cwd();
    const publicWorker = readFileSync(join(root, 'public/pdf.worker.min.mjs'));
    const installedWorker = readFileSync(
      join(root, 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs')
    );

    expect(publicWorker.equals(installedWorker)).toBe(true);
  });
});
