import { ArrowRight } from "lucide-react";

import { AppLogo } from "@/components/branding/app-logo";
import { Button } from "@/components/ui/button";
import { getAuthorizedOfficer } from "@/lib/auth/authorization";
import { redirect } from "next/navigation";
import { login } from "./actions";

export const instant = false;

const errorMessages: Record<string, string> = {
  invalid: "The username or password is incorrect.",
  unauthorized: "This officer account is inactive or not authorized.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const officer = await getAuthorizedOfficer();

  if (officer) {
    redirect("/workspace");
  }

  const { error } = await searchParams;
  const message = typeof error === "string" ? errorMessages[error] : null;

  return (
    <main className="relative flex min-h-svh items-center justify-center overflow-hidden bg-[#070707] px-5 py-12 text-zinc-100">
      <div
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.055) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.055) 1px, transparent 1px)",
          backgroundSize: "42px 42px",
          maskImage:
            "linear-gradient(to bottom, transparent, black 20%, black 80%, transparent)",
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 h-[38rem] w-[38rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-zinc-500/10 blur-3xl"
        aria-hidden="true"
      />

      <section className="relative w-full max-w-md rounded-3xl border border-white/10 bg-white/[0.055] p-7 shadow-2xl shadow-black/70 backdrop-blur-xl sm:p-10">
        <div className="mb-10">
          <div className="mb-7 flex h-16 w-40 items-center rounded-2xl border border-white/10 bg-white/[0.04] px-4 sm:h-[4.5rem] sm:w-44">
            <AppLogo priority className="w-full" />
          </div>
          <p className="mb-3 text-xs font-medium uppercase tracking-[0.24em] text-zinc-500">
            IEEE ISIMA Student Branch
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-white">
            Officer access
          </h1>
          <p className="mt-3 text-sm leading-6 text-zinc-400">
            Sign in with the credentials assigned to your position.
          </p>
        </div>

        {message ? (
          <p
            className="mb-6 rounded-xl border border-red-400/20 bg-red-400/[0.07] px-4 py-3 text-sm text-red-200"
            role="alert"
          >
            {message}
          </p>
        ) : null}

        <form action={login} className="space-y-5">
          <div className="space-y-2">
            <label htmlFor="username" className="text-sm font-medium text-zinc-300">
              Username
            </label>
            <input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              maxLength={64}
              className="h-12 w-full rounded-xl border border-white/10 bg-black/25 px-4 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-zinc-500 focus:ring-2 focus:ring-white/10"
              placeholder="position_username"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="password" className="text-sm font-medium text-zinc-300">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              maxLength={256}
              className="h-12 w-full rounded-xl border border-white/10 bg-black/25 px-4 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-zinc-500 focus:ring-2 focus:ring-white/10"
              placeholder="Enter your password"
            />
          </div>

          <Button
            type="submit"
            className="mt-2 h-12 w-full rounded-xl bg-zinc-100 text-zinc-950 hover:bg-white"
          >
            Sign in
            <ArrowRight aria-hidden="true" />
          </Button>
        </form>

        <p className="mt-8 border-t border-white/10 pt-6 text-center text-xs leading-5 text-zinc-600">
          Authorized officers only. Registration and password recovery are not public.
        </p>
      </section>
    </main>
  );
}
