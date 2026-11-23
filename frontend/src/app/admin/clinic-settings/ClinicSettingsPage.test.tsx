import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  it,
  vi,
} from "vitest";
import { ApiError } from "../../../api/api-client";
import i18n from "../../../i18n";
import ClinicSettingsPage from "./ClinicSettingsPage";
import type { ClinicSettings } from "./clinic-settings.types";
const denied = vi.hoisted(() => new Set<string>());
vi.mock("../../../auth/AuthContext", () => ({
  useAuth: () => ({
    hasPermission: (action: string, resource: string) =>
      !denied.has(`${action}:${resource}`),
  }),
}));
const mocks = vi.hoisted(() => ({ request: vi.fn(), reload: vi.fn() }));
vi.mock("../../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.request,
}));
vi.mock("../../../components/layout/AdminLayout", () => ({
  useAdminClinic: () => ({ reload: mocks.reload }),
}));
let clinic: ClinicSettings,
  readError: ApiError | null,
  writeError: ApiError | null,
  writeGate: Promise<void> | undefined;
let failAfterWrite = false,
  commitThenLose = false;
const writes = () =>
  mocks.request.mock.calls.filter(([, options]) => options?.method);
const oldScroll = HTMLElement.prototype.scrollIntoView;
beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
});
afterAll(() => {
  HTMLElement.prototype.scrollIntoView = oldScroll;
});
afterEach(cleanup);
beforeEach(async () => {
  denied.clear();
  await i18n.changeLanguage("en");
  clinic = {
    id: "clinic-main",
    name: "Maârif Medical",
    address: "Maârif, Casablanca, Morocco",
    phone: "+212 522 000 000",
    contactEmail: "contact@example.com",
    timezone: "Africa/Casablanca",
    defaultLanguage: "en",
  };
  readError = null;
  writeError = null;
  writeGate = undefined;
  failAfterWrite = false;
  commitThenLose = false;
  Object.defineProperty(navigator, "onLine", {
    value: true,
    configurable: true,
  });
  mocks.reload.mockReset().mockResolvedValue(undefined);
  mocks.request
    .mockReset()
    .mockImplementation(async (path: string, options?: RequestInit) => {
      expect(path).toBe("/clinic");
      if (options?.method) {
        if (writeGate) await writeGate;
        if (writeError) throw writeError;
        Object.assign(clinic, JSON.parse(String(options.body)));
        if (failAfterWrite) readError = new ApiError("Unavailable", 503);
        if (commitThenLose) throw new Error("Response lost");
        return structuredClone(clinic);
      }
      if (readError) throw readError;
      return structuredClone(clinic);
    });
});
const view = () => {
  const router = createMemoryRouter(
    [
      { path: "/admin/settings", Component: ClinicSettingsPage },
      { path: "/admin/resources", element: <h1>Catalog destination</h1> },
      { path: "/login", element: <h1>Sign in destination</h1> },
    ],
    { initialEntries: ["/admin/settings"] },
  );
  render(<RouterProvider router={router} />);
  return router;
};
const loaded = () => screen.findByRole("textbox", { name: "Clinic name *" });
const change = async (label: string, value: string) =>
  fireEvent.change(await screen.findByRole("textbox", { name: label }), {
    target: { value },
  });
const save = () =>
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
async function select(label: string, option: string) {
  fireEvent.keyDown(screen.getByRole("combobox", { name: label }), {
    key: "ArrowDown",
  });
  fireEvent.click(await screen.findByRole("option", { name: option }));
}
it("loads saved values and disables saving when unchanged", async () => {
  view();
  expect(await loaded()).toHaveValue(clinic.name);
  expect(screen.getByRole("textbox", { name: "Contact email" })).toHaveValue(
    clinic.contactEmail,
  );
  expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  expect(writes()).toHaveLength(0);
});
it("trims names, sends only changes and refreshes the shared clinic header", async () => {
  view();
  await loaded();
  await change("Clinic name *", "  New clinic  ");
  expect(screen.getByRole("heading", { name: "Maârif Medical" })).toBeVisible();
  save();
  await screen.findByText("Clinic settings updated.");
  expect(writes()).toEqual([
    [
      "/clinic",
      { method: "PATCH", body: JSON.stringify({ name: "New clinic" }) },
    ],
  ]);
  expect(screen.getByRole("heading", { name: "New clinic" })).toBeVisible();
  expect(mocks.reload).toHaveBeenCalledTimes(1);
});
it("clears optional fields with null without inventing clinic fields", async () => {
  view();
  await loaded();
  await change("Contact email", "");
  await change("Phone number", "");
  await change("Address", "");
  save();
  await screen.findByText("Clinic settings updated.");
  expect(JSON.parse(String(writes()[0][1].body))).toEqual({
    address: null,
    phone: null,
    contactEmail: null,
  });
});
it("validates required name, email and phone without writing", async () => {
  view();
  await loaded();
  await change("Clinic name *", " ");
  await change("Contact email", "bad email");
  await change("Phone number", "invalid-number");
  save();
  await screen.findByText("Enter the clinic name.");
  expect(screen.getByText("Enter a valid contact email.")).toBeVisible();
  expect(
    screen.getByText(
      "Enter a valid phone number, including the country code if needed.",
    ),
  ).toBeVisible();
  expect(screen.getByRole("textbox", { name: "Clinic name *" })).toHaveFocus();
  expect(writes()).toHaveLength(0);
});
it("confirms timezone changes before sending PATCH and preserves cancellation", async () => {
  view();
  await loaded();
  await select("Clinic timezone", "Paris · Europe/Paris");
  save();
  let dialog = await screen.findByRole("alertdialog", {
    name: "Change clinic timezone?",
  });
  expect(dialog).toHaveTextContent("Africa/Casablanca");
  expect(dialog).toHaveTextContent("Europe/Paris");
  expect(writes()).toHaveLength(0);
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(
    screen.getByRole("combobox", { name: "Clinic timezone" }),
  ).toHaveTextContent("Europe/Paris");
  save();
  dialog = await screen.findByRole("alertdialog");
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Confirm change" }),
  );
  await screen.findByText("Clinic settings updated.");
  expect(JSON.parse(String(writes()[0][1].body))).toEqual({
    timezone: "Europe/Paris",
  });
});
it.each([
  ["Arabic", "ar"],
  ["French", "fr"],
])(
  "saves %s as the default language and keeps the current interface language",
  async (label, code) => {
    view();
    await loaded();
    await select("Default language", label);
    save();
    await screen.findByText("Clinic settings updated.");
    expect(clinic.defaultLanguage).toBe(code);
    expect(i18n.language).toBe("en");
  },
);
it("discards pending fields through Cancel without a write", async () => {
  view();
  await loaded();
  await change("Clinic name *", "Unsaved clinic");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  let dialog = await screen.findByRole("alertdialog", {
    name: "Discard unsaved changes?",
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
  expect(screen.getByRole("textbox", { name: "Clinic name *" })).toHaveValue(
    "Unsaved clinic",
  );
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  dialog = await screen.findByRole("alertdialog");
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Discard changes" }),
  );
  expect(screen.getByRole("textbox", { name: "Clinic name *" })).toHaveValue(
    "Maârif Medical",
  );
  expect(writes()).toHaveLength(0);
});
it("blocks route navigation until unsaved changes are discarded", async () => {
  const router = view();
  await loaded();
  await change("Address", "New address");
  await act(async () => {
    void router.navigate("/admin/resources");
  });
  const dialog = await screen.findByRole("alertdialog", {
    name: "Discard unsaved changes?",
  });
  expect(router.state.location.pathname).toBe("/admin/settings");
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Discard changes" }),
  );
  await screen.findByRole("heading", { name: "Catalog destination" });
  expect(writes()).toHaveLength(0);
});
it("retains edited fields and merges untouched fields after a failed save", async () => {
  writeError = new ApiError("Unavailable", 503);
  view();
  await loaded();
  await change("Clinic name *", "Keep my draft");
  clinic.address = "Changed by another administrator";
  save();
  await screen.findByText("Couldn’t save clinic settings");
  expect(screen.getByRole("textbox", { name: "Clinic name *" })).toHaveValue(
    "Keep my draft",
  );
  expect(screen.getByRole("textbox", { name: "Address" })).toHaveValue(
    "Changed by another administrator",
  );
  writeError = null;
  save();
  await screen.findByText("Clinic settings updated.");
  expect(JSON.parse(String(writes()[1][1].body))).toEqual({
    name: "Keep my draft",
  });
});
it("reconciles a lost successful response without repeating the write", async () => {
  commitThenLose = true;
  view();
  await loaded();
  await change("Clinic name *", "Confirmed by read");
  save();
  await screen.findByText("Clinic settings updated.");
  expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  expect(writes()).toHaveLength(1);
});
it("requires a read after an uncertain write and preserves draft on retry", async () => {
  view();
  await loaded();
  await change("Clinic name *", "Keep pending");
  writeError = new ApiError("Unavailable", 503);
  readError = new ApiError("Read unavailable", 503);
  save();
  await screen.findByText("Check the saved clinic settings");
  expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  readError = null;
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled(),
  );
  expect(screen.getByRole("textbox", { name: "Clinic name *" })).toHaveValue(
    "Keep pending",
  );
  expect(writes()).toHaveLength(1);
});
it("shows permission denial and prevents further writes", async () => {
  writeError = new ApiError("Forbidden", 403);
  view();
  await loaded();
  await change("Clinic name *", "Unsaved");
  save();
  await screen.findByText("You can view clinic settings");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  fireEvent.click(
    within(await screen.findByRole("alertdialog")).getByRole("button", {
      name: "Discard changes",
    }),
  );
  expect(screen.getByText("You can view clinic settings")).toBeVisible();
  expect(screen.getByRole("textbox", { name: "Clinic name *" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  expect(writes()).toHaveLength(1);
});
it("shows session expiry and a guarded sign-in link", async () => {
  writeError = new ApiError("Expired", 401);
  view();
  await loaded();
  await change("Clinic name *", "Unsaved");
  save();
  await screen.findByText("Your session has expired");
  expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
    "href",
    "/login",
  );
  expect(screen.getByRole("textbox", { name: "Clinic name *" })).toHaveValue(
    "Unsaved",
  );
});
it("handles missing clinic records and supports retry", async () => {
  readError = new ApiError("Not found", 404);
  view();
  await screen.findByText("Clinic not found");
  expect(screen.queryByRole("textbox", { name: "Clinic name *" })).toBeNull();
  readError = null;
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await loaded();
});
it("preserves edits offline and resumes saving when online", async () => {
  view();
  await loaded();
  await change("Clinic name *", "Offline draft");
  Object.defineProperty(navigator, "onLine", {
    value: false,
    configurable: true,
  });
  fireEvent(window, new Event("offline"));
  await screen.findByText("You’re offline");
  expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  expect(screen.getByRole("textbox", { name: "Clinic name *" })).toHaveValue(
    "Offline draft",
  );
  Object.defineProperty(navigator, "onLine", {
    value: true,
    configurable: true,
  });
  fireEvent(window, new Event("online"));
  expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  expect(writes()).toHaveLength(0);
});
it("locks duplicate saves, form edits and dismissal during requests", async () => {
  view();
  await loaded();
  await change("Clinic name *", "Single write");
  let release!: () => void;
  writeGate = new Promise((resolve) => {
    release = resolve;
  });
  const form = screen.getByRole("form", { name: "Clinic Settings" });
  fireEvent.submit(form);
  fireEvent.submit(form);
  await waitFor(() => expect(writes()).toHaveLength(1));
  expect(screen.getByRole("textbox", { name: "Clinic name *" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  await act(async () => release());
  await screen.findByText("Clinic settings updated.");
  expect(writes()).toHaveLength(1);
});
it("renders Arabic labels and direction without changing server values", async () => {
  await i18n.changeLanguage("ar");
  view();
  await screen.findByRole("textbox", { name: "اسم العيادة *" });
  expect(
    screen.getByRole("region", { name: "إعدادات العيادة" }),
  ).toHaveAttribute("dir", "rtl");
  expect(
    screen.getByRole("textbox", { name: "البريد الإلكتروني للتواصل" }),
  ).toHaveValue("contact@example.com");
  expect(writes()).toHaveLength(0);
});

it("finishes a queued navigation once after a pending save completes", async () => {
  const router = view();
  await loaded();
  await change("Clinic name *", "Queued save");
  let release!: () => void;
  writeGate = new Promise((resolve) => {
    release = resolve;
  });
  save();
  await waitFor(() => expect(writes()).toHaveLength(1));
  await act(async () => {
    void router.navigate("/admin/resources");
  });
  const dialog = await screen.findByRole("alertdialog", {
    name: "Save in progress",
  });
  expect(
    within(dialog).queryByRole("button", { name: "Discard changes" }),
  ).toBeNull();
  await act(async () => release());
  await screen.findByRole("heading", { name: "Catalog destination" });
  expect(writes()).toHaveLength(1);
});

it("shows clinic settings read-only when the registered update:resource grant is absent", async () => {
  denied.add("update:resource");
  view();
  await loaded();
  expect(screen.getByRole("textbox", { name: "Clinic name *" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  expect(writes()).toHaveLength(0);
});
