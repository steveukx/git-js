import { describe, expect, it } from 'vitest';

import { parseArgv } from '../';
import { noVulnerabilities, oneVulnerability } from './__fixtures__/mocks';

describe('output path options', () => {
   it.each([
      [['diff', '--output=changes.patch', 'main...feature']],
      [['diff', '--output', 'changes.patch', 'main...feature']],
      [['log', '-p', '--output=log.txt']],
      [['show', '--output=show.txt', 'HEAD']],
      [['format-patch', '--output=series.patch', 'main..feature']],
      [['format-patch', '-o', 'outgoing/', 'main..feature']],
      [['format-patch', '-ooutgoing/', 'main..feature']],
      [['format-patch', '--output-directory=outgoing/', 'main..feature']],
      [['format-patch', '--output-directory', 'outgoing/', 'main..feature']],
      [['archive', '-o', 'release.tar', 'HEAD']],
      [['archive', '--output=release.tar', 'HEAD']],
   ])('reports %j at the recommended level', (args) => {
      expect(parseArgv(...args).vulnerabilities).toEqual(
         oneVulnerability('allowUnsafeOutputPath', 'recommended')
      );
   });

   it.each([
      [['diff', 'main...feature']],
      [['diff', '--output-indicator-new=>', 'main...feature']],
      [['format-patch', '--stdout', 'main..feature']],
      [['archive', 'HEAD']],
      [['commit', '-o', 'file.txt', '-m', 'only']],
   ])('permits %j', (args) => {
      expect(parseArgv(...args).vulnerabilities).toEqual(noVulnerabilities());
   });
});
