"use client";

import { Component } from "react";

import type { ReactNode } from "react";

type Props = { children: ReactNode, /** Shown in place of the map from the first error on. */ fallback: ReactNode };

/**
 * Keeps a map library's own errors inside the map. A provider that has
 * refused the key leaves its map half-built, and removing the markers from it
 * then throws inside the provider's code; without this the whole trip page
 * would be replaced by the app's error screen. It has to sit above whatever
 * removes the map, because an error thrown while a map is being removed goes
 * to the nearest boundary that stays on the page.
 */
export class MapErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    const { children, fallback } = this.props;
    const { failed } = this.state;

    return failed ? fallback : children;
  }
}
