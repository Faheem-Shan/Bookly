import React, { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import api from "../api/axios";
import toast from "react-hot-toast";
import { 
  FaUser, 
  FaEnvelope, 
  FaLock, 
  FaKey, 
  FaShieldAlt, 
  FaCheckCircle,
  FaSpinner,
  FaShoppingBag,
  FaHeart
} from "react-icons/fa";
import { Link } from "react-router-dom";

const Profile = () => {
  const { user, updateUser } = useAuth();

  // Tab state: 'profile' | 'password'
  const [activeTab, setActiveTab] = useState("profile");

  // Profile Form State
  const [profileData, setProfileData] = useState({
    username: "",
    email: "",
    first_name: "",
    last_name: "",
    date_joined: "",
    role: "user",
  });

  // Password Form State
  const [passwordData, setPasswordData] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });

  // Loading states
  const [fetching, setFetching] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [avatar, setAvatar] = useState(() => user?.avatar || "");

  // Fetch latest profile info on mount
  useEffect(() => {
    fetchProfile();
  }, []);

  const fetchProfile = async () => {
    try {
      setFetching(true);
      const res = await api.get("auth/profile/");
      const data = res.data;
      setProfileData({
        username: data.username || "",
        email: data.email || "",
        first_name: data.first_name || "",
        last_name: data.last_name || "",
        date_joined: data.date_joined || "",
        role: data.role || "user",
      });
      // Also update AuthContext in case email/name changed elsewhere
      updateUser(data);
      setAvatar(data.avatar || user?.avatar || "");
    } catch (err) {
      console.error("Error fetching profile:", err);
      // Fallback to local user if API fails
      if (user) {
        setProfileData({
          username: user.username || "",
          email: user.email || "",
          first_name: user.first_name || "",
          last_name: user.last_name || "",
          date_joined: user.date_joined || "",
          role: user.role || "user",
        });
      }
    } finally {
      setFetching(false);
    }
  };

  // Profile update handler
  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    try {
      setSavingProfile(true);
      const res = await api.patch("auth/profile/", {
        first_name: profileData.first_name,
        last_name: profileData.last_name,
        email: profileData.email,
      });

      toast.success("Profile updated successfully!");
      if (res.data?.user) {
        updateUser(res.data.user);
      }
    } catch (err) {
      console.error("Profile update error:", err);
      const errorMsg =
        err.response?.data?.error ||
        err.response?.data?.email?.[0] ||
        "Failed to update profile. Please try again.";
      toast.error(errorMsg);
    } finally {
      setSavingProfile(false);
    }
  };

  // Password change handler
  const handlePasswordSubmit = async (e) => {
    e.preventDefault();

    if (passwordData.new_password !== passwordData.confirm_password) {
      return toast.error("New passwords do not match!");
    }

    if (passwordData.new_password.length < 6) {
      return toast.error("New password must be at least 6 characters long.");
    }

    try {
      setSavingPassword(true);
      const res = await api.post("auth/change-password/", {
        current_password: passwordData.current_password,
        new_password: passwordData.new_password,
        confirm_password: passwordData.confirm_password,
      });

      toast.success(res.data?.message || "Password changed successfully!");
      setPasswordData({
        current_password: "",
        new_password: "",
        confirm_password: "",
      });
    } catch (err) {
      console.error("Password update error:", err);
      const errorData = err.response?.data?.error;
      let errorMsg = "Failed to update password.";
      if (Array.isArray(errorData)) {
        errorMsg = errorData.join(" ");
      } else if (typeof errorData === "string") {
        errorMsg = errorData;
      }
      toast.error(errorMsg);
    } finally {
      setSavingPassword(false);
    }
  };

  const getInitial = () => {
    if (profileData.first_name) return profileData.first_name[0].toUpperCase();
    if (profileData.username) return profileData.username[0].toUpperCase();
    return "U";
  };

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file.");
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      toast.error("Please choose an image smaller than 2 MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const nextAvatar = reader.result;
      setAvatar(nextAvatar);
      updateUser({ avatar: nextAvatar });
      toast.success("Profile image updated.");
    };
    reader.onerror = () => toast.error("Unable to read that image.");
    reader.readAsDataURL(file);
  };

  const formatDate = (isoString) => {
    if (!isoString) return "Recently";
    try {
      return new Date(isoString).toLocaleDateString("en-US", {
        month: "short",
        year: "numeric",
      });
    } catch {
      return "Recently";
    }
  };

  if (fetching) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-3 text-slate-500">
        <FaSpinner className="animate-spin text-3xl text-blue-600" />
        <p className="text-sm font-medium">Loading your profile...</p>
      </div>
    );
  }

  const fullName = [profileData.first_name, profileData.last_name]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="min-h-screen bg-slate-50/60 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-6">
        
        {/* HEADER USER BANNER */}
        <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-100 flex flex-col sm:flex-row items-center sm:items-start gap-6">
          {/* Avatar Circle */}
          <div className="relative">
            <div className="w-20 h-20 overflow-hidden rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white font-extrabold text-3xl flex items-center justify-center shadow-lg shadow-blue-500/20">
              {avatar ? (
                <img src={avatar} alt="Profile" className="h-full w-full object-cover" />
              ) : (
                getInitial()
              )}
            </div>
            <label className="absolute -bottom-2 -right-2 cursor-pointer rounded-full bg-blue-600 px-2.5 py-1 text-[10px] font-bold text-white shadow-md ring-2 ring-white hover:bg-blue-700">
              Add image
              <input type="file" accept="image/*" onChange={handleAvatarChange} className="hidden" />
            </label>
          </div>

          {/* Details */}
          <div className="flex-1 text-center sm:text-left space-y-1">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                {fullName || profileData.username}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase bg-blue-50 text-blue-700 border border-blue-100">
                {profileData.role === "admin" ? "Administrator" : "Customer Account"}
              </span>
            </div>
            <p className="text-xs text-slate-500 font-medium">
              @{profileData.username} • {profileData.email || "No email set"}
            </p>
            <p className="text-[11px] text-slate-400 font-medium pt-1">
              Member since {formatDate(profileData.date_joined)}
            </p>
          </div>

          {/* Quick Nav Actions */}
          <div className="flex items-center gap-2 pt-2 sm:pt-0">
            {profileData.role !== "admin" && (
              <>
                <Link
                  to="/my-orders"
                  className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition"
                >
                  <FaShoppingBag className="text-blue-600" />
                  <span>My Orders</span>
                </Link>
                <Link
                  to="/wishlist"
                  className="flex items-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-xl transition"
                >
                  <FaHeart className="text-rose-500" />
                  <span>Wishlist</span>
                </Link>
              </>
            )}
          </div>
        </div>

        {/* TABS & CONTENT SECTION */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          
          {/* Tab Bar */}
          <div className="flex border-b border-slate-100 bg-slate-50/50">
            <button
              onClick={() => setActiveTab("profile")}
              className={`flex-1 py-3.5 px-4 text-xs font-bold transition flex items-center justify-center gap-2 border-b-2 ${
                activeTab === "profile"
                  ? "border-blue-600 text-blue-600 bg-white"
                  : "border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-100/50"
              }`}
            >
              <FaUser />
              <span>Personal Details</span>
            </button>

            <button
              onClick={() => setActiveTab("password")}
              className={`flex-1 py-3.5 px-4 text-xs font-bold transition flex items-center justify-center gap-2 border-b-2 ${
                activeTab === "password"
                  ? "border-blue-600 text-blue-600 bg-white"
                  : "border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-100/50"
              }`}
            >
              <FaShieldAlt />
              <span>Security & Password</span>
            </button>
          </div>

          <div className="p-6 sm:p-8">
            
            {/* TAB 1: PERSONAL DETAILS */}
            {activeTab === "profile" && (
              <form onSubmit={handleProfileSubmit} className="space-y-5">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Personal Details</h2>
                  <p className="text-xs text-slate-500">
                    Update your account info and display name details.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  
                  {/* Username (Read-only) */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                      <FaUser className="text-slate-400 text-xs" />
                      <span>Username</span>
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        value={profileData.username}
                        disabled
                        className="w-full px-3.5 py-2.5 bg-slate-100/70 border border-slate-200 text-slate-500 rounded-xl text-xs font-semibold cursor-not-allowed pr-8"
                      />
                      <FaLock className="absolute right-3 top-3 text-slate-400 text-xs" />
                    </div>
                    <p className="text-[10px] text-slate-400">Username cannot be changed.</p>
                  </div>

                  {/* Email */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                      <FaEnvelope className="text-slate-400 text-xs" />
                      <span>Email Address</span>
                    </label>
                    <input
                      type="email"
                      value={profileData.email}
                      onChange={(e) =>
                        setProfileData({ ...profileData, email: e.target.value })
                      }
                      placeholder="your.email@example.com"
                      className="w-full px-3.5 py-2.5 border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 rounded-xl text-xs font-semibold text-slate-800 outline-none transition"
                    />
                  </div>

                  {/* First Name */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      First Name
                    </label>
                    <input
                      type="text"
                      value={profileData.first_name}
                      onChange={(e) =>
                        setProfileData({ ...profileData, first_name: e.target.value })
                      }
                      placeholder="e.g. John"
                      className="w-full px-3.5 py-2.5 border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 rounded-xl text-xs font-semibold text-slate-800 outline-none transition"
                    />
                  </div>

                  {/* Last Name */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Last Name
                    </label>
                    <input
                      type="text"
                      value={profileData.last_name}
                      onChange={(e) =>
                        setProfileData({ ...profileData, last_name: e.target.value })
                      }
                      placeholder="e.g. Doe"
                      className="w-full px-3.5 py-2.5 border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 rounded-xl text-xs font-semibold text-slate-800 outline-none transition"
                    />
                  </div>

                </div>

                {/* Save Button */}
                <div className="pt-4 flex justify-end">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="flex items-center gap-2 px-6 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white font-semibold text-xs rounded-xl shadow-sm transition"
                  >
                    {savingProfile ? (
                      <>
                        <FaSpinner className="animate-spin text-xs" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <FaCheckCircle className="text-xs" />
                        <span>Save Profile Changes</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}

            {/* TAB 2: CHANGE PASSWORD */}
            {activeTab === "password" && (
              <form onSubmit={handlePasswordSubmit} className="space-y-5">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Change Password</h2>
                  <p className="text-xs text-slate-500">
                    Ensure your account stays secure by using a strong password.
                  </p>
                </div>

                <div className="max-w-md space-y-4 pt-2">
                  
                  {/* Current Password */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                      <FaKey className="text-slate-400 text-xs" />
                      <span>Current Password</span>
                    </label>
                    <input
                      type="password"
                      required
                      value={passwordData.current_password}
                      onChange={(e) =>
                        setPasswordData({
                          ...passwordData,
                          current_password: e.target.value,
                        })
                      }
                      placeholder="Enter your current password"
                      className="w-full px-3.5 py-2.5 border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 rounded-xl text-xs font-semibold text-slate-800 outline-none transition"
                    />
                  </div>

                  {/* New Password */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                      <FaLock className="text-slate-400 text-xs" />
                      <span>New Password</span>
                    </label>
                    <input
                      type="password"
                      required
                      value={passwordData.new_password}
                      onChange={(e) =>
                        setPasswordData({
                          ...passwordData,
                          new_password: e.target.value,
                        })
                      }
                      placeholder="Enter new password (min. 6 chars)"
                      className="w-full px-3.5 py-2.5 border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 rounded-xl text-xs font-semibold text-slate-800 outline-none transition"
                    />
                  </div>

                  {/* Confirm Password */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                      <FaLock className="text-slate-400 text-xs" />
                      <span>Confirm New Password</span>
                    </label>
                    <input
                      type="password"
                      required
                      value={passwordData.confirm_password}
                      onChange={(e) =>
                        setPasswordData({
                          ...passwordData,
                          confirm_password: e.target.value,
                        })
                      }
                      placeholder="Re-enter new password"
                      className="w-full px-3.5 py-2.5 border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 rounded-xl text-xs font-semibold text-slate-800 outline-none transition"
                    />
                  </div>

                </div>

                {/* Submit Button */}
                <div className="pt-4 flex justify-start">
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-semibold text-xs rounded-xl shadow-sm transition"
                  >
                    {savingPassword ? (
                      <>
                        <FaSpinner className="animate-spin text-xs" />
                        <span>Updating...</span>
                      </>
                    ) : (
                      <>
                        <FaShieldAlt className="text-xs" />
                        <span>Update Password</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}

          </div>
        </div>

      </div>
    </div>
  );
};

export default Profile;
