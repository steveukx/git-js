import type { PullResult } from '../../typings';
import { GitResponseError } from '../errors/git-response-error';
import { parseMergeResult } from '../parsers/parse-merge';
import { parsePullErrorResult, parsePullResult } from '../parsers/parse-pull';
import type { Maybe, StringTask } from '../types';
import { bufferToString } from '../utils';

export function pullTask(
   remote: Maybe<string>,
   branch: Maybe<string>,
   customArgs: string[]
): StringTask<PullResult> {
   const commands: string[] = ['pull', ...customArgs];
   if (remote && branch) {
      commands.splice(1, 0, remote, branch);
   }

   return {
      commands,
      format: 'utf-8',
      parser(stdOut, stdErr): PullResult {
         return parsePullResult(stdOut, stdErr);
      },
      onError(result, _error, _done, fail) {
         const stdOut = bufferToString(result.stdOut);
         const stdErr = bufferToString(result.stdErr);

         const pullError = parsePullErrorResult(stdOut, stdErr);
         if (pullError) {
            return fail(new GitResponseError(pullError));
         }

         const merge = parseMergeResult(stdOut, stdErr);
         if (merge.failed) {
            return fail(new GitResponseError(merge));
         }

         fail(_error);
      },
   };
}
