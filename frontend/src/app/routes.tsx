import { createBrowserRouter, Navigate } from "react-router";
import { AppLayout } from "../components/layout/AppLayout";
import { PublicLayout } from "../components/layout/PublicLayout";
import { DevStub } from "./stubs/DevStub";

import { LoginPage, RegisterPage } from "./auth/AuthPage";
import { RequireAuth, RequireRole } from "../auth/AuthGuards";

import ProfilePage from "./profile/ProfilePage";

//dev4-dazai-front
import { ReceptionLayout } from "./reception/ReceptionLayout";
import ReceptionTodayPage from "./reception/ReceptionTodayPage";
import ReceptionReviewsPage from "./reception/ReceptionReviewsPage";
import ReceptionQueuePage from "./reception/ReceptionQueuePage";
import ReceptionVisitsPage from "./reception/ReceptionVisitsPage";
import ReceptionMessagesPage from "./reception/ReceptionMessagesPage";

// Dev 5 pages
import LandingPage from "./landing/LandingPage";
import PrivacyPolicy from "./legal/PrivacyPolicy";
import TermsOfService from "./legal/TermsOfService";
import NotificationCenter from "./notifications/NotificationCenter";
import AdminDashboard from "./admin/AdminDashboard";
import AnalyticsPage from "./admin/AnalyticsPage";
import AuditLogPage from "./admin/AuditLogPage";
import ClinicSettingsPage from "./admin/ClinicSettingsPage";
import { InlineState } from "../components/ui/InlineState";

import SettingsPage from "./settings/SettingsPage";
import DoctorBoard from "./doctor/DoctorBoard";
import ConsultationPage from "./doctor/ConsultationPage";
import ConsultationsPage from "./doctor/ConsultationsPage";
import PatientsPage from "./doctor/PatientsPage";
import PatientPage from "./doctor/PatientPage";
import VisitSummaryPage, {
  VisitSummariesPage,
} from "./doctor/VisitSummaryPage";
import AdminUsersPage from "./admin/AdminUsersPage";
import AdminRolesPage from "./admin/AdminRolesPage";

function NotFound() {
  return (
    <InlineState
      type="404"
      action={{
        label: "← Back to home",
        onClick: () => (window.location.href = "/"),
      }}
    />
  );
}

export const router = createBrowserRouter([
  // ── Public routes ──
  {
    Component: PublicLayout,
    children: [
      { path: "/", Component: LandingPage },
      { path: "/privacy", Component: PrivacyPolicy },
      { path: "/terms", Component: TermsOfService },
      // Dev 1 — Authentication
      {
        path: "/login",
        Component: LoginPage,
      },
      {
        path: "/register",
        Component: RegisterPage,
      },
      {
        path: "/forgot-password",
        element: (
          <DevStub
            dev={1}
            page="Password reset"
            specId="pb4"
            description="Request → sent → new password. Three states of one route."
          />
        ),
      },
    ],
  },

  // ── Reception routes ──
  {
    element: (
      <RequireRole role={["receptionist", "admin"]} redirectTo="/dashboard" />
    ),
    children: [
      {
        Component: ReceptionLayout,
        children: [
          {
            path: "/reception",
            Component: ReceptionTodayPage,
          },
          {
            path: "/reception/reviews",
            Component: ReceptionReviewsPage,
          },
          {
            path: "/reception/queue",
            Component: ReceptionQueuePage,
          },
          {
            path: "/reception/messages",
            Component: ReceptionMessagesPage,
          },
          {
            path: "/reception/visits",
            Component: ReceptionVisitsPage,
          },
          {
            path: "/reception/reviews/:bookingId",
            lazy: async () => {
              const { default: Component } =
                await import("./reception/BookingReviewPage");

              return { Component };
            },
          },
        ],
      },
    ],
  },

  // ── Authenticated routes ──
  {
    /*every route in this group now require a valid authentication 
    if ure in devolopment and u wanna skip that replace the "element" with a component:**/

    //Component: AppLayout,
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),

    children: [
      // Dev 3 — Patient
      {
        element: <RequireRole role="doctor" redirectTo="/dashboard" />,
        children: [
          { path: "/doctor", Component: DoctorBoard },
          { path: "/doctor/consultations", Component: ConsultationsPage },
          {
            path: "/doctor/consultations/:bookingId",
            Component: ConsultationPage,
          },
          { path: "/doctor/patients", Component: PatientsPage },
          { path: "/doctor/patients/:patientId", Component: PatientPage },
        ],
      },
      {
        element: <RequireRole role="patient" redirectTo="/doctor" />,
        children: [
          { path: "/visits", Component: VisitSummariesPage },
          { path: "/visits/:bookingId", Component: VisitSummaryPage },
        ],
      },
      {
        path: "/dashboard",
        element: (
          <DevStub
            dev={3}
            page="Patient Dashboard"
            specId="pt1"
            description="Next appointment card, document status, upcoming appointments list, and booking shortcut."
          />
        ),
      },
      {
        path: "/book",
        element: (
          <DevStub
            dev={3}
            page="Booking Wizard"
            specId="pt4a"
            description="5-step wizard: reason → resource → time → documents → review."
          />
        ),
      },
      {
        path: "/appointments",
        element: (
          <DevStub
            dev={3}
            page="Appointments"
            specId="pt6"
            description="Appointment list with status badges, filters, and appointment detail view."
          />
        ),
      },
      {
        path: "/documents",
        element: (
          <DevStub
            dev={3}
            page="Document Locker"
            specId="pt5"
            description="Uploaded documents with status (valid, illegible, expired), upload button, and per-booking grouping."
          />
        ),
      },
      // Dev 2 — Search & Resources
      {
        path: "/search",
        element: (
          <DevStub
            dev={2}
            page="Search & Discovery"
            specId="pt2"
            description="Search doctors and machines with filters for type, availability, and speciality."
          />
        ),
      },
      // Dev 4 — Queue & Chat
      {
        path: "/queue",
        element: (
          <DevStub
            dev={4}
            page="Live Queue & ETA"
            specId="pt7"
            description="Real-time queue position, ETA countdown, and 'YOU ARE NEXT' alert. Powered by WS /queue/:resourceId."
          />
        ),
      },
      {
        path: "/chat",
        element: (
          <DevStub
            dev={4}
            page="Chat with Reception"
            specId="pt9"
            description="Per-booking chat thread with reception for document validation. Supports file attachments."
          />
        ),
      },
      // Dev 5 — Notifications
      { path: "/notifications", Component: NotificationCenter },
      // Dev 1 — Profile & Settings
      {
        path: "/profile",
        Component: ProfilePage,
      },
      {
        path: "/settings",
        Component: SettingsPage,
      },
      // ── Admin routes ──
      {
        element: <RequireRole role="admin" redirectTo="/dashboard" />,
        children: [
          {
            path: "/admin",
            Component: AdminDashboard,
          },
          {
            path: "/admin/users",
            Component: AdminUsersPage,
          },
          {
            path: "/admin/roles",
            Component: AdminRolesPage,
          },
          {
            path: "/admin/organizations",
            element: (
              <DevStub
                dev={2}
                page="Organizations"
                specId="ad4"
                description="Clinic and organization management — members, contact info, operating hours."
              />
            ),
          },
          {
            path: "/admin/resources",
            element: (
              <DevStub
                dev={2}
                page="Doctors & Machines"
                specId="ad5"
                description="Resource CRUD — add/edit doctors and machines, set average service time, and status."
              />
            ),
          },
          {
            path: "/admin/schedules",
            element: (
              <DevStub
                dev={2}
                page="Schedule Management"
                specId="adx6"
                description="Weekly schedule grid per resource, exception management, and collision resolution."
              />
            ),
          },
          {
            path: "/admin/analytics",
            Component: AnalyticsPage,
          },
          {
            path: "/admin/audit",
            Component: AuditLogPage,
          },
          {
            path: "/admin/settings",
            Component: ClinicSettingsPage,
          },
        ],
      },
    ],
  },
  { path: "*", element: <NotFound /> },
]);
