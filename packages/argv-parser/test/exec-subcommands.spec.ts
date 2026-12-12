import { describe, expect, it } from 'vitest';

import { parseArgv } from '..';

const categories = (...args: string[]) =>
   parseArgv(...args).vulnerabilities.map(({ category }) => category);

describe('sub-commands that run a command', () => {
   it.each([
      [['bisect', 'run', 'npm', 'test']],
      [['submodule', 'foreach', 'git pull']],
      [['submodule', '--quiet', 'foreach', '--recursive', 'git pull']],
   ])('need allowUnsafeExec: %j', (args) => {
      expect(categories(...args)).toEqual(['allowUnsafeExec']);
   });

   it('are found after global options', () => {
      expect(categories('-C', 'repo', 'bisect', 'run', './check.sh')).toContain('allowUnsafeExec');
   });

   it.each([
      [['bisect', 'start']],
      [['bisect', 'good', 'v1.0']],
      [['submodule', 'update', '--init']],
      [['run']],
      [['log', 'foreach']],
   ])('are not matched: %j', (args) => {
      expect(categories(...args)).toEqual([]);
   });

   it('names the sub-command in the message', () => {
      expect(parseArgv('bisect', 'run', 'x').vulnerabilities[0].message).toBe(
         'Use of bisect run is not permitted without enabling allowUnsafeExec'
      );
   });
});
