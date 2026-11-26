import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it } from "vitest";

import commonMessages from "../../../messages/en/common.json";

import { MemberShell } from "./member-shell";

function renderShell(quietOnMobile?: boolean) {
  render(
    <NextIntlClientProvider locale="en" messages={{ common: commonMessages }} timeZone="UTC">
      <MemberShell actions={<button type="button">Page action</button>} quietOnMobile={quietOnMobile}>
        <p>Content</p>
      </MemberShell>
    </NextIntlClientProvider>,
  );

  return {
    action: screen.getByRole("button", { name: "Page action" }).parentElement as HTMLElement,
    header: screen.getByRole("banner"),
    main: screen.getByRole("main"),
  };
}

afterEach(cleanup);

describe("MemberShell", () => {
  it("keeps a sticky header with the page actions by default", () => {
    const { action, header, main } = renderShell();

    expect(header.className).toContain("sticky");
    expect(header.className).not.toContain("max-lg:static");
    expect(action.className).not.toContain("max-lg:hidden");
    expect(main.className).not.toContain("max-lg:pt-4");
  });

  it("lets a quiet header scroll away below lg, without the page actions", () => {
    const { action, header, main } = renderShell(true);

    expect(header.className).toContain("max-lg:static");
    expect(action.className).toContain("max-lg:hidden");
    expect(main.className).toContain("max-lg:pt-4");
    // Sticky parts of the page then pin to the very top.
    expect(main.parentElement?.className).toContain("max-lg:[--shell-sticky-top:0px]");
    expect(main.parentElement?.dataset.quietHeader).toBe("until-lg");
  });
});
