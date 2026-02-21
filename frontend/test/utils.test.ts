import { describe, it, expect } from 'vitest';
import { cn } from '../src/utils/cn';

describe('cn utility', () => {
  it('should merge class names', () => {
    expect(cn('bg-red-500', 'text-white')).toBe('bg-red-500 text-white');
  });

  it('should handle conditional classes', () => {
    const isTrue = true;
    const isFalse = false;
    expect(cn('base', isTrue && 'active', isFalse && 'inactive')).toBe('base active');
  });

  it('should merge tailwind classes correctly (tailwind-merge)', () => {
    // p-4 should override px-2 py-2
    expect(cn('px-2 py-2', 'p-4')).toBe('p-4');
    // text-red-500 should override text-blue-500
    expect(cn('text-blue-500', 'text-red-500')).toBe('text-red-500');
  });
});
