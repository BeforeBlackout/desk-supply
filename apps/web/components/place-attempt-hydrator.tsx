"use client";

import { use, useLayoutEffect, useRef } from "react";
import { browser } from "react-dom";
import {
  readPlaceAttempt,
  removePlaceAttempt,
  storedLinesMatch,
  type PlaceAttempt,
  type PlaceLine,
} from "@/lib/place-attempt";

export function PlaceAttemptHydrator({
  clientReady,
  lines,
  onRestore,
}: {
  clientReady: boolean;
  lines: PlaceLine[];
  onRestore: (attempt: PlaceAttempt) => void;
}) {
  use(browser("An unfinished place is stored in sessionStorage."));
  const onRestoreRef = useRef(onRestore);
  onRestoreRef.current = onRestore;
  const checked = useRef(false);

  useLayoutEffect(() => {
    if (!clientReady || checked.current) return;
    checked.current = true;
    const stored = readPlaceAttempt();
    if (!stored) return;
    if (!storedLinesMatch(stored, lines)) {
      removePlaceAttempt();
      return;
    }
    onRestoreRef.current(stored);
  }, [clientReady, lines]);

  return null;
}
