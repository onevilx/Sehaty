import React from "react";
import { Outlet, Link } from "react-router";
import { LanguageSwitcher } from "../ui/LanguageSwitcher";

export function PublicLayout() {
  return (
    <div style={{ minHeight: "100vh" }}>
      <Outlet />
    </div>
  );
}

