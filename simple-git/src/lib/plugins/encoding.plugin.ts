import { TextDecoder } from 'node:util';

import { GitPluginError } from '../errors/git-plugin-error';
import type { SimpleGitPluginConfig } from '../types';
import type { SimpleGitPlugin } from './simple-git-plugin';

function createDecoder(encoding: string) {
   try {
      // retain any byte order mark, consistent with the default handling of utf-8 content
      const decoder = new TextDecoder(encoding, { ignoreBOM: true });
      return (data: Buffer) => decoder.decode(data);
   } catch {
      throw new GitPluginError(undefined, 'encoding', `Unsupported encoding: "${encoding}"`);
   }
}

export function encodingPlugin(
   encoding: SimpleGitPluginConfig['encoding']
): SimpleGitPlugin<'task.decode'> {
   const decode = typeof encoding === 'function' ? encoding : createDecoder(encoding);

   return {
      type: 'task.decode',
      action(data, { commands }) {
         return typeof data === 'string' ? data : decode(data, [...commands]);
      },
   };
}
