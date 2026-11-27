"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

/**
 * "Open trip" for the share gate's plain form post: once the form is
 * submitted (the browser has already checked the password field) it shows a
 * spinner until the next page arrives, so a slow connection doesn't look like
 * nothing happened. The post itself stays a normal browser submit, so the gate
 * works without JavaScript. Coming back to the gate with the back button
 * (a page restored from the browser's cache) shows the button ready again.
 */
export function UnlockButton({ label }: { label: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const form = ref.current?.form;
    const start = () => setSubmitting(true);
    const reset = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setSubmitting(false);
      }
    };

    form?.addEventListener("submit", start);
    window.addEventListener("pageshow", reset);

    return () => {
      form?.removeEventListener("submit", start);
      window.removeEventListener("pageshow", reset);
    };
  }, []);

  return (
    <Button
      ref={ref}
      fullWidth
      aria-busy={submitting || undefined}
      loading={submitting}
      size="lg"
      type="submit"
    >
      {label}
    </Button>
  );
}
