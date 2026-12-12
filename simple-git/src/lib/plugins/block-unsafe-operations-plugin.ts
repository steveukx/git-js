import {
   type ArgvSmell,
   configKeyMatcher,
   isSafeConfigKey,
   parseArgv,
   parseEnv,
   type Vulnerability,
} from '@simple-git/argv-parser';

import { GitPluginError } from '../errors/git-plugin-error';
import { createLogger } from '../git-logger';
import type { SimpleGitPluginConfig } from '../types';
import { asArray } from '../utils';
import type { SimpleGitPlugin } from './simple-git-plugin';

const logger = createLogger('', 'plugin:unsafe');

/**
 * Environment variables that cannot be permitted by `allowEnvironment` alone, because the
 * configuration they carry cannot be checked against the `allowConfig` list.
 */
const OPAQUE_ENV_KEYS = new Set(['git_config_parameters']);

/** Config keys already warned about in this process, warnings are only emitted once per key. */
const warnedConfigKeys = new Set<string>();

/** Argument smells already warned about in this process, warnings are only emitted once per type. */
const warnedSmells = new Set<ArgvSmell['type']>();

export interface BlockUnsafeOperationsOptions {
   unsafe?: SimpleGitPluginConfig['unsafe'];
   allowConfig?: SimpleGitPluginConfig['allowConfig'];
   allowEnvironment?: SimpleGitPluginConfig['allowEnvironment'];
   strict: SimpleGitPluginConfig['strict'];
}

export function blockUnsafeOperationsPlugin({
   unsafe = {},
   allowConfig = [],
   allowEnvironment = [],
   strict,
}: BlockUnsafeOperationsOptions): SimpleGitPlugin<'spawn.args'> {
   const isAllowedConfig = configKeyMatcher(asKeyList(allowConfig));
   const allowedEnv = new Set(asKeyList(allowEnvironment, (key) => key.toLowerCase()));
   const recommended = unsafe.recommended === true || strict;

   /**
    * Vulnerabilities caught by the catch-all rules are only enforced once the `recommended`
    * checks are enabled (directly, or implied by `strict`).
    */
   function isEnforced(vulnerability: Vulnerability) {
      return vulnerability.level !== 'recommended' || recommended;
   }

   function isPermitted(vulnerability: Vulnerability) {
      if (unsafe[vulnerability.category] === true) {
         return true;
      }

      if (vulnerability.configKey !== undefined) {
         return isAllowedConfig(vulnerability.configKey);
      }

      if (vulnerability.envKey !== undefined) {
         return !OPAQUE_ENV_KEYS.has(vulnerability.envKey) && allowedEnv.has(vulnerability.envKey);
      }

      return false;
   }

   return {
      type: 'spawn.args',
      action(args, { env }) {
         const argv = parseArgv(...args);
         const environment = parseEnv(env ?? {}, process.env);
         const checked = new Set<string>();

         for (const smell of argv.smells) {
            if (smell.type === 'clustered-short-option') {
               if (unsafe.allowClusteredOptions === true) {
                  continue;
               }
               if (strict) {
                  throw new GitPluginError(
                     undefined,
                     'unsafe',
                     `Clustered short options (${smell.tokens.join(', ')}) are not permitted in strict mode without enabling allowClusteredOptions, write each option separately`
                  );
               }
            }
            warnSmell(smell);
         }

         for (const vulnerability of [...argv.vulnerabilities, ...environment.vulnerabilities]) {
            if (!isPermitted(vulnerability)) {
               // un-enforced config keys fall through to the unlisted config check below
               if (!isEnforced(vulnerability)) {
                  continue;
               }

               throw new GitPluginError(undefined, 'unsafe', blockedMessage(vulnerability));
            }

            if (vulnerability.configKey !== undefined) {
               checked.add(vulnerability.configKey);
            }
         }

         for (const { key } of [...argv.config.write, ...environment.config.write]) {
            if (checked.has(key) || isSafeConfigKey(key) || isAllowedConfig(key)) {
               continue;
            }

            if (strict) {
               throw new GitPluginError(
                  undefined,
                  'allowConfig',
                  `Configuring "${key}" is not permitted without adding it to the allowConfig option`
               );
            }

            warnUnlistedConfig(key);
         }

         return args;
      },
   };
}

/**
 * Options are typed as string arrays but come from user code at runtime, so may be any shape:
 * accept a single string or an array, ignoring `null`, `undefined` and empty entries.
 */
function asKeyList(input: unknown, map = (key: string) => key): string[] {
   return asArray(input ?? []).flatMap<string>((item) => {
      return map(String(item ?? '').trim()) || [];
   });
}

function blockedMessage({ message, configKey, envKey }: Vulnerability) {
   if (configKey !== undefined) {
      return `${message} or adding "${configKey}" to the allowConfig option`;
   }
   if (envKey !== undefined && !OPAQUE_ENV_KEYS.has(envKey)) {
      return `${message} or adding "${envKey.toUpperCase()}" to the allowEnvironment option`;
   }
   return message;
}

const SMELL_DESCRIPTIONS: Record<ArgvSmell['type'], string> = {
   'clustered-short-option': 'clustered short options',
   'option-after-double-dash': 'arguments starting with "-" after "--"',
   'repeated-double-dash': 'more than one "--"',
};

function warnSmell({ type, tokens }: ArgvSmell) {
   logger(`argument smell %s: %o`, type, tokens);
   if (warnedSmells.has(type)) {
      return;
   }

   warnedSmells.add(type);
   process.emitWarning(
      `simple-git: the arguments include ${SMELL_DESCRIPTIONS[type]} (${tokens.join(', ')}). This is often a ` +
         `sign of untrusted data being read by git as an option, check that it is intended.`,
      { code: 'SIMPLE_GIT_ARGUMENT_SMELL' }
   );
}

function warnUnlistedConfig(key: string) {
   logger(`config key %s is not in the allowConfig list`, key);
   if (warnedConfigKeys.has(key)) {
      return;
   }

   warnedConfigKeys.add(key);
   process.emitWarning(
      `simple-git: configuration key "${key}" is not in the list of known-safe keys. Add it to the ` +
         `allowConfig option to keep using it, it will be blocked by default in the next major version.`,
      { code: 'SIMPLE_GIT_UNLISTED_CONFIG' }
   );
}
