import { createBrowserRouter } from "react-router";
import { AppLayout } from "../components/layout/AppLayout";
import { PublicLayout } from "../components/layout/PublicLayout";
import { RouteLoading } from "../components/layout/RouteLoading";
import { RequireAuth, RequireRole } from "../auth/AuthGuards";
import { adminRoutes } from "./admin/admin.routes";

import LoginPage from "./auth/LoginPage";
import RegisterPage from "./auth/RegisterPage";
import { ForgotPasswordPage, ResetPasswordPage } from "./auth/PasswordRecoveryPage";

import AppointmentsPage from "./appointments/AppointmentsPage";
import BookingPage from "./booking/BookingPage";
import DashboardPage from "./dashboard/DashboardPage";
import SearchPage from "./search/SearchPage";
import PatientMessagesPage from "./messages/PatientMessagesPage";

import LandingPage from "./landing/LandingPage";
import PrivacyPolicy from "./legal/PrivacyPolicy";
import TermsOfService from "./legal/TermsOfService";
import SystemErrorPage, { RouteErrorPage } from "./errors/SystemErrorPage";

import NotificationCenter from "./notifications/NotificationCenter";
import ProfilePage from "./profile/ProfilePage";
import SettingsPage from "./settings/SettingsPage";

import DoctorBoard from "./doctor/DoctorBoard";
import ConsultationPage from "./doctor/ConsultationPage";
import ConsultationsPage from "./doctor/ConsultationsPage";
import PatientsPage from "./doctor/PatientsPage";
import PatientPage from "./doctor/PatientPage";
import VisitSummaryPage from "./doctor/VisitSummaryPage";

import { ReceptionLayout } from "./reception/ReceptionLayout";
import ReceptionTodayPage from "./reception/ReceptionTodayPage";
import ReceptionReviewsPage from "./reception/ReceptionReviewsPage";
import ReceptionQueuePage from "./reception/ReceptionQueuePage";
import ReceptionVisitsPage from "./reception/ReceptionVisitsPage";
import ReceptionMessagesPage from "./reception/ReceptionMessagesPage";

function NotFound() {
  return <SystemErrorPage status={404} />;
}

export const router = createBrowserRouter([

  {
    Component: PublicLayout,
    ErrorBoundary: RouteErrorPage,
    children: [
      { path: "/", Component: LandingPage },
      { path: "/privacy", Component: PrivacyPolicy },
      { path: "/terms", Component: TermsOfService },
      { path: "/401", element: <SystemErrorPage status={401} /> },
      { path: "/403", element: <SystemErrorPage status={403} /> },
      { path: "/404", element: <SystemErrorPage status={404} /> },
      { path: "/500", element: <SystemErrorPage status={500} /> },

      {
        path: "/login",
        Component: LoginPage,
      },
      {
        path: "/register",
        Component: RegisterPage,
      },
      { path: "/forgot-password", Component: ForgotPasswordPage },
      { path: "/reset-password", Component: ResetPasswordPage },
    ],
  },

  {
    HydrateFallback: RouteLoading,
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

  {
    HydrateFallback: RouteLoading,
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    ErrorBoundary: RouteErrorPage,

    children: [

      {
        element: <RequireRole role="doctor" />,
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
        element: <RequireRole role="patient" />,
        children: [
          { path: "/dashboard", Component: DashboardPage },
          { path: "/book", Component: BookingPage },
          { path: "/appointments", Component: AppointmentsPage },
          {
            path: "/visits",
            element: <AppointmentsPage initialTab="visits" />,
          },
          { path: "/visits/:bookingId", Component: VisitSummaryPage },
          {
            path: "/documents",
            element: <AppointmentsPage initialTab="documents" />,
          },

          { path: "/search", Component: SearchPage },
          {
            path: "/chat",
            Component: PatientMessagesPage,
          },
        ],
      },

      { path: "/notifications", Component: NotificationCenter },

      {
        path: "/profile",
        Component: ProfilePage,
      },
      {
        path: "/settings",
        Component: SettingsPage,
      },

      {
        element: <RequireRole role="admin" />,
        children: adminRoutes,
      },
    ],
  },
  { path: "*", element: <NotFound /> },
]);

