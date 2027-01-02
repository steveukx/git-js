import type { ChildProcess, SpawnOptions } from 'child_process';

import type { GitExecutorResult, ResponseDecoder } from '../types';

export type SimpleGitTaskPluginContext = {
   readonly method: string;
   readonly commands: string[];
   /** Environment variables supplied through `.env()` on the executor - not the ambient environment. */
   readonly env: NodeJS.ProcessEnv;
   /** Content to write to stdIn for just this task, can be overridden with the `input` plugin. */
   readonly input: string | Buffer | undefined;
};

export interface SimpleGitPluginTypes {
   'spawn.args': {
      data: string[];
      context: SimpleGitTaskPluginContext & {
         env: Record<string, string | undefined>;
      };
   };
   'spawn.binary': {
      data: string;
      context: SimpleGitTaskPluginContext & {};
   };
   'spawn.options': {
      data: Partial<SpawnOptions>;
      context: SimpleGitTaskPluginContext & {};
   };
   'spawn.before': {
      data: void;
      context: SimpleGitTaskPluginContext & {
         kill(reason: Error): void;
      };
   };
   'spawn.after': {
      data: void;
      context: SimpleGitTaskPluginContext & {
         spawned: ChildProcess;
         close(exitCode: number, reason?: Error): void;
         kill(reason: Error): void;
      };
   };
   /**
    * Converts output from the child process to a string. Called for each non-empty output being
    * converted, when no plugin returns a string the output is treated as `utf-8`.
    */
   'task.decode': {
      data: Buffer | string;
      context: SimpleGitTaskPluginContext & {};
   };
   'task.error': {
      data: { error?: Error };
      context: SimpleGitTaskPluginContext & GitExecutorResult & { decode: ResponseDecoder };
   };
}

export type SimpleGitPluginType = keyof SimpleGitPluginTypes;

export interface SimpleGitPlugin<T extends SimpleGitPluginType> {
   action(
      data: SimpleGitPluginTypes[T]['data'],
      context: SimpleGitPluginTypes[T]['context']
   ): typeof data;

   type: T;
}
