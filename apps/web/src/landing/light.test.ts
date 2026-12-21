import { describe, expect, it } from 'vitest';
import { drawnInSoftware } from './light';

describe('drawnInSoftware', () => {
  it('knows the renderers that use the processor instead of a graphics chip', () => {
    expect(
      drawnInSoftware(
        'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)',
      ),
    ).toBe(true);
    expect(drawnInSoftware('llvmpipe (LLVM 17.0.6, 256 bits)')).toBe(true);
    expect(drawnInSoftware('Microsoft Basic Render Driver')).toBe(true);
  });

  it('leaves real graphics chips alone', () => {
    expect(drawnInSoftware('ANGLE (Apple, ANGLE Metal Renderer: Apple M2)')).toBe(false);
    expect(drawnInSoftware('Mali-G78')).toBe(false);
    expect(drawnInSoftware('')).toBe(false);
  });
});
