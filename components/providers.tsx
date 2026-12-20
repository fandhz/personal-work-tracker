"use client";

import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <TooltipPrimitive.Provider delayDuration={250}>
        {children}
        <Toaster position="bottom-right" richColors closeButton />
      </TooltipPrimitive.Provider>
    </ThemeProvider>
  );
}
