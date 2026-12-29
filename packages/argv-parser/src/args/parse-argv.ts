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

   const { positionals, pathspecs, smells, ambiguousDoubleDash } = parseTaskFlags(
      taskTokens,
      task,
      flags
   );
   const config = collectConfigAccess(task, flags, positionals);

   return {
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
