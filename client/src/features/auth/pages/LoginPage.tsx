import { useState } from "react";
import { useLocation, useSearchParams } from "react-router";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { LoginForm } from "../components/LoginForm";
import { TelegramSignIn } from "../components/TelegramSignIn";

type LoginTab = "email" | "telegram";

/** Router state other flows hand over, e.g. a completed password reset. */
export interface LoginLocationState {
  notice?: string;
}

const LAST_TAB_KEY = "login-last-tab";

function readLastTab(): LoginTab {
  try {
    return localStorage.getItem(LAST_TAB_KEY) === "telegram" ? "telegram" : "email";
  } catch {
    return "email";
  }
}

function isLoginTab(value: string | null): value is LoginTab {
  return value === "email" || value === "telegram";
}

export function LoginPage() {
  const [searchParams] = useSearchParams();
  const notice = (useLocation().state as LoginLocationState | null)?.notice;
  const overrideTab = searchParams.get("tab");
  const [tab, setTab] = useState<LoginTab>(() =>
    isLoginTab(overrideTab) ? overrideTab : readLastTab(),
  );

  function selectTab(value: string) {
    if (!isLoginTab(value)) return;
    setTab(value);
    try {
      localStorage.setItem(LAST_TAB_KEY, value);
    } catch {
      // Best-effort only — a private browsing context can throw here.
    }
  }

  return (
    <div className="flex flex-1 items-center justify-center">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Sign in</CardTitle>
        </CardHeader>
        <CardContent>
          {notice && (
            <p role="status" className="mb-4 text-sm text-muted-foreground">
              {notice}
            </p>
          )}
          <Tabs value={tab} onValueChange={selectTab}>
            <TabsList className="mb-4 w-full group-data-horizontal/tabs:h-12 md:group-data-horizontal/tabs:h-11">
              <TabsTrigger value="email" className="flex-1">
                Email
              </TabsTrigger>
              <TabsTrigger value="telegram" className="flex-1">
                Telegram
              </TabsTrigger>
            </TabsList>
            <TabsContent value="email">
              <LoginForm />
            </TabsContent>
            <TabsContent value="telegram">
              <TelegramSignIn />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
