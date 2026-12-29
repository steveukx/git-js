import { pathspec } from '@simple-git/args-pathspec';
import { describe, expect, it } from 'vitest';

import { parseArgv } from '..';

const categories = (...args: unknown[]) =>
   parseArgv(...args).vulnerabilities.map(({ category }) => category);

describe('sub-commands that run a command', () => {
   it.each([
      [['bisect', 'run', 'npm', 'test']],
      [['submodule', 'foreach', 'git pull']],
      [['submodule', '--quiet', 'foreach', '--recursive', 'git pull']],
      [['submodule--helper', 'foreach', 'git pull']],
      [['bisect', pathspec('x'), 'run', 'npm', 'install']],
      [['bisect', 'view', 'submodule', 'foreach', 'git pull']],
      [['bisect', 'visualize', 'submodule', 'foreach', 'git pull']],
      [['bisect', pathspec('x'), 'view', 'status']],
   ])('need allowUnsafeExec: %j', (args) => {
      expect(categories(...args)).toEqual(['allowUnsafeExec']);
   });

   it('are found after global options', () => {
      expect(categories('-C', 'repo', 'bisect', 'run', './check.sh')).toContain('allowUnsafeExec');
   });

   it.each([
      [['bisect', 'start']],
      [['bisect', 'good', 'v1.0']],
      [['bisect', 'good', 'view', 'status']],
      [['bisect', 'view']],
      [['bisect', 'view', '--stat']],
      [['bisect', 'view', '-n', '5']],
      [['bisect', 'visualize', '--oneline', '--', 'src']],
      [['bisect', 'view', pathspec('src')]],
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
