import { describe, expect, it } from 'vitest';
import { bandDomains } from './domains';

const others = (n: number) => `et ${n} autre${n > 1 ? 's' : ''}`;
describe('bandDomains (lot E)', () => {
  it('jusqu’à trois domaines, tous nommés', () => {
    expect(bandDomains(['a.example'], others)).toBe('a.example');
    expect(bandDomains(['a.example', 'b.example', 'c.example'], others)).toBe(
      'a.example, @b.example et @c.example',
    );
  });
  it('au-delà, trois domaines puis le reste compté', () => {
    expect(bandDomains(['a.example', 'b.example', 'c.example', 'd.example'], others)).toBe(
      'a.example, @b.example, @c.example et 1 autre',
    );
  });
});
