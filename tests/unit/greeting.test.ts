import { describe, expect, it } from 'vitest';
import { nightsToChristmas, parseGreeting, toHash } from '@/features/greeting/greeting';

describe('greeting link', () => {
  it('round-trips Vietnamese text and reserved characters', () => {
    const g = { to: 'Mẹ & Ba', from: 'Quân', msg: 'Giáng sinh an lành #1 = 100% 🎄' };
    expect(parseGreeting(toHash(g))).toEqual(g);
  });

  it('ignores hashes without a message and clamps long fields', () => {
    expect(parseGreeting('#to=a')).toBeNull();
    expect(parseGreeting('#gift=ember')).toBeNull();
    expect(parseGreeting('#atelier-main')).toBeNull();
    expect(parseGreeting(`#msg=${'a'.repeat(999)}`)?.msg).toHaveLength(240);
    const long = parseGreeting(toHash({ to: 'b'.repeat(80), from: 'c'.repeat(80), msg: 'ok' }));
    expect(long?.to).toHaveLength(40);
    expect(long?.from).toHaveLength(40);
  });

  it('omits empty optional fields but keeps the message', () => {
    const hash = toHash({ to: '  ', from: '', msg: 'Chúc ngủ ngon' });
    expect(hash).not.toContain('to=');
    expect(hash).not.toContain('from=');
    expect(parseGreeting(hash)).toEqual({ to: '', from: '', msg: 'Chúc ngủ ngon' });
  });

  it('counts nights to Christmas, rolling over after the 25th', () => {
    expect(nightsToChristmas(new Date(2026, 11, 22))).toBe(3);
    expect(nightsToChristmas(new Date(2026, 11, 24))).toBe(1);
    expect(nightsToChristmas(new Date(2026, 11, 25))).toBe(0);
    expect(nightsToChristmas(new Date(2026, 11, 26))).toBe(364);
  });
});
