import React, { useState } from "react";
import { Link } from "react-router";
import { Button }  from "../components/ui/Button";
import { Input }   from "../components/ui/Input";
import { Badge }   from "../components/ui/badge";
import { Card }    from "../components/ui/card";
import { Chip }    from "../components/ui/Chip";
import { Avatar }  from "../components/ui/avatar";
import { Ticket }  from "../components/ui/Ticket";

type Dir   = "ltr" | "rtl";
type BgKey = "paper" | "fog" | "mint-pale" | "forest";

const BG_VALUE: Record<BgKey, string> = {
  "paper":     "var(--paper)",
  "fog":       "var(--fog)",
  "mint-pale": "var(--mint-pale)",
  "forest":    "var(--forest)",
};

const MONO:   React.CSSProperties = { fontFamily: "'IBM Plex Mono', monospace", fontVariantNumeric: "tabular-nums" };
const PLEX:   React.CSSProperties = { fontFamily: "'IBM Plex Sans Arabic', sans-serif" };
const READEX: React.CSSProperties = { fontFamily: "'Readex Pro', sans-serif" };

function SectionRule({ title }: { title: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "var(--space-4)", marginBottom: "var(--space-6)" }}>
      <span style={{ ...MONO, fontSize: "10px", letterSpacing: "0.14em", textTransform: "uppercase", color: "var(--slate)", whiteSpace: "nowrap" }}>
        {title}
      </span>
      <div style={{ flex: 1, height: "1px", background: "var(--line)" }} />
    </div>
  );
}

function SubLabel({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <p style={{ ...MONO, fontSize: "9px", color: "var(--slate)", letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: "var(--space-3)", ...style }}>
      {children}
    </p>
  );
}

function Cap({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <p style={{ ...MONO, fontSize: "9px", color: "var(--slate)", letterSpacing: "0.08em", marginTop: "var(--space-2)", textAlign: "center", ...style }}>
      {children}
    </p>
  );
}

function Row({ children, wrap = true, gap = "var(--space-4)", style }: { children: React.ReactNode; wrap?: boolean; gap?: string; style?: React.CSSProperties }) {
  return (
    <div style={{ display: "flex", flexWrap: wrap ? "wrap" : "nowrap", gap, alignItems: "flex-start", ...style }}>
      {children}
    </div>
  );
}

function Col({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "4px", ...style }}>
      {children}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ paddingBottom: "var(--space-12)" }}>
      <SectionRule title={title} />
      {children}
    </section>
  );
}

export default function Specimen() {
  const [dir,      setDir]      = useState<Dir>("ltr");
  const [ticketBg, setTicketBg] = useState<BgKey>("paper");
  const [loading,  setLoading]  = useState(false);

  return (
    <div dir={dir} style={{ background: "var(--mint-pale)", minHeight: "100vh" }}>

      {/* ── Sticky controls ── */}
      <div style={{ position: "sticky", top: 0, zIndex: 10, display: "flex", gap: "var(--space-4)", flexWrap: "wrap", alignItems: "center", padding: "var(--space-3) var(--space-6)", background: "var(--forest)", borderBottom: "1px solid color-mix(in srgb, var(--spring) 20%, transparent)" }}>
        <Link to="/" style={{ fontFamily: "'IBM Plex Sans Arabic', sans-serif", fontSize: "11px", color: "var(--slate)", textDecoration: "none", letterSpacing: "0.06em" }}>
          ← Landing
        </Link>
        <span style={{ ...MONO, fontSize: "11px", color: "var(--mint)", letterSpacing: "0.1em" }}>
          SEHATY UI — Design system specimen
        </span>
        <div style={{ display: "flex", gap: "var(--space-2)", marginInlineStart: "var(--space-2)" }}>
          {(["ltr", "rtl"] as Dir[]).map((d) => (
            <button
              key={d}
              onClick={() => setDir(d)}
              aria-pressed={dir === d}
              style={{ ...MONO, fontSize: "11px", letterSpacing: "0.08em", padding: "4px 10px", borderRadius: "var(--radius-pill)", border: "1px solid", cursor: "pointer", background: dir === d ? "var(--spring)" : "transparent", color: dir === d ? "var(--forest)" : "var(--mint)", borderColor: dir === d ? "var(--spring)" : "var(--slate)", transition: "all 0.15s" }}
            >
              {d.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* ── Content ── */}
      <div style={{ maxWidth: "1100px", margin: "0 auto", padding: "var(--space-12) var(--space-8) var(--space-16)" }}>

        <Section title="Button — 4 variants · 3 sizes · 5 states">
          <SubLabel>Variants (md)</SubLabel>
          <Row style={{ marginBottom: "var(--space-6)" }}>
            <Col><Button variant="primary">Prendre rendez-vous</Button><Cap>primary · spring/forest 8.65:1</Cap></Col>
            <Col><Button variant="secondary">Voir le dossier</Button><Cap>secondary</Cap></Col>
            <Col><Button variant="ghost">Annuler</Button><Cap>ghost</Cap></Col>
            <Col><Button variant="danger">Supprimer</Button><Cap>danger · coral-ink/paper 6.08:1</Cap></Col>
          </Row>
          <SubLabel>Sizes (primary)</SubLabel>
          <Row style={{ marginBottom: "var(--space-6)" }}>
            <Col><Button size="sm">Petit 40px</Button><Cap>sm · 40px visuel · tap 48px</Cap></Col>
            <Col><Button size="md">Moyen 48px</Button><Cap>md · 48px</Cap></Col>
            <Col><Button size="lg">Grand 56px</Button><Cap>lg · 56px</Cap></Col>
          </Row>
          <SubLabel>States</SubLabel>
          <Row>
            <Col><Button variant="primary">Défaut</Button><Cap>default</Cap></Col>
            <Col>
              <Button variant="primary" loading={loading} onClick={() => { setLoading(true); setTimeout(() => setLoading(false), 2500); }}>
                {loading ? "Chargement…" : "Tester le chargement"}
              </Button>
              <Cap>loading 2.5 s — largeur fixe</Cap>
            </Col>
            <Col><Button variant="primary"   disabled>Désactivé</Button><Cap>primary disabled</Cap></Col>
            <Col><Button variant="secondary" disabled>Désactivé</Button><Cap>secondary disabled</Cap></Col>
            <Col><Button variant="danger"    disabled>Désactivé</Button><Cap>danger disabled</Cap></Col>
          </Row>
        </Section>

        <Section title="Input — 5 states · contexte marocain">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "var(--space-6)" }}>
            <div><Input label="CIN" placeholder="AB123456" hint="Carte d'identité nationale — 8 caractères" /><Cap>empty + hint</Cap></div>
            <div><Input label="Date de naissance" defaultValue="1990-03-15" hint="AAAA-MM-JJ" /><Cap>filled</Cap></div>
            <div><Input label="Numéro de téléphone" placeholder="+212 6XX-XXXXXX" /><Cap>focus — tab pour activer</Cap></div>
            <div><Input label="Email" defaultValue="not-an-email" error="Adresse e-mail invalide. Ex : nom@domaine.ma" /><Cap>error — coral-ink #B3301C</Cap></div>
            <div><Input label="CIN" defaultValue="AB123456" disabled /><Cap>disabled</Cap></div>
          </div>
        </Section>

        <Section title="Badge — 4 variants · point + mot toujours présents">
          <Row style={{ marginBottom: "var(--space-4)" }}>
            <Col><Badge variant="neutral" label="En attente"  /><Cap>neutral</Cap></Col>
            <Col><Badge variant="go"      label="Prêt"        /><Cap>go</Cap></Col>
            <Col><Badge variant="hold"    label="En suspens"  /><Cap>hold</Cap></Col>
            <Col><Badge variant="bad"     label="Expiré"      /><Cap>bad</Cap></Col>
          </Row>
          <Row>
            <Badge variant="neutral" label="Brouillon"           />
            <Badge variant="go"      label="Actif"               />
            <Badge variant="hold"    label="1 document manquant" />
            <Badge variant="bad"     label="Rendez-vous manqué"  />
          </Row>
        </Section>

        <Section title="Card — 2 variants · bordure 1px --line garantie">
          <Row>
            <Col style={{ alignItems: "stretch", flex: 1, minWidth: "220px" }}>
              <Card>
                <p style={{ ...READEX, fontSize: "20px", lineHeight: "26px", fontWeight: 600, color: "var(--forest)" }}>Consultation générale</p>
                <p style={{ ...PLEX, fontSize: "15px", lineHeight: "24px", color: "var(--slate)", marginTop: "var(--space-2)" }}>Dr. Amina Benali · Dim 13 Jul, 10:30</p>
              </Card>
              <Cap>default</Cap>
            </Col>
            <Col style={{ alignItems: "stretch", flex: 1, minWidth: "220px" }}>
              <Card variant="highlighted">
                <p style={{ ...READEX, fontSize: "20px", lineHeight: "26px", fontWeight: 600, color: "var(--forest)" }}>Résultats de labo prêts</p>
                <p style={{ ...PLEX, fontSize: "15px", lineHeight: "24px", color: "var(--slate)", marginTop: "var(--space-2)" }}>Bilan sanguin · 3 fichiers</p>
              </Card>
              <Cap>highlighted — bg-mint-pale</Cap>
            </Col>
          </Row>
        </Section>

        <Section title="Chip — filtre / stat pill">
          <Row style={{ marginBottom: "var(--space-4)" }}>
            <Col><Chip label="Tous"        /><Cap>default</Cap></Col>
            <Col><Chip label="Cardiologie" selected /><Cap>selected</Cap></Col>
            <Col><Chip label="À venir"   dot="var(--spring)" /><Cap>dot · spring</Cap></Col>
            <Col><Chip label="En retard" dot="var(--coral)"  /><Cap>dot · coral</Cap></Col>
            <Col><Chip label="Radiologie" /><Cap>unselected</Cap></Col>
            <Col><Chip label="Pharmacie" selected dot="var(--amber)" /><Cap>selected + dot</Cap></Col>
          </Row>
          <Row>
            <Chip label="الكل" />
            <Chip label="القلبية" selected />
            <Chip label="قادم"   dot="var(--spring)" />
            <Chip label="متأخر"  dot="var(--coral)"  />
          </Row>
        </Section>

        <Section title="Avatar — 3 tailles · fond --mint · anneau --line-strong">
          <Row>
            <Col><Avatar initials="AB" size={32} /><Cap>32 · initiales</Cap></Col>
            <Col><Avatar initials="YA" size={40} /><Cap>40 · initiales</Cap></Col>
            <Col><Avatar initials="NT" size={56} /><Cap>56 · initiales</Cap></Col>
            <Col>
              <Avatar initials="AB" src="https://images.unsplash.com/photo-1594824476967-48c8b964273f?w=56&h=56&fit=crop&auto=format" alt="Dr. Amina Benali" size={56} />
              <Cap>56 · image</Cap>
            </Col>
            <Col>
              <Avatar initials="YA" src="https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=40&h=40&fit=crop&auto=format" alt="Youssef El Amrani" size={40} />
              <Cap>40 · image</Cap>
            </Col>
          </Row>
        </Section>

        {/* ─── TICKET ─── */}
        <section>
          <SectionRule title="Ticket — test de transparence de l'encoche" />
          <div style={{ background: BG_VALUE[ticketBg], borderRadius: "var(--radius-card)", padding: "var(--space-8)", transition: "background 0.2s" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)", flexWrap: "wrap", marginBottom: "var(--space-8)", paddingBottom: "var(--space-6)", borderBottom: "1px solid color-mix(in srgb, var(--slate) 30%, transparent)" }}>
              <span style={{ ...MONO, fontSize: "9px", letterSpacing: "0.12em", textTransform: "uppercase", color: ticketBg === "forest" ? "var(--mint)" : "var(--slate)" }}>
                Fond Ticket — l'encoche doit rester transparente sur les 4 surfaces
              </span>
              {(["paper", "fog", "mint-pale", "forest"] as BgKey[]).map((b) => (
                <button key={b} onClick={() => setTicketBg(b)} aria-pressed={ticketBg === b} title={b} style={{ display: "flex", alignItems: "center", gap: "6px", padding: "3px 10px 3px 6px", borderRadius: "var(--radius-pill)", border: `1px solid ${ticketBg === b ? "var(--spring)" : "color-mix(in srgb, var(--slate) 50%, transparent)"}`, background: ticketBg === b ? "color-mix(in srgb, var(--spring) 15%, transparent)" : "transparent", cursor: "pointer", transition: "all 0.15s" }}>
                  <span style={{ width: "10px", height: "10px", borderRadius: "50%", background: BG_VALUE[b], border: "1px solid color-mix(in srgb, var(--slate) 60%, transparent)", display: "block", flexShrink: 0 }} />
                  <span style={{ ...MONO, fontSize: "9px", letterSpacing: "0.08em", color: ticketBg === "forest" ? "var(--mint)" : "var(--slate)" }}>{b}</span>
                </button>
              ))}
            </div>

            <SubLabel style={{ color: "var(--slate)" }}>size="card" — 26cqw container-relative</SubLabel>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, 300px)", gap: "var(--space-6)", marginBottom: "var(--space-10)" }}>
              <div><Ticket size="card" variant="waiting"  resourceName="Médecine générale" ticketNumber="A047" /><Cap style={{ color: "var(--slate)" }}>waiting</Cap></div>
              <div><Ticket size="card" variant="in-queue" resourceName="Cardiologie" ticketNumber="C012" position={3} waitMinutes={14} /><Cap style={{ color: "var(--slate)" }}>in-queue</Cap></div>
              <div><Ticket size="card" variant="called"   resourceName="Pharmacie" ticketNumber="P088" room="2" /><Cap style={{ color: "var(--slate)" }}>called · light mode · forest fill</Cap></div>
              {/* Forced dark context — spring fill inversion */}
              <div data-theme="dark" style={{ background: "var(--paper)", borderRadius: "var(--radius-card)", padding: "var(--space-4)" }}>
                <Ticket size="card" variant="called" resourceName="Pharmacie" ticketNumber="P088" room="2" />
                <Cap style={{ color: "var(--mint)" }}>called · dark mode · spring fill</Cap>
              </div>
            </div>

            <SubLabel style={{ color: "var(--slate)" }}>size="board" — 34cqw container-relative · kiosque et tableau mural</SubLabel>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "var(--space-6)", marginBottom: "var(--space-10)" }}>
              <div><Ticket size="board" variant="in-queue" resourceName="Médecine générale" ticketNumber="A047" position={1} waitMinutes={3} /><Cap style={{ color: "var(--slate)" }}>board · in-queue</Cap></div>
              <div><Ticket size="board" variant="called"   resourceName="Cardiologie" ticketNumber="C012" room="3" /><Cap style={{ color: "var(--slate)" }}>board · called — "Go to room 3"</Cap></div>
            </div>

            <SubLabel style={{ color: "var(--slate)" }}>RTL — colonnes miroir · chiffres occidentaux · encoche et QR structurels</SubLabel>
            <div dir="rtl" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, 300px)", gap: "var(--space-6)" }}>
              <div><Ticket size="card" variant="in-queue" resourceName="طب عام"  ticketNumber="A047" position={3} waitMinutes={14} /><Cap style={{ color: "var(--slate)" }}>RTL · in-queue</Cap></div>
              <div><Ticket size="card" variant="called"   resourceName="صيدلية" ticketNumber="P088" room="2" /><Cap style={{ color: "var(--slate)" }}>RTL · called</Cap></div>
            </div>
          </div>
        </section>

      </div>

      <footer style={{ borderTop: "1px solid var(--line)", padding: "var(--space-4) var(--space-8)", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "var(--space-3)" }}>
        <span style={{ ...MONO, fontSize: "9px", color: "var(--slate)", letterSpacing: "0.1em" }}>SEHATY · MA · Button · Input · Badge · Card · Chip · Avatar · Ticket</span>
        <span style={{ ...PLEX, fontSize: "13px", color: "var(--slate)" }} dir="rtl">صحّتي — نظام التصميم · المغرب</span>
      </footer>
    </div>
  );
}
