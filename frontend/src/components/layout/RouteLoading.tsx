import { InlineState } from "../ui/InlineState";

/** Visible while React Router resolves an initial lazy route. */
export function RouteLoading() {
  return (
    <main aria-busy="true" role="status" aria-live="polite">
      <InlineState type="loading" />
    </main>
  );
}
