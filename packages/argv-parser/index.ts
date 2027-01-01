export { parseArgv } from './src/args/parse-argv';
export type {
   ArgvSmell,
   ArgvSmellType,
   ConfigRead,
   ConfigScope,
   ConfigWrite,
   ParsedArgv,
   ParsedFlag,
} from './src/args/parse-argv.types';
export { suffixPaths } from './src/args/suffix-paths';
export {
   configKeyMatcher,
   isSafeConfigKey,
   SAFE_CONFIG_KEYS,
} from './src/config/config-allow-list';
export { isGitEnvKey, isGuardedEnvKey, parseEnv } from './src/env/parse-env';
export { forwardsPathsAsOptions, forwardsPathsTo } from './src/flags/forwarding-tasks';
export { refName } from './src/template/ref-name';
export { type RemoteProtocol, type RemoteUrlOptions, remoteUrl } from './src/template/remote-url';
export {
   GitTemplateError,
   isTemplateStringsArray,
   type ParsedTemplate,
   parseTemplate,
   type TemplateSmell,
   type TemplateSmellType,
   templateArgv,
} from './src/template/template-argv';
export { type TemplateArgvValue, TemplateValue } from './src/template/template-values';
export { type LazyText, lazyText } from './src/utils/lazy-text';
export type {
   Vulnerability,
   VulnerabilityCategory,
   VulnerabilityCategoryFlags,
   VulnerabilityLevel,
} from './src/vulnerabilities/vulnerability.types';
