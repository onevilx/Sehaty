import React, { useState, useEffect, useRef, useMemo } from "react";
import { Search, Clock, ChevronRight, ChevronLeft, X } from "lucide-react";
import { AppHeader, useLang, useTheme, F } from "../components/AppHeader";
import type { Lang } from "../components/AppHeader";

// ── Animations ────────────────────────────────────────────────────────────────

const ANIM_CSS = `
@keyframes sehaty-skeleton {
  0%,100% { opacity:.4 } 50% { opacity:.9 }
}
`;

function injectAnim() {
  if (!document.getElementById("sehaty-search-anim")) {
    const s = document.createElement("style");
    s.id = "sehaty-search-anim";
    s.textContent = ANIM_CSS;
    document.head.appendChild(s);
  }
}

// ── Types ─────────────────────────────────────────────────────────────────────

type ResourceType   = "doctor" | "machine";
type ResourceStatus = "available" | "busy" | "out-of-service";
type FilterType     = "all" | "doctors" | "machines";
type SortType       = "soonest" | "name";
type UiState        = "normal" | "loading" | "no-results" | "filtered-empty" | "error";

interface Resource {
  id: string;
  initials: string;
  name: Record<Lang, string>;
  specialty: Record<Lang, string>;
  type: ResourceType;
  status: ResourceStatus;
  nextSlot: string;
  avgVisitMin: number;
  outUntil?: Record<Lang, string>;
}

// ── Data ──────────────────────────────────────────────────────────────────────

const RESOURCES: Resource[] = [
  {
    id: "r1", initials: "AB", type: "doctor", status: "available",
    name:      { en: "Dr. Amina Benali",  fr: "Dr. Amina Benali",  ar: "د. أمينة بنعلي"  },
    specialty: { en: "General medicine",  fr: "Médecine générale", ar: "طب عام"           },
    nextSlot: "10:30", avgVisitMin: 15,
  },
  {
    id: "r2", initials: "KO", type: "doctor", status: "busy",
    name:      { en: "Dr. Karim Ouali",   fr: "Dr. Karim Ouali",   ar: "د. كريم أوعلي"   },
    specialty: { en: "Cardiology",         fr: "Cardiologie",        ar: "قلبية"            },
    nextSlot: "14:00", avgVisitMin: 20,
  },
  {
    id: "r3", initials: "NT", type: "doctor", status: "available",
    name:      { en: "Dr. Nadia Tazi",    fr: "Dr. Nadia Tazi",    ar: "د. نادية الطازي" },
    specialty: { en: "Paediatrics",        fr: "Pédiatrie",          ar: "أطفال"            },
    nextSlot: "11:00", avgVisitMin: 18,
  },
  {
    id: "r4", initials: "RS", type: "machine", status: "out-of-service",
    name:      { en: "Radiology / Scanner",      fr: "Radiologie / Scanner",     ar: "الأشعة / سكانر"      },
    specialty: { en: "Medical imaging",           fr: "Imagerie médicale",         ar: "التصوير الطبي"       },
    nextSlot: "—", avgVisitMin: 30,
    outUntil: { en: "Out of service until Thursday", fr: "Hors service jusqu'à jeudi", ar: "خارج الخدمة حتى الخميس" },
  },
  {
    id: "r5", initials: "LA", type: "machine", status: "available",
    name:      { en: "Laboratory",          fr: "Laboratoire",         ar: "المختبر"            },
    specialty: { en: "Blood analysis",      fr: "Analyses sanguines",  ar: "تحاليل الدم"        },
    nextSlot: "09:45", avgVisitMin: 10,
  },
  {
    id: "r6", initials: "EC", type: "machine", status: "busy",
    name:      { en: "Echography",          fr: "Échographie",         ar: "الصدى الطبي"       },
    specialty: { en: "Ultrasound imaging",  fr: "Imagerie échographique", ar: "تصوير بالموجات الصوتية" },
    nextSlot: "15:30", avgVisitMin: 25,
  },
];

// ── Strings ───────────────────────────────────────────────────────────────────

const S = {
  en: {
    heading:    "Find a resource",
    placeholder:"Search doctors, machines…",
    all: "All", doctors: "Doctors", machines: "Machines",
    sortLabel: "Sort:",
    sortSoonest: "Soonest", sortName: "Name",
    results: (n: number) => `${n} result${n === 1 ? "" : "s"}`,
    book: "Book", nextSlot: "Next:", avgVisit: (n: number) => `~${n} min`,
    available: "Available", busy: "Busy", outOfService: "Out of service",
    outUntil: (d: string) => d,
    noResults: (q: string) => `No results for "${q}"`,
    clearFilters: "Clear filters",
    filteredEmpty: (t: string) => `No ${t.toLowerCase()} found`,
    seeAll: (t: string) => `See all ${t.toLowerCase()}`,
    error: "Something went wrong.", tryAgain: "Try again",
    pageOf: (p: number, t: number) => `Page ${p} of ${t}`,
    prev: "‹", next: "›",
    demoLabel: "Demo",
  },
  fr: {
    heading:    "Trouver une ressource",
    placeholder:"Chercher médecins, machines…",
    all: "Tous", doctors: "Médecins", machines: "Machines",
    sortLabel: "Trier :",
    sortSoonest: "Plus tôt", sortName: "Nom",
    results: (n: number) => `${n} résultat${n === 1 ? "" : "s"}`,
    book: "Réserver", nextSlot: "Prochain :", avgVisit: (n: number) => `~${n} min`,
    available: "Disponible", busy: "Occupé", outOfService: "Hors service",
    outUntil: (d: string) => d,
    noResults: (q: string) => `Aucun résultat pour « ${q} »`,
    clearFilters: "Effacer les filtres",
    filteredEmpty: (t: string) => `Aucun·e ${t.toLowerCase()} trouvé·e`,
    seeAll: (t: string) => `Voir tous les ${t.toLowerCase()}`,
    error: "Une erreur s'est produite.", tryAgain: "Réessayer",
    pageOf: (p: number, t: number) => `Page ${p} sur ${t}`,
    prev: "‹", next: "›",
    demoLabel: "Démo",
  },
  ar: {
    heading:    "البحث عن مورد",
    placeholder:"ابحث عن أطباء أو أجهزة…",
    all: "الكل", doctors: "أطباء", machines: "أجهزة",
    sortLabel: "ترتيب:",
    sortSoonest: "أقرب وقت", sortName: "الاسم",
    results: (n: number) => `${n} نتيجة`,
    book: "حجز", nextSlot: "التالي:", avgVisit: (n: number) => `~${n} د`,
    available: "متاح", busy: "مشغول", outOfService: "خارج الخدمة",
    outUntil: (d: string) => d,
    noResults: (q: string) => `لا نتائج لـ "${q}"`,
    clearFilters: "مسح الفلاتر",
    filteredEmpty: (t: string) => `لا يوجد ${t}`,
    seeAll: (t: string) => `عرض كل ${t}`,
    error: "حدث خطأ ما.", tryAgain: "حاول مجدداً",
    pageOf: (p: number, t: number) => `صفحة ${p} من ${t}`,
    prev: "›", next: "‹",
    demoLabel: "عرض",
  },
};

// ── Bone / Skeleton ───────────────────────────────────────────────────────────

function Bone({ w = "100%", h = 14, r = 7 }: { w?: string | number; h?: number; r?: number }) {
  return (
    <div style={{
      width: w, height: h, borderRadius: r,
      background: "var(--line)", animation: "sehaty-skeleton 1.4s ease-in-out infinite",
    }} />
  );
}

function SkeletonResultCard() {
  return (
    <div style={{
      background: "var(--paper)", border: "1px solid var(--line)",
      borderRadius: "var(--radius-card)", padding: "16px",
      display: "flex", alignItems: "flex-start", gap: "12px",
    }}>
      <Bone w={44} h={44} r={22} />
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "8px" }}>
        <Bone w="55%" h={14} />
        <Bone w="35%" h={11} />
        <div style={{ display: "flex", gap: "8px", marginTop: "4px" }}>
          <Bone w="28%" h={11} />
          <Bone w="28%" h={11} />
        </div>
      </div>
      <Bone w={60} h={36} r={18} />
    </div>
  );
}

// ── ResultCard ────────────────────────────────────────────────────────────────

function ResultCard({
  resource, lang, s, dir,
}: {
  resource: Resource;
  lang: Lang;
  s: typeof S["en"];
  dir: "ltr" | "rtl";
}) {
  const oos  = resource.status === "out-of-service";
  const busy = resource.status === "busy";

  const statusColor = oos
    ? "var(--coral-ink)"
    : busy
    ? "var(--slate)"
    : "var(--spring)";

  const statusLabel = oos
    ? s.outOfService
    : busy
    ? s.busy
    : s.available;

  return (
    <div style={{
      background: "var(--paper)", border: "1px solid var(--line)",
      borderRadius: "var(--radius-card)", padding: "16px",
      display: "flex", alignItems: "flex-start", gap: "12px",
      opacity: oos ? 0.55 : 1,
      transition: "opacity 150ms",
    }}>
      {/* Avatar */}
      <div style={{
        width: "44px", height: "44px", borderRadius: "50%",
        background: oos ? "var(--fog)" : "var(--mint-pale)",
        border: `2px solid ${oos ? "var(--line)" : "var(--spring)"}`,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontFamily: F.mono, fontSize: "11px", fontWeight: 700,
        color: "var(--on-brand)", flexShrink: 0,
      }}>
        {resource.initials}
      </div>

      {/* Info */}
      <div style={{ flex: 1, minWidth: 0 }}>
        {/* Name + badge */}
        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "2px" }}>
          <span style={{ fontFamily: F.plex, fontSize: "15px", fontWeight: 700, color: "var(--forest)" }}>
            {resource.name[lang]}
          </span>
          <span style={{
            fontFamily: F.mono, fontSize: "10px", fontWeight: 700,
            color: statusColor,
            background: oos
              ? "color-mix(in srgb, var(--coral-ink) 12%, transparent)"
              : busy
              ? "var(--fog)"
              : "color-mix(in srgb, var(--spring) 18%, transparent)",
            padding: "2px 7px", borderRadius: "var(--radius-pill)",
            letterSpacing: "0.04em", flexShrink: 0,
          }}>
            {statusLabel}
          </span>
        </div>
        <div style={{ fontFamily: F.plex, fontSize: "13px", color: "var(--slate)", marginBottom: "6px" }}>
          {resource.specialty[lang]}
        </div>

        {/* Out-of-service reason */}
        {oos && resource.outUntil && (
          <div style={{ fontFamily: F.plex, fontSize: "12px", color: "var(--coral-ink)", marginBottom: "6px", fontStyle: "italic" }}>
            {s.outUntil(resource.outUntil[lang])}
          </div>
        )}

        {/* Next slot + avg visit */}
        {!oos && (
          <div style={{ display: "flex", gap: "14px", flexWrap: "wrap" }}>
            <span style={{ fontFamily: F.plex, fontSize: "12px", color: "var(--slate)", display: "flex", alignItems: "center", gap: "4px" }}>
              <Clock size={11} aria-hidden="true" />
              {s.nextSlot} <strong style={{ color: "var(--forest)", fontWeight: 700 }}>{resource.nextSlot}</strong>
            </span>
            <span style={{ fontFamily: F.plex, fontSize: "12px", color: "var(--slate)" }}>
              {s.avgVisit(resource.avgVisitMin)}
            </span>
          </div>
        )}
      </div>

      {/* Book button */}
      <button
        type="button"
        disabled={oos || busy}
        style={{
          flexShrink: 0,
          height: "36px", padding: "0 16px",
          background: oos || busy ? "var(--fog)" : "var(--spring)",
          border: "none", borderRadius: "var(--radius-pill)",
          fontFamily: F.plex, fontSize: "13px", fontWeight: 700,
          color: oos || busy ? "var(--slate)" : "#0B3213",
          cursor: oos || busy ? "not-allowed" : "pointer",
          opacity: oos || busy ? 0.6 : 1,
        }}
      >
        {s.book}
      </button>
    </div>
  );
}

// ── Pagination ────────────────────────────────────────────────────────────────

function Pagination({
  page, total, onPage, s, dir,
}: {
  page: number; total: number;
  onPage: (p: number) => void;
  s: typeof S["en"];
  dir: "ltr" | "rtl";
}) {
  const pages = Array.from({ length: total }, (_, i) => i + 1);
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", flexWrap: "wrap", padding: "12px 0" }}>
      <button type="button" disabled={page === 1} onClick={() => onPage(page - 1)}
        style={{
          width: "32px", height: "32px", borderRadius: "var(--radius-pill)",
          background: "var(--fog)", border: "1px solid var(--line)",
          fontFamily: F.mono, fontSize: "14px", fontWeight: 700,
          color: "var(--forest)", cursor: page === 1 ? "not-allowed" : "pointer",
          opacity: page === 1 ? 0.35 : 1,
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
        {s.prev}
      </button>
      {pages.map(p => (
        <button key={p} type="button" onClick={() => onPage(p)}
          style={{
            width: "32px", height: "32px", borderRadius: "var(--radius-pill)",
            background: p === page ? "var(--spring)" : "var(--fog)",
            border: `1px solid ${p === page ? "var(--spring)" : "var(--line)"}`,
            fontFamily: F.mono, fontSize: "13px", fontWeight: 700,
            color: p === page ? "#0B3213" : "var(--forest)",
            cursor: "pointer",
          }}>
          {p}
        </button>
      ))}
      <button type="button" disabled={page === total} onClick={() => onPage(page + 1)}
        style={{
          width: "32px", height: "32px", borderRadius: "var(--radius-pill)",
          background: "var(--fog)", border: "1px solid var(--line)",
          fontFamily: F.mono, fontSize: "14px", fontWeight: 700,
          color: "var(--forest)", cursor: page === total ? "not-allowed" : "pointer",
          opacity: page === total ? 0.35 : 1,
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
        {s.next}
      </button>
      <span style={{ fontFamily: F.mono, fontSize: "11px", color: "var(--slate)", whiteSpace: "nowrap" }}>
        {s.pageOf(page, total)}
      </span>
    </div>
  );
}

// ── SearchPage ────────────────────────────────────────────────────────────────

const RESULTS_PER_PAGE = 4;

export default function SearchPage() {
  const { lang, setLang } = useLang();
  const { theme, toggle: toggleTheme } = useTheme();
  const [textScale, setTextScale] = useState(1);
  const [query, setQuery]           = useState("");
  const [debouncedQuery, setDQ]     = useState("");
  const [filter, setFilter]         = useState<FilterType>("all");
  const [sort, setSort]             = useState<SortType>("soonest");
  const [page, setPage]             = useState(1);
  const [uiState, setUiState]       = useState<UiState>("normal");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { injectAnim(); }, []);

  const dir = lang === "ar" ? "rtl" : "ltr";
  const s = S[lang];

  // Debounce query
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setDQ(query), 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query]);

  // Reset page on filter/query change
  useEffect(() => { setPage(1); }, [debouncedQuery, filter, sort]);

  const filtered = useMemo(() => {
    let list = RESOURCES;
    if (filter === "doctors")  list = list.filter(r => r.type === "doctor");
    if (filter === "machines") list = list.filter(r => r.type === "machine");
    if (debouncedQuery.trim()) {
      const q = debouncedQuery.toLowerCase();
      list = list.filter(r =>
        r.name[lang].toLowerCase().includes(q) ||
        r.specialty[lang].toLowerCase().includes(q)
      );
    }
    if (sort === "name") {
      list = [...list].sort((a, b) => a.name[lang].localeCompare(b.name[lang]));
    } else {
      list = [...list].sort((a, b) => {
        if (a.status === "out-of-service") return 1;
        if (b.status === "out-of-service") return -1;
        return a.nextSlot.localeCompare(b.nextSlot);
      });
    }
    return list;
  }, [debouncedQuery, filter, sort, lang]);

  const effectiveUiState: UiState = (() => {
    if (uiState === "loading") return "loading";
    if (uiState === "error")   return "error";
    if (filtered.length === 0 && debouncedQuery.trim()) return "no-results";
    if (filtered.length === 0 && filter !== "all")      return "filtered-empty";
    return "normal";
  })();

  const totalPages  = Math.max(1, Math.ceil(filtered.length / RESULTS_PER_PAGE));
  const pageItems   = filtered.slice((page - 1) * RESULTS_PER_PAGE, page * RESULTS_PER_PAGE);

  const filterLabel: Record<FilterType, string> = {
    all: s.all, doctors: s.doctors, machines: s.machines,
  };

  return (
    <div dir={dir} style={{ minHeight: "100vh", background: "var(--bg, var(--paper))" }}>
      <AppHeader
        lang={lang} setLang={setLang}
        dir={dir} theme={theme} toggleTheme={toggleTheme}
        textScale={textScale} setTextScale={setTextScale}
        notificationCount={0}
        patientInitials="SB"
      />

      {/* Sticky filter block */}
      <div style={{
        position: "sticky", top: "57px", zIndex: 100,
        background: "var(--paper)",
        borderBottom: "1px solid var(--line)",
        padding: "14px 16px 12px",
      }}>
        {/* Heading */}
        <h1 style={{
          fontFamily: F.tajawal ?? F.plex, fontSize: "20px", fontWeight: 800,
          color: "var(--forest)", margin: "0 0 12px",
        }}>
          {s.heading}
        </h1>

        {/* Search input */}
        <div style={{ position: "relative", marginBottom: "10px" }}>
          <Search
            size={16}
            aria-hidden="true"
            style={{
              position: "absolute",
              insetInlineStart: "16px",
              top: "50%", transform: "translateY(-50%)",
              color: "var(--slate)", pointerEvents: "none",
            }}
          />
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={s.placeholder}
            style={{
              width: "100%", height: "56px",
              paddingInlineStart: "46px",
              paddingInlineEnd: query ? "44px" : "16px",
              background: "var(--fog)", border: "1.5px solid var(--line)",
              borderRadius: "var(--radius-pill)",
              fontFamily: F.plex, fontSize: "15px", color: "var(--forest)",
              outline: "none", boxSizing: "border-box",
              transition: "border-color 150ms",
            }}
            onFocus={e => (e.target.style.borderColor = "var(--forest)")}
            onBlur={e  => (e.target.style.borderColor = "var(--line)")}
          />
          {query && (
            <button type="button" onClick={() => setQuery("")}
              aria-label="Clear search"
              style={{
                position: "absolute", insetInlineEnd: "14px",
                top: "50%", transform: "translateY(-50%)",
                background: "var(--line)", border: "none",
                borderRadius: "50%", width: "20px", height: "20px",
                display: "flex", alignItems: "center", justifyContent: "center",
                cursor: "pointer", padding: 0,
              }}>
              <X size={11} style={{ color: "var(--slate)" }} />
            </button>
          )}
        </div>

        {/* Filter chips */}
        <div style={{ display: "flex", gap: "6px", overflowX: "auto", paddingBottom: "2px", scrollbarWidth: "none" }}>
          {(["all","doctors","machines"] as FilterType[]).map(f => (
            <button key={f} type="button"
              onClick={() => setFilter(f)}
              aria-pressed={filter === f}
              style={{
                flexShrink: 0, height: "32px", padding: "0 14px",
                borderRadius: "var(--radius-pill)",
                background: filter === f ? "var(--spring)" : "var(--fog)",
                border: `1px solid ${filter === f ? "var(--spring)" : "var(--line)"}`,
                fontFamily: F.plex, fontSize: "13px", fontWeight: 600,
                color: filter === f ? "#0B3213" : "var(--forest)",
                cursor: "pointer", whiteSpace: "nowrap",
              }}>
              {filterLabel[f]}
            </button>
          ))}
        </div>

        {/* Sort + count row */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "10px" }}>
          <span style={{ fontFamily: F.mono, fontSize: "11px", color: "var(--slate)" }}>
            {effectiveUiState === "normal" ? s.results(filtered.length) : ""}
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span style={{ fontFamily: F.mono, fontSize: "11px", color: "var(--slate)" }}>{s.sortLabel}</span>
            {(["soonest","name"] as SortType[]).map(st => (
              <button key={st} type="button"
                onClick={() => setSort(st)}
                style={{
                  height: "26px", padding: "0 10px",
                  borderRadius: "var(--radius-pill)",
                  background: sort === st ? "var(--forest)" : "var(--fog)",
                  border: `1px solid ${sort === st ? "var(--forest)" : "var(--line)"}`,
                  fontFamily: F.mono, fontSize: "10px", fontWeight: 700,
                  color: sort === st ? "var(--paper)" : "var(--slate)",
                  cursor: "pointer",
                }}>
                {st === "soonest" ? s.sortSoonest : s.sortName}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main content */}
      <main style={{ maxWidth: "560px", margin: "0 auto", padding: "16px 16px 40px" }}>

        {/* Demo toolbar */}
        <div style={{
          marginBottom: "16px",
          background: "var(--fog)", border: "1px dashed var(--line-strong)",
          borderRadius: "10px", padding: "10px 12px",
          display: "flex", flexDirection: "column", gap: "8px",
        }}>
          <div style={{ fontFamily: F.mono, fontSize: "10px", fontWeight: 700, color: "var(--slate)", letterSpacing: "0.06em" }}>
            {s.demoLabel}
          </div>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
            {(["normal","loading","no-results","filtered-empty","error"] as UiState[]).map(st => (
              <button key={st} type="button"
                onClick={() => setUiState(st)}
                style={{
                  height: "26px", padding: "0 10px",
                  borderRadius: "var(--radius-pill)",
                  background: uiState === st ? "var(--spring)" : "var(--paper)",
                  border: `1px solid ${uiState === st ? "var(--spring)" : "var(--line)"}`,
                  color: uiState === st ? "#0B3213" : "var(--slate)",
                  fontFamily: F.mono, fontSize: "10px", fontWeight: 700,
                  cursor: "pointer", whiteSpace: "nowrap",
                }}>
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* Loading */}
        {effectiveUiState === "loading" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {Array.from({ length: 5 }).map((_, i) => <SkeletonResultCard key={i} />)}
          </div>
        )}

        {/* Error */}
        {effectiveUiState === "error" && (
          <div style={{ textAlign: "center", padding: "48px 16px", display: "flex", flexDirection: "column", alignItems: "center", gap: "12px" }}>
            <div style={{ fontSize: "40px" }}>⚠️</div>
            <p style={{ fontFamily: F.plex, fontSize: "15px", color: "var(--slate)", margin: 0 }}>{s.error}</p>
            <button type="button" onClick={() => setUiState("normal")}
              style={{
                height: "40px", padding: "0 20px",
                background: "var(--spring)", border: "none",
                borderRadius: "var(--radius-pill)",
                fontFamily: F.plex, fontSize: "14px", fontWeight: 700,
                color: "#0B3213", cursor: "pointer",
              }}>
              {s.tryAgain}
            </button>
          </div>
        )}

        {/* No results */}
        {effectiveUiState === "no-results" && (
          <div style={{ textAlign: "center", padding: "48px 16px", display: "flex", flexDirection: "column", alignItems: "center", gap: "12px" }}>
            <div style={{ fontSize: "40px" }}>🔍</div>
            <p style={{ fontFamily: F.plex, fontSize: "15px", color: "var(--slate)", margin: 0 }}>
              {s.noResults(debouncedQuery)}
            </p>
            <button type="button" onClick={() => { setQuery(""); setFilter("all"); }}
              style={{
                height: "36px", padding: "0 16px",
                background: "var(--fog)", border: "1px solid var(--line)",
                borderRadius: "var(--radius-pill)",
                fontFamily: F.plex, fontSize: "13px", fontWeight: 600,
                color: "var(--forest)", cursor: "pointer",
              }}>
              {s.clearFilters}
            </button>
          </div>
        )}

        {/* Filtered empty */}
        {effectiveUiState === "filtered-empty" && (
          <div style={{ textAlign: "center", padding: "48px 16px", display: "flex", flexDirection: "column", alignItems: "center", gap: "12px" }}>
            <div style={{ fontSize: "40px" }}>📂</div>
            <p style={{ fontFamily: F.plex, fontSize: "15px", color: "var(--slate)", margin: 0 }}>
              {s.filteredEmpty(filterLabel[filter])}
            </p>
            <button type="button" onClick={() => setFilter("all")}
              style={{
                height: "36px", padding: "0 16px",
                background: "var(--fog)", border: "1px solid var(--line)",
                borderRadius: "var(--radius-pill)",
                fontFamily: F.plex, fontSize: "13px", fontWeight: 600,
                color: "var(--forest)", cursor: "pointer",
              }}>
              {s.seeAll(s.all)}
            </button>
          </div>
        )}

        {/* Normal: result cards */}
        {effectiveUiState === "normal" && (
          <>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {pageItems.map(r => (
                <ResultCard key={r.id} resource={r} lang={lang} s={s} dir={dir} />
              ))}
            </div>
            {totalPages > 1 && (
              <Pagination page={page} total={totalPages} onPage={setPage} s={s} dir={dir} />
            )}
          </>
        )}
      </main>
    </div>
  );
}
