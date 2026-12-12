import { collectConfigAccess } from '../config/analyse-config';
import type { Flag } from '../flags/flags.helpers';
import { parseGlobalFlags } from '../flags/parse-global-flags';
import { type AmbiguousDoubleDash, parseTaskFlags } from '../flags/parse-task-flags';
import type { Vulnerability } from '../vulnerabilities/vulnerability.types';
import { vulnerabilityAnalysis } from '../vulnerabilities/vulnerability-analysis';
import type { ParsedArgv, ParsedFlag } from './parse-argv.types';
import { suffixPaths } from './suffix-paths';

/**
 * Parse the tokens that would be forwarded to a `git` child-process and
 * return a structured summary of what the invocation does. `pathspec()` values are analysed in the
 * position `git` receives them, after the `--`.
 */
export function parseArgv(...args: readonly unknown[]): ParsedArgv {
   const tokens = suffixPaths(args);
   const { flags, taskIndex } = parseGlobalFlags(tokens);

   const task = taskIndex < tokens.length ? String(tokens[taskIndex]).toLowerCase() : null;
   const taskTokens = task !== null ? tokens.slice(taskIndex + 1) : [];

   const nested = task === 'for-each-repo' ? splitNestedCommand(taskTokens) : undefined;
   const { positionals, pathspecs, smells, ambiguousDoubleDash } = parseTaskFlags(
      nested ? nested.options : taskTokens,
      task,
      flags
   );
   const config = collectConfigAccess(task, flags, positionals);
   const parsed: ParsedArgv = {
      task,
      flags: flags.map(toParsedFlag),
      paths: pathspecs,
      config,
      vulnerabilities: vulnerabilityList([
         ...(ambiguousDoubleDash ? [ambiguousDoubleDashVulnerability(ambiguousDoubleDash)] : []),
         ...vulnerabilityAnalysis(task, flags, config, positionals, taskTokens),
      ]),
      smells,
   };

   return nested?.command.length ? withNestedCommand(parsed, parseArgv(...nested.command)) : parsed;
}

/**
 * `git for-each-repo --config=<key> [--] <arguments>` runs `git <arguments>` in each repository. Its own options
 * end at the first argument that isn't an option, or at `--`.
 */
function splitNestedCommand(tokens: string[]) {
   for (let i = 0; i < tokens.length; i++) {
      if (tokens[i] === '--') {
         return { options: tokens.slice(0, i), command: tokens.slice(i + 1) };
      }
      if (!tokens[i].startsWith('-')) {
         return { options: tokens.slice(0, i), command: tokens.slice(i) };
      }
      if (tokens[i] === '--config') {
         i++;
      }
   }
   return { options: tokens, command: [] };
}

/**
 * The nested command's configuration, vulnerabilities, smells and paths are those of the whole command
 */
function withNestedCommand(parsed: ParsedArgv, nested: ParsedArgv): ParsedArgv {
   const smells = new Map(parsed.smells.map(({ type, tokens }) => [type, tokens]));
   for (const { type, tokens } of nested.smells) {
      smells.set(type, [...(smells.get(type) ?? []), ...tokens]);
   }

   return {
      ...parsed,
      paths: nested.paths,
      config: {
         read: [...parsed.config.read, ...nested.config.read],
         write: [...parsed.config.write, ...nested.config.write],
      },
      vulnerabilities: vulnerabilityList([...parsed.vulnerabilities, ...nested.vulnerabilities]),
      smells: [...smells].map(([type, tokens]) => ({ type, tokens })),
   };
}

function ambiguousDoubleDashVulnerability({ option, tokens }: AmbiguousDoubleDash): Vulnerability {
   return {
      category: 'allowAmbiguousDoubleDash',
      level: 'default',
      message: `Use of ${tokens.map((token) => `"${token}"`).join(', ')} after "${option} --" is not permitted without enabling allowAmbiguousDoubleDash, "${option}" may take the "--" as its value so they may be read as options`,
   };
}

function vulnerabilityList(vulnerabilities: Vulnerability[]) {
   return Object.defineProperty(vulnerabilities, 'vulnerabilities', {
      value: vulnerabilities,
   });
}

function toParsedFlag({ value, name }: Flag): ParsedFlag {
   return value !== undefined ? { name, value } : { name };
}
