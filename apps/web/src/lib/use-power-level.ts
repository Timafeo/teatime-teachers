"use client";

import { defaultPowerLevel, isPowerLevel, type PowerLevel } from "@teatime/client-ai";
import { useEffect, useState } from "react";

export const chatToolId = "chat";
export const reportCardToolId = "report-card";

function storageKey(userId: string, toolId: string) {
  return `teatime-power:${userId}:${toolId}`;
}

export function usePowerLevel(userId: string, toolId: string) {
  const [level, setLevel] = useState<PowerLevel>(defaultPowerLevel);

  useEffect(() => {
    const stored = window.localStorage.getItem(storageKey(userId, toolId));
    if (isPowerLevel(stored)) setLevel(stored);
  }, [userId, toolId]);

  function choose(next: PowerLevel) {
    setLevel(next);
    window.localStorage.setItem(storageKey(userId, toolId), next);
  }

  return { level, choose };
}
