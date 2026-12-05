"use client";

import { useState } from "react";

// Posts nowhere yet: wire this to a real endpoint before launch.
export function Waitlist() {
  const [state, setState] = useState<"idle" | "error" | "done">("idle");

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const email = String(new FormData(e.currentTarget).get("email") ?? "");
        setState(/^\S+@\S+\.\S+$/.test(email) ? "done" : "error");
      }}
    >
      <div className="sheet">
        <label className="field">
          <span>Your email</span>
          <input name="email" type="email" autoComplete="email" placeholder="you@email.com" required />
        </label>
        <button className="btn btn--primary" type="submit">Get early access</button>
      </div>
      <p className="form-status" role="status" data-state={state}>
        {state === "error" && "That email doesn't look right."}
        {state === "done" && "You're on the list. We'll be in touch."}
      </p>
    </form>
  );
}
