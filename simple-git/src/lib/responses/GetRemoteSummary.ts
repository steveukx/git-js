import { forEachLineWithContent } from '../utils';

export interface RemoteWithoutRefs {
   name: string;
}

export interface RemoteWithRefs extends RemoteWithoutRefs {
   refs: {
      fetch: string;
      push: string;
   };
}

export function parseGetRemotes(text: string): RemoteWithoutRefs[] {
   const remotes: { [name: string]: RemoteWithoutRefs } = {};

   forEachRemote(text, (name) => (remotes[name] = { name }));

   return Object.values(remotes);
}

// The url can contain spaces, and in a partial clone the purpose is followed by the filter:
// `origin <tab> /path/to my/repo.git (fetch) [blob:none]`
const urlAndPurpose = /^(.+)\s\((fetch|push)\)(?:\s\[.*])?$/;

export function parseGetRemotesVerbose(text: string): RemoteWithRefs[] {
   const remotes: { [name: string]: RemoteWithRefs } = {};

   forEachRemote(text, (name, details) => {
      if (!Object.hasOwn(remotes, name)) {
         remotes[name] = {
            name: name,
            refs: { fetch: '', push: '' },
         };
      }

      const [, url, purpose] = urlAndPurpose.exec(details) || [];
      if (purpose && url) {
         remotes[name].refs[purpose as keyof RemoteWithRefs['refs']] = url;
      }
   });

   return Object.values(remotes);
}

function forEachRemote(text: string, handler: (name: string, details: string) => void) {
   forEachLineWithContent(text, (line) => {
      const [name] = line.split(/\s/, 1);
      handler(name, line.slice(name.length).trim());
   });
}
