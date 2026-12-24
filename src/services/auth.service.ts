import api from "./api";
import type { LoginResponse, MessageResponse, TwoFactorChallenge, TwoFactorSetup, TwoFactorStatus, User } from "@/types";

export interface RegisterData {
  username: string;
  email: string;
  password: string;
  confirm_password?: string;
}

export const login = async (username: string, password: string) =>
  (await api.post<LoginResponse | TwoFactorChallenge>("auth/login/", { username, password })).data;

// Two-factor login for admins
export const verifyTwoFactor = async (ticket: string, code: string) =>
  (await api.post<LoginResponse>("auth/2fa/verify/", { ticket, code })).data;

export const getTwoFactorStatus = async () => (await api.get<TwoFactorStatus>("auth/2fa/")).data;

export const startTwoFactorSetup = async (code?: string) =>
  (await api.post<TwoFactorSetup>("auth/2fa/setup/", code ? { code } : {})).data;

export const enableTwoFactor = async (code: string) =>
  (await api.post<LoginResponse & { recovery_codes: string[] }>("auth/2fa/enable/", { code })).data;

export const newRecoveryCodes = async (code: string) =>
  (await api.post<{ recovery_codes: string[] }>("auth/2fa/recovery-codes/", { code })).data;

export const logout = (refresh: string) => api.post("auth/logout/", { refresh });

export const register = async (data: RegisterData) =>
  (await api.post<MessageResponse & { success: boolean }>("auth/register/", data)).data;

export const checkUsername = async (username: string) =>
  (await api.get<{ available: boolean }>("auth/check-username/", { params: { username } })).data;

export const forgotPassword = async (email: string) =>
  (await api.post<MessageResponse>("auth/forgot-password/", { email })).data;

export const resetPassword = async (uid: string, token: string, newPassword: string) =>
  (await api.post<MessageResponse>("auth/reset-password/", { uid, token, new_password: newPassword })).data;

export const verifyEmail = async (uid: string, token: string) =>
  (await api.get<MessageResponse>("auth/verify-email/", { params: { uid, token } })).data;

export const getProfile = async () => (await api.get<User>("auth/profile/")).data;

// A new email isn't saved at once: the response carries pending_email and a link goes to that address
export const updateProfile = async (data: Pick<User, "first_name" | "last_name" | "email">) =>
  (await api.patch<MessageResponse & { user: User; pending_email?: string }>("auth/profile/", data)).data;

export const confirmEmailChange = async (uid: string, email: string, token: string) =>
  (await api.post<MessageResponse>("auth/confirm-email-change/", { uid, email, token })).data;

export const resendVerification = async (username: string) =>
  (await api.post<MessageResponse>("auth/resend-verification/", { username })).data;

export const changePassword = async (data: { current_password: string; new_password: string; confirm_password: string }) =>
  (await api.post<MessageResponse>("auth/change-password/", data)).data;
