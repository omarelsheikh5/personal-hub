"use client";

import { useFormState, useFormStatus } from "react-dom";
import { Github, Loader2, Lock, Mail } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  signInWithGithubAction,
  signInWithPasswordAction,
  type LoginActionState,
} from "@/app/login/actions";

const INITIAL_STATE: LoginActionState = { error: null };

interface LoginFormProps {
  nextPath: string;
  initialError?: string | null;
  isConfigured: boolean;
}

function PasswordSubmitButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      className="w-full gap-2"
      disabled={disabled || pending}
    >
      {pending ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          Verifying credentials...
        </>
      ) : (
        <>
          <Lock className="h-4 w-4" />
          Sign in to Dashboard
        </>
      )}
    </Button>
  );
}

function GithubSubmitButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant="outline"
      className="w-full gap-2"
      disabled={disabled || pending}
    >
      {pending ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          Redirecting to GitHub...
        </>
      ) : (
        <>
          <Github className="h-4 w-4" />
          Continue with GitHub
        </>
      )}
    </Button>
  );
}

export function LoginForm({
  nextPath,
  initialError,
  isConfigured,
}: LoginFormProps) {
  const [state, formAction] = useFormState(
    signInWithPasswordAction,
    INITIAL_STATE
  );

  const activeError = state.error ?? initialError ?? null;

  return (
    <div className="space-y-5">
      {!isConfigured && (
        <Alert variant="destructive">
          <AlertTitle>Environment not configured</AlertTitle>
          <AlertDescription>
            Add <code dir="ltr">NEXT_PUBLIC_SUPABASE_URL</code>,{" "}
            <code dir="ltr">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, and{" "}
            <code dir="ltr">OWNER_EMAIL</code> to <code dir="ltr">.env.local</code>{" "}
            before signing in.
          </AlertDescription>
        </Alert>
      )}

      {activeError && (
        <Alert variant="destructive">
          <AlertTitle>Sign-in blocked</AlertTitle>
          <AlertDescription>{activeError}</AlertDescription>
        </Alert>
      )}

      <form action={formAction} className="space-y-4">
        <input type="hidden" name="next" value={nextPath} />

        <div className="space-y-2">
          <Label htmlFor="email">Owner Email</Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="email"
              name="email"
              type="email"
              dir="ltr"
              autoComplete="email"
              required
              disabled={!isConfigured}
              placeholder="you@domain.com"
              className="pl-9"
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="password"
              name="password"
              type="password"
              dir="ltr"
              autoComplete="current-password"
              required
              minLength={6}
              disabled={!isConfigured}
              placeholder="Enter your password"
              className="pl-9"
            />
          </div>
        </div>

        <PasswordSubmitButton disabled={!isConfigured} />
      </form>

      <div className="relative flex items-center py-1">
        <Separator className="flex-1" />
        <span className="px-3 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
          or
        </span>
        <Separator className="flex-1" />
      </div>

      <form action={signInWithGithubAction}>
        <input type="hidden" name="next" value={nextPath} />
        <GithubSubmitButton disabled={!isConfigured} />
      </form>
    </div>
  );
}
