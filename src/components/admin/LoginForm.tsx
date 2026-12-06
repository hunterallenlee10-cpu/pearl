"use client";

import { useActionState } from "react";
import { requestCode, verifyCode, type LoginState } from "@/app/admin/login/actions";

export function LoginForm({ notice }: { notice?: string }) {
  const [sent, send, sending] = useActionState<LoginState, FormData>(requestCode, { step: "email" });
  const [checked, check, checking] = useActionState<LoginState, FormData>(verifyCode, { step: "code" });
  const onCode = sent.step === "code" && checked.step !== "email";
  const error = onCode ? checked.error : (checked.error ?? sent.error);

  if (!onCode)
    return (
      <form action={send} className="space-y-4" noValidate>
        {notice ? <p className="bg-parchment rounded-xl p-3">{notice}</p> : null}
        <div>
          <label htmlFor="email" className="font-semibold">
            Your email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            defaultValue={sent.email}
            className="admin-field mt-1.5"
            aria-invalid={!!error || undefined}
            aria-describedby={error ? "login-err" : undefined}
          />
        </div>
        {error ? (
          <p id="login-err" role="alert" className="rounded-xl bg-[#f6e3dc] p-3 text-[#7d2f1f]">
            {error}
          </p>
        ) : null}
        <button className="btn btn-primary w-full" disabled={sending}>
          {sending ? "Sending…" : "Email me a sign-in code"}
        </button>
      </form>
    );

  return (
    <form action={check} className="space-y-4" noValidate>
      <p role="status" className="bg-parchment rounded-xl p-3">
        {sent.message}
      </p>
      <input type="hidden" name="email" value={sent.email} />
      <div>
        <label htmlFor="code" className="font-semibold">
          6-digit code
        </label>
        <input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={7}
          required
          autoFocus
          className="admin-field font-display mt-1.5 text-2xl tracking-[0.3em]"
          aria-invalid={!!error || undefined}
          aria-describedby={error ? "code-err" : undefined}
        />
      </div>
      {error ? (
        <p id="code-err" role="alert" className="rounded-xl bg-[#f6e3dc] p-3 text-[#7d2f1f]">
          {error}
        </p>
      ) : null}
      <button className="btn btn-primary w-full" disabled={checking}>
        {checking ? "Checking…" : "Sign in"}
      </button>
      <p className="text-crust-soft text-sm">
        Sent to {sent.email}. You can also tap the button in the email on this phone.{" "}
        <a href="/admin/login" className="underline underline-offset-2">
          Use a different email
        </a>
      </p>
    </form>
  );
}
