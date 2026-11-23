import {
  cleanup, fireEvent, render, screen
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import {
  afterEach, describe, expect, it, vi
} from "vitest";

import authMessages from "../../../../messages/en/auth.json";
import commonMessages from "../../../../messages/en/common.json";

const mocks = vi.hoisted(() => ({ signOut: vi.fn() }));

vi.mock("@/features/auth/api/mutations", () => ({ useSignOut: () => ({ isPending: false, mutate: mocks.signOut }) }));

import { AccountMenu } from "./account-menu";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("AccountMenu", () => {
  it("shows who is signed in and signs out from the menu", async () => {
    render(
      <NextIntlClientProvider locale="en" messages={{ auth: authMessages, common: commonMessages }}>
        <AccountMenu email="me@example.com" />
      </NextIntlClientProvider>,
    );

    expect(screen.queryByText("me@example.com")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Account" }));

    expect(await screen.findByText("me@example.com")).not.toBeNull();
    fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
    expect(mocks.signOut).toHaveBeenCalledOnce();
  });
});
