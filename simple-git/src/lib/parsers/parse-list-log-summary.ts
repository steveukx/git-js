import type { ListLogLine, LogResult } from '../../typings';
import { LogFormat } from '../args/log-format';
import { toLinesWithContent } from '../utils';
import { getDiffParser } from './parse-diff-summary';

/*
 * ASCII control characters are represented by the same byte in all of the character sets `git` output
 * can be encoded with, so are matched irrespective of the `encoding` used to read the response.
 */
export const START_BOUNDARY = '\x1e\x1e\x1e\x1e\x1e\x1e ';

export const COMMIT_BOUNDARY = ' \x1e\x1e';

export const SPLITTER = ' \x1f ';

const defaultFieldNames = ['hash', 'date', 'message', 'refs', 'author_name', 'author_email'];

function lineBuilder(tokens: string[], fields: string[]): any {
   return fields.reduce(
      (line, field, index) => {
         line[field] = tokens[index] || '';
         return line;
      },
      Object.create({ diff: null }) as any
   );
}

export function createListLogSummaryParser<T = any>(
   splitter = SPLITTER,
   fields = defaultFieldNames,
   logFormat = LogFormat.NONE
) {
   const parseDiffResult = getDiffParser(logFormat);

   return function (stdOut: string): LogResult<T> {
      const all: ReadonlyArray<T & ListLogLine> = toLinesWithContent(
         stdOut.trim(),
         false,
         START_BOUNDARY
      ).map(function (item) {
         const lineDetail = item.split(COMMIT_BOUNDARY);
         const listLogLine: T & ListLogLine = lineBuilder(lineDetail[0].split(splitter), fields);

         if (lineDetail.length > 1 && lineDetail[1].trim()) {
            listLogLine.diff = parseDiffResult(lineDetail[1]);
         }

         return listLogLine;
      });

      return {
         all,
         latest: (all.length && all[0]) || null,
         total: all.length,
      };
   };
}
