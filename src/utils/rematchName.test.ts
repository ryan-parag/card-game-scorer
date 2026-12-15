import { describe, expect, it } from 'vitest';
import { baseGameName, rematchName } from './rematchName';

describe('rematchName', () => {
  it('marks the first rematch without a number', () => {
    expect(rematchName('Screw the Dealer')).toBe('Screw the Dealer (Rematch)');
  });

  it('numbers later rematches', () => {
    expect(rematchName('Screw the Dealer (Rematch)')).toBe('Screw the Dealer (Rematch 2)');
    expect(rematchName('Screw the Dealer (Rematch 2)')).toBe('Screw the Dealer (Rematch 3)');
    expect(rematchName('Screw the Dealer (Rematch 9)')).toBe('Screw the Dealer (Rematch 10)');
  });

  it('collapses repeated suffixes from older rematches', () => {
    expect(rematchName('Screw the Dealer (Rematch) (Rematch) (Rematch)')).toBe('Screw the Dealer (Rematch 4)');
  });

  it('leaves "Rematch" in the middle of a name alone', () => {
    expect(rematchName('The (Rematch) Cup')).toBe('The (Rematch) Cup (Rematch)');
  });
});

describe('baseGameName', () => {
  it('strips rematch suffixes', () => {
    expect(baseGameName('Hearts (Rematch 3)')).toBe('Hearts');
    expect(baseGameName('Hearts (Rematch) (Rematch)')).toBe('Hearts');
    expect(baseGameName('Hearts')).toBe('Hearts');
  });
});
