import type { ResponseDecoder, TaskResponseFormat } from '../types';

export class GitOutputStreams<T extends TaskResponseFormat = Buffer> {
   constructor(
      public readonly stdOut: T,
      public readonly stdErr: T
   ) {}

   asStrings(this: GitOutputStreams<Buffer>, decode: ResponseDecoder): GitOutputStreams<string> {
      return new GitOutputStreams(decode(this.stdOut), decode(this.stdErr));
   }
}
