import { describe, expect, it } from 'vitest';
import { generateCharacterStory } from '../src/engine/character/story.ts';
import { createNewSimulation } from '../src/engine/simulation/engine.ts';

describe('Karakter hikâyesi', () => {
  it('aynı seed için deterministik ve dolu bir hikâye üretir', () => {
    const a = generateCharacterStory(createNewSimulation(321, 'fast'));
    const b = generateCharacterStory(createNewSimulation(321, 'fast'));
    expect(a).toEqual(b);
    expect(a.paragraphs.length).toBeGreaterThanOrEqual(3);
    expect(a.traits.length).toBeGreaterThan(0);
    expect(a.difficulty.level).toBeGreaterThanOrEqual(1);
    expect(a.difficulty.level).toBeLessThanOrEqual(5);
  });
});
