export const MESSAGE_PAGE_SIZE = 50;

export function splitMessagePage<T extends { id: string }>(newestFirst: T[]) {
  const page = newestFirst.slice(0, MESSAGE_PAGE_SIZE);
  return {
    messages: page.reverse(),
    nextCursor: newestFirst.length > MESSAGE_PAGE_SIZE ? page[0].id : null,
  };
}
