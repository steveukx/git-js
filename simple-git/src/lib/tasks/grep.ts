import type { GrepResult, SimpleGit } from '../../typings';
import type { SimpleGitApi } from '../simple-git-api';
import {
   asNumber,
   forEachLineWithContent,
   getTrailingOptions,
   NULL,
   prefixedArray,
   trailingFunctionArgument,
} from '../utils';
import { configurationErrorTask } from './task';

const disallowedOptions = ['-h'];

const Query = Symbol('grepQuery');
const Trees = Symbol('grepTrees');

export interface GitGrepQuery extends Iterable<string> {
   /** Adds one or more terms to be grouped as an "and" to any other terms */
   and(...and: string[]): this;

   /** Adds one or more search terms - git.grep will "or" this to other terms */
   param(...param: string[]): this;

   /**
    * Searches one or more trees (eg: a branch, tag or commit) instead of the working tree,
    * equivalent to the `<tree>` arguments of `git grep`.
    */
   tree(...tree: string[]): this;
}

class GrepQuery implements GitGrepQuery {
   private [Query]: string[] = [];
   readonly [Trees]: string[] = [];

   *[Symbol.iterator]() {
      yield* this[Query];
      yield* this[Trees];
   }

   and(...and: string[]) {
      and.length && this[Query].push('--and', '(', ...prefixedArray(and, '-e'), ')');
      return this;
   }

   param(...param: string[]) {
      this[Query].push(...prefixedArray(param, '-e'));
      return this;
   }

   tree(...tree: string[]) {
      this[Trees].push(...tree);
      return this;
   }
}

/**
 * Creates a new builder for a `git.grep` query with optional params
 */
export function grepQueryBuilder(...params: string[]): GitGrepQuery {
   return new GrepQuery().param(...params);
}

function treesOf(query: GitGrepQuery): string[] {
   return query instanceof GrepQuery ? query[Trees] : [];
}

/**
 * When searching trees, git prefixes each file name with `<tree>:` - split the longest matching
 * tree from the start of the name to leave the file path.
 */
function splitTree(name: string, trees: string[]): { path: string; tree?: string } {
   const tree = [...trees]
      .sort((a, b) => b.length - a.length)
      .find((tree) => name.startsWith(`${tree}:`));

   return tree === undefined ? { path: name } : { path: name.slice(tree.length + 1), tree };
}

function parseGrep(grep: string, trees: string[]): GrepResult {
   const paths: GrepResult['paths'] = new Set<string>();
   const results: GrepResult['results'] = {};

   forEachLineWithContent(grep, (input) => {
      const [name, line, preview] = input.split(NULL);
      const { path, tree } = splitTree(name, trees);
      paths.add(path);
      (results[path] = results[path] || []).push({
         line: asNumber(line),
         path,
         preview,
         ...(tree !== undefined && { tree }),
      });
   });

   return {
      paths,
      results,
   };
}

export default function (): Pick<SimpleGit, 'grep'> {
   return {
      grep(this: SimpleGitApi, searchTerm: string | GitGrepQuery) {
         const then = trailingFunctionArgument(arguments);
         const options = getTrailingOptions(arguments);

         for (const option of disallowedOptions) {
            if (options.includes(option)) {
               return this._runTask(
                  configurationErrorTask(`git.grep: use of "${option}" is not supported.`),
                  then
               );
            }
         }

         if (typeof searchTerm === 'string') {
            searchTerm = grepQueryBuilder().param(searchTerm);
         }

         const trees = treesOf(searchTerm);
         const invalidTree = trees.find((tree) => !tree || tree.startsWith('-'));
         if (invalidTree !== undefined) {
            return this._runTask(
               configurationErrorTask(`git.grep: invalid tree "${invalidTree}"`),
               then
            );
         }

         const commands = ['grep', '--null', '-n', '--full-name', ...options, ...searchTerm];

         return this._runTask(
            {
               commands,
               format: 'utf-8',
               parser(stdOut) {
                  return parseGrep(stdOut, trees);
               },
            },
            then
         );
      },
   };
}
