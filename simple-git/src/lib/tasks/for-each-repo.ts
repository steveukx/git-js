import type { Response, SimpleGit } from '../../typings';
import type { SimpleGitApi } from '../simple-git-api';
import type { StringTask } from '../types';
import { filterString, trailingFunctionArgument } from '../utils';
import { configurationErrorTask, type EmptyTask, straightThroughStringTask } from './task';

export function forEachRepoTask(key: unknown, args: unknown): StringTask<string> | EmptyTask {
   if (typeof key !== 'string' || !key.trim()) {
      return configurationErrorTask(
         'git.forEachRepo requires the configuration key that lists the repositories'
      );
   }

   if (!Array.isArray(args) || !args.length || !args.every(filterString)) {
      return configurationErrorTask(
         'git.forEachRepo requires the git command to run in each repository as an array of strings'
      );
   }

   return straightThroughStringTask(['for-each-repo', `--config=${key}`, '--', ...args]);
}

export default function (): Pick<SimpleGit, 'forEachRepo'> {
   return {
      forEachRepo(this: SimpleGitApi, key: string, args: string[]): Response<string> {
         return this._runTask(forEachRepoTask(key, args), trailingFunctionArgument(arguments));
      },
   };
}
