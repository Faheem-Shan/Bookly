"use client";

import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { FiCopy, FiDownload } from "react-icons/fi";
import { useAuth } from "@/context/AuthContext";
import { errorMessage } from "@/services/api";
import * as authService from "@/services/auth.service";
import type { TwoFactorSetup as SetupData } from "@/types";

const inputClass =
  "w-full px-4 py-2.5 border border-gray-200 rounded-xl bg-white text-base tracking-widest focus:outline-none focus:ring-2 focus:ring-blue-300";

// One-time recovery codes, shown once: copy, download, and confirm they were saved
export function RecoveryCodes({ codes, onDone, doneLabel = "Continue" }: { codes: string[]; onDone: () => void; doneLabel?: string }) {
  const [saved, setSaved] = useState(false);
  const text = codes.join("\n");

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    toast.success("Recovery codes copied");
  };
  const download = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([`Bookly admin recovery codes (each works once)\n\n${text}\n`], { type: "text/plain" }));
    link.download = "bookly-recovery-codes.txt";
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-base font-semibold text-gray-900">Save your recovery codes</h3>
        <p className="text-sm text-gray-500 mt-1">
          If you lose your phone, each code lets you sign in once instead of the app code. They won&apos;t be shown again.
        </p>
      </div>
      <ul className="grid grid-cols-2 gap-2 p-4 rounded-xl bg-gray-50 border border-gray-100 font-mono text-sm text-gray-900">
        {codes.map((c) => <li key={c}>{c}</li>)}
      </ul>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-sm font-medium text-gray-800">
          <FiCopy className="h-4 w-4" /> Copy
        </button>
        <button type="button" onClick={download} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-sm font-medium text-gray-800">
          <FiDownload className="h-4 w-4" /> Download
        </button>
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="h-4 w-4" />
        I have saved these codes somewhere safe
      </label>
      <button
        type="button"
        onClick={onDone}
        disabled={!saved}
        className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white text-sm font-semibold disabled:opacity-50"
      >
        {doneLabel}
      </button>
    </div>
  );
}

// Scan the QR code, confirm with the first code, then save the recovery codes.
// restartCode: a current app or recovery code, needed when 2FA is already on (switching phones).
export default function TwoFactorSetup({ restartCode, onDone }: { restartCode?: string; onDone: () => void }) {
  const { startSession } = useAuth();
  const [setup, setSetup] = useState<SetupData | null>(null);
  const [failed, setFailed] = useState("");
  const [code, setCode] = useState("");
  const [saving, setSaving] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const started = useRef(false);

  useEffect(() => {
    // Only once: a second call would make a different secret (and could use up the code)
    if (started.current) return;
    started.current = true;
    authService.startTwoFactorSetup(restartCode)
      .then(setSetup)
      .catch((err) => setFailed(errorMessage(err, "Couldn't start the setup. Please try again.")));
  }, [restartCode]);

  const handleEnable = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    try {
      const data = await authService.enableTwoFactor(code);
      startSession(data); // new tokens that count as 2FA-checked
      setRecoveryCodes(data.recovery_codes);
      toast.success("Two-factor authentication is on");
    } catch (err) {
      toast.error(errorMessage(err, "That code is not right."));
      setCode("");
    } finally {
      setSaving(false);
    }
  };

  if (recoveryCodes.length) return <RecoveryCodes codes={recoveryCodes} onDone={onDone} />;
  if (failed) return <p className="text-sm text-rose-600">{failed}</p>;
  if (!setup) return <p className="text-sm text-gray-500">Preparing your QR code…</p>;

  return (
    <form onSubmit={handleEnable} className="space-y-5">
      <ol className="space-y-1 text-sm text-gray-600 list-decimal list-inside">
        <li>Install Google Authenticator (or Microsoft Authenticator / Authy) on your phone.</li>
        <li>In the app, tap <span className="font-medium text-gray-800">+</span> and scan this QR code.</li>
        <li>Enter the 6-digit code the app shows.</li>
      </ol>

      <div className="flex flex-col sm:flex-row items-center gap-5">
        <img
          src={`data:image/svg+xml;utf8,${encodeURIComponent(setup.qr_svg)}`}
          alt="QR code for your authenticator app"
          className="h-44 w-44 rounded-xl border border-gray-200 bg-white p-2 shrink-0"
        />
        <div className="text-sm text-gray-600 min-w-0">
          <p>Can&apos;t scan it? Enter this key in the app instead:</p>
          <p className="mt-2 font-mono text-sm text-gray-900 break-all select-all bg-gray-50 border border-gray-100 rounded-lg px-3 py-2">
            {setup.secret.match(/.{1,4}/g)?.join(" ")}
          </p>
        </div>
      </div>

      <div>
        <label htmlFor="setup-code" className="block text-sm font-medium text-gray-700 mb-1">6-digit code</label>
        <input
          id="setup-code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="123456"
          className={inputClass}
          required
        />
      </div>

      <button
        type="submit"
        disabled={saving}
        className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white text-sm font-semibold disabled:opacity-60"
      >
        {saving ? "Checking..." : "Turn on two-factor authentication"}
      </button>
    </form>
  );
}
