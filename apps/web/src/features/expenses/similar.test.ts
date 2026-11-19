import { describe, expect, it } from 'vitest';
import { similarSupply } from './similar';

const supplies = [{ name: 'Cola loca' }, { name: 'Argolla para llavero' }];

describe('similarSupply', () => {
  it('matches without case or accents, in both directions', () => {
    expect(similarSupply('COLA loca', supplies)?.name).toBe('Cola loca');
    expect(similarSupply('Cola loca 20 g (caja)', supplies)?.name).toBe('Cola loca');
    expect(similarSupply('argolla', supplies)?.name).toBe('Argolla para llavero');
  });
  it('ignores short or unrelated concepts', () => {
    expect(similarSupply('', supplies)).toBeNull();
    expect(similarSupply('co', supplies)).toBeNull();
    expect(similarSupply('Renta', supplies)).toBeNull();
  });
});
