export function getPageCount(items, pageSize) {
  const size = Math.max(1, Math.floor(Number(pageSize) || 1));
  return Math.max(1, Math.ceil(items.length / size));
}

export function normalizePage(page, pageCount) {
  const lastPage = Math.max(1, Math.floor(Number(pageCount) || 1));
  const requestedPage = Math.floor(Number(page) || 1);
  return Math.min(lastPage, Math.max(1, requestedPage));
}

export function getPageItems(items, page, pageSize) {
  const size = Math.max(1, Math.floor(Number(pageSize) || 1));
  const currentPage = Math.max(1, Math.floor(Number(page) || 1));
  const start = (currentPage - 1) * size;
  return items.slice(start, start + size);
}
