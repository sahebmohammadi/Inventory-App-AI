import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "react-router";
import { Toaster } from "sonner";

import { createAppRouter } from "./app/router";
import { queryClient } from "./lib/queryClient";
import { useTheme } from "./lib/theme";
import "./index.css";

const router = createAppRouter(queryClient);

function ThemedToaster() {
  const { theme } = useTheme();
  return <Toaster theme={theme} />;
}

async function enableMocking(): Promise<void> {
  if (import.meta.env.VITE_API_MODE === "live") return;
  const { worker } = await import("./mocks/browser");
  await worker.start({ onUnhandledRequest: "bypass" });
}

enableMocking().then(() => {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
        <ThemedToaster />
      </QueryClientProvider>
    </StrictMode>,
  );
});
