import type { Flag } from '../flags/flags.helpers';
import type {
   Vulnerability,
   VulnerabilityCategory,
   VulnerabilityLevel,
} from './vulnerability.types';

export function* detectVulnerableFlags(
   task: null | string,
   flags: Flag[]
): Generator<Vulnerability> {
   for (const flag of flags) {
      for (const helper of preventUnsafeFlags) {
         const vulnerability = helper(task, flag);
         if (vulnerability) {
            yield vulnerability;
         }
      }
   }
}

interface PreventFlagOptions {
   /** Label to use in the error message in place of the matcher itself */
   name?: string;

   /** Sub-command that this rule never applies to, when the rule is otherwise used for all tasks */
   exceptTask?: string;

   /** Only match when the switch appears before the git sub-command */
   globalOnly?: boolean;

   /**
    * Only match when the switch was supplied with a value - without one switches
    * such as `--git-dir` and `--exec-path` are getters rather than setters.
    */
   withValue?: boolean;

   /** Level reported for a match, `recommended` rules are only enforced with the recommended checks */
   level?: VulnerabilityLevel;
}

function preventFlagBuilder(
   task: string | null,
   flag: string | RegExp,
   category: VulnerabilityCategory,
   {
      name = String(flag),
      exceptTask,
      globalOnly = false,
      withValue = false,
      level = 'default',
   }: PreventFlagOptions = {}
) {
   const regex = typeof flag === 'string' ? new RegExp(`\\s*${flag.toLowerCase()}`) : flag;
   const message = `Use of ${task ? `${task} with option ` : ''}${name} is not permitted without enabling ${category}`;

   return function preventFlag(currentTask: string | null, flag: Flag): Vulnerability | void {
      if (task && currentTask !== task) {
         return;
      }

      if (exceptTask && currentTask === exceptTask) {
         return;
      }

      if (globalOnly && !flag.isGlobal) {
         return;
      }

      if (withValue && flag.value === undefined) {
         return;
      }

      if (regex.test(flag.name)) {
         return {
            category,
            level,
            message,
         };
      }
   };
}

const pathTakingGlobal: PreventFlagOptions = { globalOnly: true, withValue: true };

const preventUnsafeFlags = [
   preventFlagBuilder(null, /--(upload|receive)-pack/, 'allowUnsafePack', {
      name: '--upload-pack or --receive-pack',
   }),
   preventFlagBuilder('clone', /^-\w*u/, 'allowUnsafePack'),
   preventFlagBuilder('clone', '--u', 'allowUnsafePack'),
   // `--exec` names the program run on the remote end of `push`, `send-pack`, `fetch-pack`, `archive` and
   // (undocumented) `ls-remote`, `rebase` uses it for a command run after each commit
   preventFlagBuilder(null, /^--exec$/, 'allowUnsafePack', {
      name: '--exec',
      exceptTask: 'rebase',
   }),
   // `git` accepts unambiguous abbreviations of long options, so `--ex` and `--exe` are `--exec`
   preventFlagBuilder('rebase', /^(-x|--ex(ec?)?)$/, 'allowUnsafeExec', { name: '-x or --exec' }),
   // `git filter-branch` runs the value of each of these through `eval`
   preventFlagBuilder(
      'filter-branch',
      /^--(setup|(env|tree|index|parent|msg|commit|tag-name)-filter)$/,
      'allowUnsafeExec',
      { name: '--setup or --<type>-filter' }
   ),

   // `git send-email` runs the value of each of these as a shell command. It reads its options with Perl's
   // Getopt::Long, which accepts unambiguous abbreviations (`--to-cm`, `--sendm`) and a single leading dash.
   preventFlagBuilder('send-email', /^--?(to-cm|cc-cm|hea|sendm)[a-z-]*(=|$)/, 'allowUnsafeExec', {
      name: '--to-cmd, --cc-cmd, --header-cmd or --sendmail-cmd',
   }),
   // `git difftool` runs the value of `-x` / `--extcmd` as the diff command. It passes options it doesn't
   // know on to `git diff`, so an abbreviation such as `--extc` is never read as `--extcmd`, and in a short
   // cluster `x` is only `-x` when it follows difftool's own switches (`-d`, `-g`, `-h`, `-y`): in `-tlinux`
   // it is part of the tool name, and a cluster such as `-px` is handed to `git diff` as a whole.
   preventFlagBuilder('difftool', /^(-[dghy]*x|--extcmd$)/, 'allowUnsafeExec', {
      name: '-x or --extcmd',
   }),

   // `git grep` configures a pager with `-O<cmd>` (potentially clustered as `-iO<cmd>`), or through the long-form
   // `--open-files-in-pager`. Without a value both use the configured pager, so are permitted.
   preventFlagBuilder('grep', /^-\w*O./, 'allowUnsafePager', { name: '-O' }),
   preventFlagBuilder('grep', '--open-files-in-pager', 'allowUnsafePager', { withValue: true }),

   // options that write their output to a path named in the command, enforced with the recommended checks:
   // `--output=<file>` is a diff option (`diff`, `log`, `show`, `format-patch`, ...) and an `archive` option,
   // `format-patch -o <dir>` / `--output-directory` and `archive -o <file>` are their short / directory forms.
   // `--output-indicator-*` are unrelated diff options and remain permitted.
   preventFlagBuilder(null, /^--output$/, 'allowUnsafeOutputPath', {
      name: '--output',
      level: 'recommended',
   }),
   preventFlagBuilder('format-patch', /^(-\w*o|--output-directory$)/, 'allowUnsafeOutputPath', {
      name: '-o or --output-directory',
      level: 'recommended',
   }),
   preventFlagBuilder('archive', /^-\w*o/, 'allowUnsafeOutputPath', {
      name: '-o',
      level: 'recommended',
   }),

   preventFlagBuilder(null, '--template', 'allowUnsafeTemplateDir'),
   preventFlagBuilder(null, '--exec-path', 'allowUnsafeExec', pathTakingGlobal),
   // `git` reads the configuration of whichever repository these name, so the
   // directory alone is enough to deliver config the argv guards never see
   preventFlagBuilder(null, '--git-dir', 'allowUnsafeConfigPaths', pathTakingGlobal),
   preventFlagBuilder(null, '--work-tree', 'allowUnsafeConfigPaths', pathTakingGlobal),
   preventFlagBuilder(null, /^-C$/, 'allowUnsafeConfigPaths', { ...pathTakingGlobal, name: '-C' }),
];
