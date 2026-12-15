"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertCircle, LayoutDashboard, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Dashboard route error:", error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center py-12">
      <Card className="w-full max-w-lg border-destructive/40 bg-card">
        <CardHeader className="flex flex-row items-center gap-3 space-y-0">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-destructive/15 text-destructive">
            <AlertCircle className="h-5 w-5" />
          </div>
          <div>
            <CardTitle className="text-lg">Workspace Error</CardTitle>
            <p className="text-xs text-muted-foreground">
              This dashboard view failed to load.
            </p>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {error.message ||
              "An unexpected server or database error occurred while rendering this module."}
          </p>
          {error.digest && (
            <p
              dir="ltr"
              className="rounded-md bg-muted px-3 py-1.5 font-mono text-xs text-muted-foreground"
            >
              Digest: {error.digest}
            </p>
          )}
          <div className="flex flex-wrap gap-3 pt-2">
            <Button onClick={reset} className="gap-2">
              <RotateCcw className="h-4 w-4" />
              Retry
            </Button>
            <Button asChild variant="outline" className="gap-2">
              <Link href="/dashboard">
                <LayoutDashboard className="h-4 w-4" />
                Back to Overview
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
