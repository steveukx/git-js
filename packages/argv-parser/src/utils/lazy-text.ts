/** Text that is created the first time it is converted to a string, then reused. */
export interface LazyText {
   toString(): string;
}

export function lazyText(create: () => string): LazyText {
   let text: string | undefined;

   return {
      toString() {
         text ??= create();
         return text;
      },
   };
}
