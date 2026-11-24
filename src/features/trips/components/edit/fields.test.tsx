import {
  cleanup, fireEvent, render, screen
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { useState } from "react";
import {
  afterEach, describe, expect, it
} from "vitest";

import tripsMessages from "../../../../../messages/en/trips.json";

import { TextListField } from "./fields";

function Ideas({ initial }: { initial: string[] }) {
  const [values, setValues] = useState(initial);

  return (
    <NextIntlClientProvider locale="en" messages={{ trips: tripsMessages }} timeZone="UTC">
      <TextListField addLabel="Add idea" label="Ideas" max={10} values={values} onChange={setValues} />
    </NextIntlClientProvider>
  );
}

afterEach(cleanup);

describe("list fields", () => {
  it("keeps each row's field with its row when another row is removed or moved", () => {
    render(<Ideas initial={["Jetty", "Lookout", "Cafe"]} />);
    const lookout = screen.getByDisplayValue("Lookout");

    fireEvent.click(screen.getByRole("button", { name: "Remove Jetty" }));
    expect(screen.getByDisplayValue("Lookout")).toBe(lookout);

    fireEvent.click(screen.getByRole("button", { name: "Move Cafe up" }));
    expect(screen.getByDisplayValue("Lookout")).toBe(lookout);
    expect(screen.getAllByRole("textbox", { name: /^Ideas \d$/ }).map((field) => (field as HTMLTextAreaElement).value)).toEqual(["Cafe", "Lookout"]);
  });
});
