import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import * as Dialog from "@radix-ui/react-dialog";
import { usePatientTranslation } from "../../i18n/patient";
import { SButton } from "../../components/ui/SButton";
import searchIcon from "../../assets/find-care/search.svg";
import CareFilters from "./CareFilters";
import CareResourceCard from "./CareResourceCard";
import { useCareResources } from "./useCareResources";
import type { ResourceSort, ResourceTypeFilter } from "./search-types";
import "./search.css";

export default function SearchPage() {
  const { text, locale } = usePatientTranslation();
  const [params, setParams] = useSearchParams();
  const latestParams = useRef(params);
  useEffect(() => {
    latestParams.current = params;
  }, [params]);

  // Router URL updates do not queue like React state updates. Preserve rapid
  // filter/sort changes before navigation has finished rendering the first one.
  const updateParams = useCallback(
    (change: (next: URLSearchParams) => void, replace = false) => {
      const next = new URLSearchParams(latestParams.current);
      change(next);
      latestParams.current = next;
      setParams(next, { replace });
    },
    [setParams],
  );
  const query = params.get("q")?.trim() || "";
  const requestedType = params.get("type");
  const type: ResourceTypeFilter =
    requestedType === "DOCTOR" || requestedType === "MACHINE"
      ? requestedType
      : "";
  const sort: ResourceSort =
    params.get("sort") === "avgServiceMin" ? "avgServiceMin" : "name";
  const requestedPage = Number(params.get("page") || "1");
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1;
  const [input, setInput] = useState(query);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { result, loading, error, retry, pageSize } = useCareResources({
    query,
    type,
    sort,
    page,
  });

  // Browser back/forward restores the visible search as well as the API query.
  useEffect(() => setInput(query), [query]);

  useEffect(() => {
    if (input.trim() === query) return;
    const timer = window.setTimeout(() => {
      updateParams((next) => {
        if (input.trim()) next.set("q", input.trim());
        else next.delete("q");
        next.delete("page");
      }, true);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [input, query, updateParams]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 701px)");
    const closeOnDesktop = () => {
      if (media.matches) setFiltersOpen(false);
    };
    media.addEventListener("change", closeOnDesktop);
    return () => media.removeEventListener("change", closeOnDesktop);
  }, []);

  function changeFilter(key: "type" | "sort", value: string) {
    updateParams((next) => {
      if (value) next.set(key, value);
      else next.delete(key);
      next.delete("page");
    });
  }

  function changePage(nextPage: number) {
    updateParams((next) => {
      next.set("page", String(nextPage));
    });
  }

  function clearFilters() {
    setInput("");
    updateParams((next) => {
      for (const key of Array.from(next.keys())) next.delete(key);
    });
  }

  const total = result?.total ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  const filters = { type, sort, onChange: changeFilter };

  return (
    <section
      className="care-page"
      dir={locale.startsWith("ar") ? "rtl" : "ltr"}
      aria-labelledby="care-heading"
    >
      <header className="care-heading">
        <h1 id="care-heading">{text("Find Care")}</h1>
        <p>
          {text(
            "Choose a doctor or medical resource, then check the times that suit you.",
          )}
        </p>
      </header>

      <form
        className="care-search"
        role="search"
        onSubmit={(event) => event.preventDefault()}
      >
        <img src={searchIcon} alt="" aria-hidden="true" />
        <label className="care-sr-only" htmlFor="care-query">
          {text("Search for a doctor or resource")}
        </label>
        <input
          id="care-query"
          type="search"
          value={input}
          placeholder={text("Search for a doctor or resource")}
          onChange={(event) => setInput(event.target.value)}
        />
      </form>

      <div className="care-desktop-filters">
        <CareFilters {...filters} id="care-sort-desktop" />
      </div>
      <div className="care-results-heading">
        <p role="status" aria-live="polite">
          {loading
            ? text("Loading resources…")
            : error
              ? text("Resources unavailable")
              : text(
                  total === 1 ? "{{count}} resource" : "{{count}} resources",
                  { count: total },
                )}
        </p>
        <Dialog.Root open={filtersOpen} onOpenChange={setFiltersOpen}>
          <Dialog.Trigger asChild>
            <SButton variant="secondary" className="care-mobile-filter">
              {text("Filter & sort")}
            </SButton>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="care-filter-overlay" />
            <Dialog.Content
              className="care-filter-sheet"
              dir={locale.startsWith("ar") ? "rtl" : "ltr"}
            >
              <Dialog.Title>{text("Filter & sort")}</Dialog.Title>
              <Dialog.Description>
                {text("Choose a resource type and how to order the results.")}
              </Dialog.Description>
              <CareFilters {...filters} id="care-sort-mobile" />
              <Dialog.Close asChild>
                <SButton block>{text("Show results")}</SButton>
              </Dialog.Close>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>

      <div className="care-results" aria-busy={loading}>
        {loading && (
          <div className="care-loading" aria-hidden="true">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} />
            ))}
          </div>
        )}
        {error && (
          <div className="care-state" role="alert">
            <h2>{text("Resources could not be loaded.")}</h2>
            <p>{text("Check your connection and try again.")}</p>
            <SButton onClick={retry}>{text("Retry resources")}</SButton>
          </div>
        )}
        {!loading && !error && result?.items.length === 0 && (
          <div className="care-state">
            <h2>
              {text(
                query || type
                  ? "No matching resources"
                  : "No resources are available yet.",
              )}
            </h2>
            <p>
              {text(
                query || type
                  ? "Try another name or clear the filters."
                  : "Please check again later.",
              )}
            </p>
            {(query || type || page > 1) && (
              <SButton onClick={clearFilters}>{text("Clear filters")}</SButton>
            )}
          </div>
        )}
        {result && result.items.length > 0 && (
          <div className="care-grid">
            {result.items.map((resource) => (
              <CareResourceCard key={resource.id} resource={resource} />
            ))}
          </div>
        )}
      </div>

      {result && total > pageSize && (
        <nav className="care-pagination" aria-label={text("Resource pages")}>
          <SButton
            variant="secondary"
            disabled={page <= 1}
            onClick={() => changePage(page - 1)}
          >
            {text("Previous")}
          </SButton>
          <span>
            {text("Page {{page}} of {{pages}}", { page, pages: lastPage })}
          </span>
          <SButton
            variant="secondary"
            disabled={page >= lastPage}
            onClick={() => changePage(page + 1)}
          >
            {text("Next")}
          </SButton>
        </nav>
      )}
    </section>
  );
}
