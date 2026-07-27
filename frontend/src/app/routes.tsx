import { createBrowserRouter } from "react-router";
import LandingPage    from "./landing/LandingPage";
import Specimen       from "./pages/Specimen";
import { LoginPage, RegisterPage } from "./auth/AuthPage";
import DashboardPage  from "./dashboard/DashboardPage";
import SearchPage     from "./search/SearchPage";

function NotFound() {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "100vh", gap: "16px", fontFamily: "'IBM Plex Sans Arabic', sans-serif", color: "var(--forest)", background: "var(--paper)" }}>
      <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: "5rem", fontWeight: 600, color: "var(--line-strong)", lineHeight: 1 }}>404</span>
      <p style={{ fontSize: "1.05rem", color: "var(--slate)", margin: 0 }}>Page not found.</p>
      <a href="/" style={{ fontFamily: "'Readex Pro', sans-serif", fontSize: "1rem", color: "var(--forest)", fontWeight: 600, textUnderlineOffset: "3px" }}>← Back to home</a>
    </div>
  );
}

export const router = createBrowserRouter([
  { path: "/",          Component: LandingPage  },
  { path: "/specimen",  Component: Specimen     },
  { path: "/login",      Component: LoginPage     },
  { path: "/register",  Component: RegisterPage  },
  { path: "/dashboard", Component: DashboardPage },
  { path: "/search",    Component: SearchPage    },
  { path: "*",          Component: NotFound      },
]);
