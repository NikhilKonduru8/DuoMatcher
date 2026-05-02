"use client";

import type { ReactNode } from "react";
import { Toaster } from "sonner";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <Toaster
        position="top-center"
        theme="dark"
        closeButton
        toastOptions={{
          classNames: {
            toast: "border border-zinc-800 bg-zinc-950 text-zinc-100",
          },
        }}
      />
    </>
  );
}
