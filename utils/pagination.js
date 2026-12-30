/**
 * Build pagination metadata for server-side paginated lists.
 *
 * @param {object} opts
 * @param {number|string} opts.page    requested page (1-based; clamped to range)
 * @param {number}        opts.perPage rows per page
 * @param {number}        opts.total   total row count (from a COUNT query)
 * @param {object}        [opts.query] extra query params to preserve in links (e.g. { q: 'foo' })
 * @returns {object} { page, perPage, total, totalPages, offset, from, to,
 *                     hasPrev, hasNext, prevUrl, nextUrl, firstUrl, lastUrl,
 *                     pages: [{ num, active, url }], showing }
 */
module.exports = function paginate({ page, perPage = 25, total = 0, query = {} } = {}) {
  perPage = Math.max(1, parseInt(perPage, 10) || 25);
  total = Math.max(0, parseInt(total, 10) || 0);

  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const current = Math.min(Math.max(1, parseInt(page, 10) || 1), totalPages);
  const offset = (current - 1) * perPage;
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + perPage, total);

  // sliding window of up to 5 page numbers centered on the current page
  const windowSize = 5;
  let start = Math.max(1, current - Math.floor(windowSize / 2));
  const end = Math.min(totalPages, start + windowSize - 1);
  start = Math.max(1, end - windowSize + 1);

  const link = (p) => {
    const params = new URLSearchParams();
    Object.entries(query || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') params.set(k, v);
    });
    params.set('page', p);
    return '?' + params.toString();
  };

  const pages = [];
  for (let p = start; p <= end; p++) pages.push({ num: p, active: p === current, url: link(p) });

  return {
    page: current, perPage, total, totalPages, offset, from, to,
    hasPrev: current > 1, hasNext: current < totalPages,
    prevUrl: link(current - 1), nextUrl: link(current + 1),
    firstUrl: link(1), lastUrl: link(totalPages),
    pages,
    showing: totalPages > 1, // whether to render the page-number nav
  };
};
