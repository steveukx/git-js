import { expect } from 'vitest';
export function like<T>(what: Partial<T>) {
   return expect.objectContaining<any>(what);
}
