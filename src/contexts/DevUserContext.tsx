"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react";
import { DEMO_USER_A_ID, DEMO_USER_B_ID, DEMO_USER_C_ID } from "@/lib/constants";

export type DemoUser = "USER_A" | "USER_B" | "USER_C";

interface DevUserContextValue {
  activeUser: DemoUser;
  userId: string;
  setActiveUser: (u: DemoUser) => void;
  switchVersion: number;
}

const DevUserContext = createContext<DevUserContextValue | null>(null);

const STORAGE_KEY = "duo-preview-persona";

function userIdFor(role: DemoUser): string {
  if (role === "USER_A") return DEMO_USER_A_ID;
  if (role === "USER_B") return DEMO_USER_B_ID;
  return DEMO_USER_C_ID;
}

export function DevUserProvider({ children }: { children: React.ReactNode }) {
  const [activeUser, setActiveUserState] = useState<DemoUser>("USER_A");
  const [switchVersion, setSwitchVersion] = useState(0);
  const [, startTransition] = useTransition();

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY) as DemoUser | null;
    if (saved === "USER_A" || saved === "USER_B" || saved === "USER_C") {
      startTransition(() => setActiveUserState(saved));
    }
  }, [startTransition]);

  const setActiveUser = useCallback((u: DemoUser) => {
    setActiveUserState(u);
    setSwitchVersion((v) => v + 1);
    window.localStorage.setItem(STORAGE_KEY, u);
  }, []);

  const value = useMemo(
    () => ({
      activeUser,
      userId: userIdFor(activeUser),
      setActiveUser,
      switchVersion,
    }),
    [activeUser, setActiveUser, switchVersion],
  );

  return (
    <DevUserContext.Provider value={value}>{children}</DevUserContext.Provider>
  );
}

export function useDevUser(): DevUserContextValue {
  const ctx = useContext(DevUserContext);
  if (!ctx) {
    throw new Error("useDevUser must be used within DevUserProvider");
  }
  return ctx;
}
