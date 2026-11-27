import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import authMessages from "../../../../messages/en/auth.json";
import commonMessages from "../../../../messages/en/common.json";

const authMocks = vi.hoisted(() => ({
  signInWithGoogle: vi.fn(),
  searchParams: new URLSearchParams(),
  toast: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => authMocks.searchParams,
}));

vi.mock("@/features/auth/api/mutations", () => ({
  useSignInWithGoogle: () => ({
    isPending: false,
    mutate: authMocks.signInWithGoogle,
  }),
}));

vi.mock("@/components/ui/toast", () => ({
  toastManager: {
    add: authMocks.toast,
  },
}));

import { AuthForm } from "./auth-form";

function renderAuthForm() {
  return render(
    <NextIntlClientProvider
      locale="en"
      messages={{
        auth: authMessages,
        common: commonMessages,
      }}
    >
      <AuthForm />
    </NextIntlClientProvider>,
  );
}

describe("auth form", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    authMocks.searchParams = new URLSearchParams();
  });

  it("offers Google as the only sign-in method", () => {
    renderAuthForm();

    expect(screen.getByRole("button", { name: "Continue with Google" })).not.toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });

  it("returns to the requested page after Google sign-in", () => {
    authMocks.searchParams = new URLSearchParams("redirectTo=/trips/abc/plan");

    renderAuthForm();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

    expect(authMocks.signInWithGoogle).toHaveBeenCalledWith(
      { redirectTo: "/trips/abc/plan" },
      expect.any(Object),
    );
  });

  it("defaults to the home page", () => {
    renderAuthForm();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

    expect(authMocks.signInWithGoogle).toHaveBeenCalledWith({ redirectTo: "/" }, expect.any(Object));
  });

  it("shows a service error toast when starting Google sign-in fails", async () => {
    authMocks.signInWithGoogle.mockImplementation((_payload, options) => {
      options.onError({
        isAxiosError: true,
        response: { status: 500 },
      });
    });

    renderAuthForm();
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

    await waitFor(() => {
      expect(authMocks.toast).toHaveBeenCalledWith({
        description: "The service is temporarily unavailable. Please try again later.",
        title: "Authentication failed",
        type: "error",
      });
    });
  });

  it("explains a sign-in that failed in the callback", () => {
    authMocks.searchParams = new URLSearchParams("error=auth_callback");

    renderAuthForm();

    expect(screen.getByText("Sign-in didn't complete")).not.toBeNull();
  });

  it("says an account that isn't one of the trip's people is not authorized", () => {
    authMocks.searchParams = new URLSearchParams("error=no_access");

    renderAuthForm();

    expect(screen.getByRole("alert").textContent).toContain("Not authorized");
  });

  it("shows no warning on a normal visit, or for an error it doesn't know", () => {
    renderAuthForm();

    expect(screen.queryByText("Sign-in didn't complete")).toBeNull();

    authMocks.searchParams = new URLSearchParams("error=<script>");
    renderAuthForm();

    expect(screen.queryByRole("alert")).toBeNull();
  });
});
