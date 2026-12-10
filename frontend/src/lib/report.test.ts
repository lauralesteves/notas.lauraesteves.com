import { describe, expect, it, vi } from 'vitest';
import {
  buildReportPayload,
  canRetry,
  noteUrl,
  noteUrlFromInput,
  REPORT_API_URL,
  type ReportForm,
  reportAuthToken,
  reportErrorForStatus,
  saoPauloDay,
  sendReport,
} from './report';

const form: ReportForm = {
  name: '  Ada ',
  email: ' ada@example.com ',
  noteUrl: 'https://notas.lauraesteves.com/lista',
  reason: '  golpe  ',
  website: '',
};

describe('noteUrl', () => {
  it('builds the canonical link', () => {
    expect(noteUrl('faculdade/calculo')).toBe(
      'https://notas.lauraesteves.com/faculdade/calculo',
    );
  });
});

describe('noteUrlFromInput', () => {
  it.each([
    ['https://notas.lauraesteves.com/lista', 'lista'],
    ['http://www.notas.lauraesteves.com/a/b/', 'a/b'],
    ['notas.lauraesteves.com/Faculdade/Cálculo', 'faculdade/calculo'],
    ['https://notas.lauraesteves.com/lista?x=1#y', 'lista'],
    ['/lista', 'lista'],
    ['lista-de-compras', 'lista-de-compras'],
  ])('%s -> /%s', (input, path) => {
    expect(noteUrlFromInput(input)).toBe(
      `https://notas.lauraesteves.com/${path}`,
    );
  });

  it.each([
    [''],
    ['   '],
    ['https://notas.lauraesteves.com'],
    ['https://notas.lauraesteves.com/'],
    ['https://evil.example.com/lista'],
    ['https://notas.lauraesteves.com.evil.example/lista'],
    ['evil.example.com/lista'],
    ['ftp://notas/lista'],
    ['/raw/lista'],
    ['/a/b/c/d/e/f'],
  ])('rejects %j', (input) => {
    expect(noteUrlFromInput(input)).toBeNull();
  });
});

describe('buildReportPayload', () => {
  it('matches the contact API body', () => {
    expect(buildReportPayload(form, 4200.4)).toEqual({
      name: 'Ada',
      email: 'ada@example.com',
      subject: 'report',
      message: 'golpe',
      website: '',
      elapsedMs: 4200,
      lang: 'pt',
      page: 'https://notas.lauraesteves.com/lista',
    });
  });
});

describe('reportErrorForStatus', () => {
  it.each([
    [429, 'rate'],
    [503, 'busy'],
    [400, 'invalid'],
    [403, 'generic'],
    [500, 'generic'],
  ] as const)('%i -> %s', (status, error) => {
    expect(reportErrorForStatus(status)).toBe(error);
  });

  it('only offers a retry when it can help', () => {
    expect(canRetry('generic')).toBe(true);
    expect(canRetry('offline')).toBe(true);
    expect(canRetry('rate')).toBe(false);
    expect(canRetry('busy')).toBe(false);
    expect(canRetry('invalid')).toBe(false);
  });
});

describe('reportAuthToken', () => {
  it('uses the São Paulo day', () => {
    // 01:00 UTC on Dec 10 is still Dec 9 in São Paulo (UTC-3)
    expect(saoPauloDay(new Date('2026-12-10T01:00:00Z'))).toBe('2026-12-09');
  });

  it('hashes the API URL and the day', async () => {
    // sha256("https://api.lauraesteves.com:2026-12-09")
    const expected = await crypto.subtle
      .digest(
        'SHA-256',
        new TextEncoder().encode('https://api.lauraesteves.com:2026-12-09'),
      )
      .then((h) =>
        Array.from(new Uint8Array(h), (b) =>
          b.toString(16).padStart(2, '0'),
        ).join(''),
      );
    const token = await reportAuthToken('2026-12-09');
    expect(token).toBe(expected);
    expect(token).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('sendReport', () => {
  it('posts the payload with the token', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(new Response('{}', { status: 200 }));
    await expect(sendReport(form, 5000, fetchImpl)).resolves.toBeNull();
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(REPORT_API_URL);
    expect(init.method).toBe('POST');
    expect(init.headers['X-Auth']).toMatch(/^Token [0-9a-f]{64}$/);
    expect(JSON.parse(init.body).subject).toBe('report');
  });

  it('maps failed responses', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(new Response('', { status: 429 }));
    await expect(sendReport(form, 5000, fetchImpl)).resolves.toBe('rate');
  });

  it('turns a network failure into an error', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('failed'));
    await expect(sendReport(form, 5000, fetchImpl)).resolves.toBe('generic');
  });
});
