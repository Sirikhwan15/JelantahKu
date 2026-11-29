/** "12,5" atau "12.5" -> 12.5. NaN bila bukan angka atau desimalnya melebihi maxDecimals (bawaan 2). */
export function parseDecimal(input, maxDecimals = 2) {
  const s = String(input ?? '').trim().replace(',', '.');
  if (!new RegExp(`^\\d+(\\.\\d{1,${maxDecimals}})?$`).test(s)) return NaN;
  return Number(s);
}

/** Angka -> teks untuk kolom isian: 6333.33 -> "6333,33". */
export const toInputNumber = (value) => String(value ?? '').replace('.', ',');

/** "20.000", "Rp 20000" -> 20000 (titik dianggap pemisah ribuan). NaN bila bukan bilangan bulat. */
export function parseDigits(input) {
  const s = String(input ?? '').replace(/rp/gi, '').replace(/[.\s]/g, '');
  if (!/^\d+$/.test(s)) return NaN;
  return Number(s);
}

/** Nilai <input type="datetime-local"> (waktu setempat) -> ISO 8601 UTC; undefined bila kosong/tidak valid. */
export function localDateTimeToIso(value) {
  if (!value) return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}
