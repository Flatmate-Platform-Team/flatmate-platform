export function orderedMatchPair(first: string, second: string): [string, string] {
  return first < second ? [first, second] : [second, first];
}
