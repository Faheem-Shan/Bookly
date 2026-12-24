"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FiShield, FiUser } from "react-icons/fi";
import TwoFactorSetup, { RecoveryCodes } from "@/components/admin/TwoFactorSetup";
import { useAuth } from "@/context/AuthContext";
import { errorMessage } from "@/services/api";
import * as authService from "@/services/auth.service";
import type { TwoFactorStatus } from "@/types";

type Action = "" | "codes" | "phone";

export default function AdminSettingsPage() {
  const { user } = useAuth();
  const [status, setStatus] = useState<TwoFactorStatus | null>(null);
  const [action, setAction] = useState<Action>("");
  const [code, setCode] = useState("");
  const [confirmedCode, setConfirmedCode] = useState(""); // passed to the phone switch once entered
  const [newCodes, setNewCodes] = useState<string[]>([]);

  const loadStatus = () => authService.getTwoFactorStatus().then(setStatus).catch(() => setStatus(null));
  useEffect(() => {
    loadStatus();
  }, []);

  const reset = () => {
    setAction("");
    setCode("");
    setConfirmedCode("");
    setNewCodes([]);
    loadStatus();
  };

  const handleCode = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (action === "phone") return setConfirmedCode(code); // the setup checks it
    try {
      setNewCodes((await authService.newRecoveryCodes(code)).recovery_codes);
    } catch (err) {
      toast.error(errorMessage(err, "That code is not right."));
      setCode("");
    }
  };

  const joined = user ? new Date(user.date_joined).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";

  return (
    <div className="max-w-[96rem] mx-auto space-y-6">
      <div className="bg-white p-4 sm:p-6 rounded-2xl border border-gray-100 shadow-sm">
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
        <p className="text-sm md:text-base text-gray-500 mt-0.5">Your admin account and sign-in security</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* ACCOUNT */}
        <section className="bg-white p-4 sm:p-6 rounded-2xl border border-gray-100 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-semibold text-gray-900"><FiUser className="h-5 w-5" /> Account</h2>
          <dl className="mt-4 divide-y divide-gray-100 text-sm">
            {[["Username", user?.username], ["Email", user?.email], ["Role", "Administrator"], ["Member since", joined]].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-3">
                <dt className="text-gray-500">{label}</dt>
                <dd className="font-medium text-gray-900 truncate">{value || "—"}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* SECURITY */}
        <section className="bg-white p-4 sm:p-6 rounded-2xl border border-gray-100 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-semibold text-gray-900"><FiShield className="h-5 w-5" /> Two-factor authentication</h2>
          <div className="mt-4 flex items-center justify-between gap-4 p-4 rounded-xl bg-gray-50 border border-gray-100">
            <div>
              <p className="text-sm font-medium text-gray-900">Authenticator app</p>
              <p className="text-sm text-gray-500">
                {status ? `${status.recovery_codes_left} of 8 recovery codes left` : "Loading…"}
              </p>
            </div>
            <span className={`px-2.5 py-0.5 rounded-full text-sm font-semibold border ${status?.enabled ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>
              {status?.enabled ? "On" : "Off"}
            </span>
          </div>
          <p className="mt-3 text-sm text-gray-500">Required for every admin: each sign-in asks for the code from your phone.</p>

          {newCodes.length > 0 ? (
            <div className="mt-5"><RecoveryCodes codes={newCodes} onDone={reset} doneLabel="Done" /></div>
          ) : confirmedCode ? (
            <div className="mt-5 space-y-3">
              <TwoFactorSetup restartCode={confirmedCode} onDone={reset} />
              <button type="button" onClick={reset} className="w-full text-sm text-gray-500 hover:underline">Cancel</button>
            </div>
          ) : action ? (
            <form onSubmit={handleCode} className="mt-5 space-y-3">
              <label htmlFor="current-code" className="block text-sm font-medium text-gray-700">
                {action === "phone" ? "To switch phones, enter a current code (or a recovery code)" : "Enter a current code to get new recovery codes"}
              </label>
              <input
                id="current-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                autoComplete="one-time-code"
                autoFocus
                placeholder="123456"
                className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-base tracking-widest focus:outline-none focus:ring-2 focus:ring-blue-300"
                required
              />
              <div className="flex gap-2">
                <button type="submit" className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-sm font-semibold">Continue</button>
                <button type="button" onClick={reset} className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-sm font-medium text-gray-800">Cancel</button>
              </div>
            </form>
          ) : (
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" onClick={() => setAction("codes")} className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-sm font-medium text-gray-800">
                Get new recovery codes
              </button>
              <button type="button" onClick={() => setAction("phone")} className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-sm font-medium text-gray-800">
                Switch to a new phone
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
