import { describe, expect, it } from 'vitest';
import { csvCell, csvRow } from './reports.service';

describe('csvCell', () => {
  it('plain, numbers, null', () => {
    expect(csvCell('abc')).toBe('abc');
    expect(csvCell(12)).toBe('12');
    expect(csvCell(null)).toBe('');
  });
  it('quotes commas, quotes and newlines', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('l1\nl2')).toBe('"l1\nl2"');
  });
  it.each(['=1+1', '+1', '-1', '@SUM(A1)', '\tx'])('neutralizes formula %j', (v) => {
    expect(csvCell(v).startsWith(`'`) || csvCell(v).startsWith(`"'`)).toBe(true);
  });
  it('formula with comma is both prefixed and quoted', () => {
    expect(csvCell('=SUM(1,2)')).toBe(`"'=SUM(1,2)"`);
  });
  it('csvRow joins', () => {
    expect(csvRow(['a', 1, null])).toBe('a,1,');
  });
});
