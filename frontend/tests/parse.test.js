import { describe, expect, it } from 'vitest';
import { localDateTimeToIso, parseDecimal, parseDigits } from '@/utils/parse';

describe('parseDecimal', () => {
  it('menerima koma/titik dan maksimal 2 desimal', () => {
    expect(parseDecimal('2,5')).toBe(2.5);
    expect(parseDecimal(' 12.25 ')).toBe(12.25);
    expect(parseDecimal('7')).toBe(7);
  });
  it('menolak masukan tidak valid', () => {
    for (const bad of ['', 'abc', '2,555', '-1', '1e3', '1,2,3', '0x10', undefined, null]) expect(parseDecimal(bad)).toBeNaN();
  });
});

describe('parseDigits', () => {
  it('menerima pemisah ribuan titik dan awalan Rp', () => {
    expect(parseDigits('50000')).toBe(50000);
    expect(parseDigits('50.000')).toBe(50000);
    expect(parseDigits('Rp 1.250.000')).toBe(1250000);
  });
  it('menolak desimal koma, minus, huruf, dan kosong', () => {
    for (const bad of ['', '20,5', '-5', '1a', undefined]) expect(parseDigits(bad)).toBeNaN();
  });
});

describe('localDateTimeToIso', () => {
  it('mengubah waktu setempat ke ISO UTC', () => {
    expect(localDateTimeToIso('2030-01-01T10:00')).toBe(new Date('2030-01-01T10:00').toISOString());
  });
  it('kosong atau tidak valid -> undefined', () => {
    expect(localDateTimeToIso('')).toBeUndefined();
    expect(localDateTimeToIso('bukan')).toBeUndefined();
  });
});
