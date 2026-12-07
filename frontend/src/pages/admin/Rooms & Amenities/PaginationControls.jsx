export default function PaginationControls({ page, pageCount, onPageChange, label }) {
  const isSinglePage = pageCount <= 1;

  return (
    <nav
      className={`rooms-pagination${isSinglePage ? " is-single-page" : ""}`}
      aria-label={`${label} pagination`}
      aria-hidden={isSinglePage}
    >
      <button
        type="button"
        className="rooms-page-button"
        aria-label="Previous page"
        onClick={() => onPageChange(page - 1)}
        disabled={page <= 1 || isSinglePage}
      >
        Previous
      </button>
      <span className="rooms-page-indicator" aria-live="polite">
        Page {page} of {pageCount}
      </span>
      <button
        type="button"
        className="rooms-page-button"
        aria-label="Next page"
        onClick={() => onPageChange(page + 1)}
        disabled={page >= pageCount || isSinglePage}
      >
        Next
      </button>
    </nav>
  );
}
