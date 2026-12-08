import { InlineState } from "../ui/InlineState";

export function RouteLoading() {
  return (
    <main aria-busy="true" role="status" aria-live="polite">
      <InlineState type="loading" />
    </main>
  );
}

