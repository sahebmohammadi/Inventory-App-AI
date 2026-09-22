import { useState } from "react";
import { Link, useSearchParams } from "react-router";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { RegisterForm } from "../components/RegisterForm";
import { TelegramSignIn } from "../components/TelegramSignIn";

type RegisterTab = "email" | "telegram";

function isRegisterTab(value: string | null): value is RegisterTab {
  return value === "email" || value === "telegram";
}

export function RegisterPage() {
  const [searchParams] = useSearchParams();
  const overrideTab = searchParams.get("tab");
  const [tab, setTab] = useState<RegisterTab>(isRegisterTab(overrideTab) ? overrideTab : "email");

  function selectTab(value: string) {
    if (isRegisterTab(value)) setTab(value);
  }

  return (
    <div className="flex flex-1 items-center justify-center">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Create an account</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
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
              <RegisterForm />
            </TabsContent>
            <TabsContent value="telegram" className="flex flex-col gap-2">
              <p className="text-center text-sm text-muted-foreground">
                Verify with Telegram and we'll create your account — or sign you in if it's already
                linked.
              </p>
              <TelegramSignIn />
            </TabsContent>
          </Tabs>
          <p className="text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link to="/login" className="text-primary underline-offset-4 hover:underline">
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
