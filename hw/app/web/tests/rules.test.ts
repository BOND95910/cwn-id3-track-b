import { describe, expect, it } from 'vitest';
import {
  alertFlag, checkBatchSize, checkFile, checkOverrideReason, checkQueueCap, checkUrgentSize,
  classifyStatus, formatOkRate, isSizeAllowed, okRateTenths, parseMockName, retryAfterSeconds,
  type Status,
} from '../lib/rules';

const status = (name: string): Status => classifyStatus(parseMockName(name + '.jpg'));

describe('mock file name', () => {
  it('parses i/s/t and t0 = null', () => {
    expect(parseMockName('i2_s60000_t60000.jpg')).toEqual({ n_items: 2, sum_items: 60000, total: 60000 });
    expect(parseMockName('i2_s21000_t0.jpg').total).toBeNull();
    expect(parseMockName('i2_s21000_t21000_a.jpg').total).toBe(21000);
  });
  it('falls back to default (TC-MOCK-1)', () => {
    expect(parseMockName('lunch.jpg')).toEqual({ n_items: 2, sum_items: 21000, total: 21000 });
    expect(status('lunch')).toBe('OK');
  });
});

describe('R1-R4 and G7 edge table', () => {
  it.each([
    ['i2_s499999_t499999', 'OK'], ['i2_s500000_t500000', 'WARN'], ['i2_s500001_t500001', 'WARN'],
    ['i2_s99001_t100000', 'OK'], ['i2_s99000_t100000', 'OK'], ['i2_s98999_t100000', 'WARN'],
    ['i2_s100999_t100000', 'OK'], ['i2_s101000_t100000', 'OK'], ['i2_s101001_t100000', 'WARN'],
    ['i0_s0_t21000', 'ALERT'], ['i1_s21000_t21000', 'OK'], ['i2_s21000_t21000', 'OK'],
    ['i2_s21000_t0', 'INVALID'], ['i1_s1_t1', 'OK'], ['i1_s2_t2', 'OK'],
    ['i0_s0_t600000', 'ALERT'], ['i0_s0_t0', 'INVALID'],
  ])('%s -> %s', (name, expected) => {
    expect(status(name)).toBe(expected);
  });
  it('T <= 0 is INVALID', () => {
    expect(classifyStatus({ total: -5, n_items: 1, sum_items: 1 })).toBe('INVALID');
  });
});

describe('G1 G2 G3', () => {
  it.each([[0, false], [1, true], [2, true], [29, true], [30, true], [31, false]])('batch %i -> %s', (n, ok) => {
    expect(checkBatchSize(n).ok).toBe(ok);
  });
  it.each([[5242879, true], [5242880, true], [5242881, false]])('size %i -> %s', (n, ok) => {
    expect(isSizeAllowed(n)).toBe(ok);
  });
  it('magic bytes', () => {
    const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]);
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const pdf = new TextEncoder().encode('%PDF-1.4');
    const txt = new TextEncoder().encode('hello');
    expect(checkFile(jpg, 10).ok).toBe(true);
    expect(checkFile(png, 10).ok).toBe(true);
    expect(checkFile(pdf, 10).ok).toBe(false);
    expect(checkFile(txt, 10).ok).toBe(false);
    expect(checkFile(jpg, 5242881).ok).toBe(false);
  });
  it.each([[4, true], [5, true], [6, false]])('urgent %i -> %s', (n, ok) => {
    expect(checkUrgentSize(n, true).ok).toBe(ok);
  });
  it('non-urgent batch ignores G3', () => {
    expect(checkUrgentSize(30, false).ok).toBe(true);
  });
});

describe('G6', () => {
  it('cap at P+n', () => {
    expect(checkQueueCap(190, 9, false).ok).toBe(true);
    expect(checkQueueCap(190, 10, false).ok).toBe(true);
    expect(checkQueueCap(190, 11, false)).toEqual({ ok: false, retryAfter: 60 });
  });
  it.each([[207, 60], [208, 60], [209, 120], [201, 60], [216, 120], [217, 180]])('Retry-After P+n=%i -> %i', (t, s) => {
    expect(retryAfterSeconds(t - 10, 10)).toBe(s);
  });
  it('urgent is never counted or refused', () => {
    expect(checkQueueCap(500, 5, true).ok).toBe(true);
  });
});

describe('G8', () => {
  it.each([[9, false], [10, true], [11, true]])('reason %i chars -> %s', (n, ok) => {
    expect(checkOverrideReason('ก'.repeat(n)).ok).toBe(ok);
  });
  it('trims and counts code points', () => {
    expect(checkOverrideReason('  ' + 'a'.repeat(9) + '  ').ok).toBe(false);
    expect(checkOverrideReason('😀'.repeat(10)).ok).toBe(true);
    expect(checkOverrideReason('😀'.repeat(9)).ok).toBe(false);
  });
});

describe('G9 G10', () => {
  it('divisor', () => {
    expect(formatOkRate(0, 0, 0)).toBe('NA');
    expect(formatOkRate(1, 0, 0)).toBe('100.0');
    expect(formatOkRate(1, 1, 0)).toBe('50.0');
  });
  it('rounding half up', () => {
    // 7994/10000 -> 79.94 ; 7995 -> 79.95 ; 7996 -> 79.96
    expect(okRateTenths(7994, 10000 - 7994, 0)).toBe(799);
    expect(okRateTenths(7995, 10000 - 7995, 0)).toBe(800);
    expect(okRateTenths(7996, 10000 - 7996, 0)).toBe(800);
    expect(formatOkRate(7995, 2005, 0)).toBe('80.0');
  });
  it('red below 80.0', () => {
    expect(alertFlag(799, 201, 0)).toBe('red'); // 79.9
    expect(alertFlag(4, 1, 0)).toBe('none'); // 80.0
    expect(alertFlag(801, 199, 0)).toBe('none'); // 80.1
    expect(alertFlag(0, 0, 0)).toBe('none'); // NA
  });
});
