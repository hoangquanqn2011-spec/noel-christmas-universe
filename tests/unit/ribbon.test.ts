import { describe, expect, it, vi } from 'vitest';
import { QUALITY_TIERS } from '@/contracts';
import { TREE_HEIGHT, treeRadiusAt } from '@/features/atelier/detail';
import { createLightRibbon, RIBBON_COUNTS, spiralPoint } from '@/features/atelier/ribbon';

describe('light ribbon', () => {
  it('stays within the tree height and just outside the needles', () => {
    for (let i = 0; i <= 20; i += 1) {
      const [x, y, z] = spiralPoint(i / 20);
      expect(y).toBeLessThanOrEqual(TREE_HEIGHT);
      expect(Math.hypot(x, z)).toBeGreaterThan(treeRadiusAt(y));
    }
  });

  it('scales its authored point budget with the quality tier', () => {
    const counts = QUALITY_TIERS.map((tier) => RIBBON_COUNTS[tier]);
    expect(
      counts.every((count, index) => count > 0 && (index === 0 || count > counts[index - 1]!)),
    ).toBe(true);
  });

  it('keeps the additive points off the depth layer and releases GPU objects', () => {
    const ribbon = createLightRibbon(RIBBON_COUNTS.balanced);
    expect(ribbon.object.layers.isEnabled(1)).toBe(true);
    expect(ribbon.object.layers.isEnabled(0)).toBe(false);
    expect(ribbon.object.geometry.getAttribute('position').count).toBe(RIBBON_COUNTS.balanced);

    ribbon.setPixelRatio(1.5);
    ribbon.update(2.5);
    expect(ribbon.object.material.uniforms.uPixelRatio?.value).toBe(1.5);
    expect(ribbon.object.material.uniforms.uTime?.value).toBe(2.5);

    const geometryDispose = vi.spyOn(ribbon.object.geometry, 'dispose');
    const materialDispose = vi.spyOn(ribbon.object.material, 'dispose');
    ribbon.dispose();
    expect(geometryDispose).toHaveBeenCalledOnce();
    expect(materialDispose).toHaveBeenCalledOnce();
  });
});
