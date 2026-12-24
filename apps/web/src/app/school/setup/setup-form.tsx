"use client";

import { useState } from "react";
import { publicPath } from "../../../lib/public-path";

const steps = ["School name", "Your name", "Email domain", "Payment"] as const;

export function SchoolSetupForm({ suggestedDomain }: { suggestedDomain: string }) {
  const [step, setStep] = useState(0);
  const [schoolName, setSchoolName] = useState("");
  const [adminName, setAdminName] = useState("");
  const [domain, setDomain] = useState(suggestedDomain);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function next() {
    setError("");
    if (step === 0 && (schoolName.trim().length < 2 || schoolName.trim().length > 80)) {
      setError("Enter the school name.");
      return;
    }
    if (step === 1 && (adminName.trim().length < 1 || adminName.trim().length > 80)) {
      setError("Enter your name.");
      return;
    }
    if (step === 2 && domain.trim().length < 3) {
      setError("Enter the school's email domain.");
      return;
    }
    setStep((current) => current + 1);
  }

  async function pay() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(publicPath("/api/school/setup"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schoolName: schoolName.trim(),
          adminName: adminName.trim(),
          domain: domain.trim(),
        }),
      });
      const body = (await response.json()) as { next?: string; error?: string };
      if (!response.ok || !body.next) throw new Error(body.error ?? "The school could not be saved. Try again.");
      window.location.assign(publicPath(body.next));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The school could not be saved. Try again.");
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (step < 3) next();
        else void pay();
      }}
    >
      <p>
        Step {step + 1} of {steps.length}
      </p>
      <h1>{steps[step]}</h1>
      {step === 0 ? (
        <label>
          School name
          <input value={schoolName} onChange={(event) => setSchoolName(event.target.value)} autoComplete="organization" required />
        </label>
      ) : null}
      {step === 1 ? (
        <label>
          Your name
          <input value={adminName} onChange={(event) => setAdminName(event.target.value)} autoComplete="name" required />
        </label>
      ) : null}
      {step === 2 ? (
        <label>
          Email domain
          <input value={domain} onChange={(event) => setDomain(event.target.value)} autoComplete="off" required />
        </label>
      ) : null}
      {step === 3 ? (
        <>
          <p className="price">$40 USD per month</p>
          <p>Unlimited teachers. This preview is not charged.</p>
        </>
      ) : null}
      {error ? <p className="error">{error}</p> : null}
      <p>
        {step > 0 ? (
          <button type="button" onClick={() => setStep((current) => current - 1)} disabled={busy}>
            Back
          </button>
        ) : null}{" "}
        <button type="submit" disabled={busy}>
          {step < 3 ? "Continue" : busy ? "Finishing…" : "Pay $40 and finish"}
        </button>
      </p>
    </form>
  );
}
