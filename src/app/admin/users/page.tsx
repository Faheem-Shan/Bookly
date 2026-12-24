"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { errorMessage } from "@/services/api";
import { getUsers, toggleUserBlock } from "@/services/admin.service";
import { useAuth } from "@/context/AuthContext";
import type { User } from "@/types";
import { FiShield } from 'react-icons/fi';

export default function AdminUserListPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);

  // The logged-in admin (AuthContext restores it from localStorage after mount)
  const { user: currentUser } = useAuth();
  const currentUsername = currentUser?.username || "";

  // Fetch all users from Django using central Axios instance
  const fetchUsers = async () => {
    try {
      setUsers(await getUsers());
    } catch (error) {
      console.error(error);
      toast.error("Failed to load users");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchUsers();
  }, []);

  // Block / Unblock a user using Django PATCH
  const handleToggleBlock = async (userId: number, currentStatus: boolean, userName: string, userRole: string) => {
    if (userRole === 'admin' || userName === currentUsername) {
      toast.error("Admin accounts cannot be blocked!");
      return;
    }

    const confirmAction = window.confirm(
      `Are you sure you want to ${currentStatus ? "unblock" : "block"} user "${userName}"?`
    );
    if (!confirmAction) return;

    try {
      const data = await toggleUserBlock(userId);

      setUsers((prev) =>
        prev.map((user) =>
          user.id === userId ? { ...user, is_blocked: data.is_blocked } : user
        )
      );

      toast.success(
        `User "${userName}" ${data.is_blocked ? "blocked" : "unblocked"} successfully`
      );
    } catch (error) {
      console.error(error);
      const errMsg = errorMessage(error, (error instanceof Error && error.message) || "Failed to update user status");
      toast.error(errMsg);
    }
  };

  const filteredUsers = users.filter((u) =>
    u.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
    u.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) {
    return <div className="text-center py-20 text-xl text-gray-500">Loading users...</div>;
  }

  return (
    <div className="max-w-[96rem] mx-auto">
      {/* Header card, same layout as the other admin pages */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-4 sm:p-6 rounded-2xl border border-gray-100 shadow-sm mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">User Management</h1>
          <p className="text-sm md:text-base text-gray-500 mt-0.5">Customer and admin accounts ({users.length} total)</p>
        </div>

        <div className="w-full md:w-72">
          <input
            type="text"
            placeholder="Search username or email..."
            aria-label="Search users"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm"
          />
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        <div className="bg-blue-50 border border-blue-200 p-5 rounded-xl shadow-sm">
          <p className="text-blue-600 text-sm font-bold uppercase tracking-wider">Total Registered Users</p>
          <p className="text-3xl font-bold text-blue-900 mt-1">{users.length}</p>
        </div>
        <div className="bg-green-50 border border-green-200 p-5 rounded-xl shadow-sm">
          <p className="text-green-600 text-sm font-bold uppercase tracking-wider">Active Accounts</p>
          <p className="text-3xl font-bold text-green-900 mt-1">{users.filter((u) => !u.is_blocked).length}</p>
        </div>
        <div className="bg-red-50 border border-red-200 p-5 rounded-xl shadow-sm">
          <p className="text-red-600 text-sm font-bold uppercase tracking-wider">Blocked Accounts</p>
          <p className="text-3xl font-bold text-red-900 mt-1">{users.filter((u) => u.is_blocked).length}</p>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-xl shadow-md border border-gray-100 overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-2 sm:px-3 md:px-6 py-4 text-left text-sm font-bold text-gray-500 uppercase tracking-wider">Username</th>
              <th className="hidden md:table-cell px-2 sm:px-3 md:px-6 py-4 text-left text-sm font-bold text-gray-500 uppercase tracking-wider">Email</th>
              <th className="hidden sm:table-cell px-2 sm:px-3 md:px-6 py-4 text-left text-sm font-bold text-gray-500 uppercase tracking-wider">Role</th>
              <th className="hidden sm:table-cell px-2 sm:px-3 md:px-6 py-4 text-left text-sm font-bold text-gray-500 uppercase tracking-wider">Status</th>
              <th className="px-2 sm:px-3 md:px-6 py-4 text-center text-sm font-bold text-gray-500 uppercase tracking-wider">Action</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {filteredUsers.length > 0 ? (
              filteredUsers.map((user) => {
                const isAdmin = user.role === 'admin';
                const isSelf = user.username === currentUsername;
                const isProtected = isAdmin || isSelf;

                return (
                  <tr key={user.id} className="hover:bg-gray-50 transition">
                    <td className="px-2 sm:px-3 md:px-6 py-4 whitespace-nowrap font-bold text-gray-900 flex items-center gap-2">
                      {user.username}
                      {isSelf && <span className="bg-gray-200 text-gray-700 text-xs px-2 py-0.5 rounded font-mono">(You)</span>}
                    </td>
                    <td className="hidden md:table-cell px-2 sm:px-3 md:px-6 py-4 whitespace-nowrap text-gray-600 text-base">{user.email || '—'}</td>
                    <td className="hidden sm:table-cell px-2 sm:px-3 md:px-6 py-4 whitespace-nowrap">
                      <span className={`px-2.5 py-1 rounded-md text-sm font-semibold uppercase tracking-tight ${
                        isAdmin ? 'bg-purple-100 text-purple-800 border border-purple-200' : 'bg-gray-100 text-gray-700'
                      }`}>
                        {user.role || 'user'}
                      </span>
                    </td>
                    <td className="hidden sm:table-cell px-2 sm:px-3 md:px-6 py-4 whitespace-nowrap">
                      <span
                        className={`px-3 py-1 rounded-full text-sm font-bold ${
                          user.is_blocked
                            ? "bg-red-100 text-red-600"
                            : "bg-green-100 text-green-600"
                        }`}
                      >
                        {user.is_blocked ? "Blocked" : "Active"}
                      </span>
                    </td>
                    <td className="px-2 sm:px-3 md:px-6 py-4 whitespace-nowrap text-center">
                      {isProtected ? (
                        <span className="text-sm text-gray-400 font-semibold italic bg-gray-100 px-3 py-1.5 rounded-lg border border-gray-200 inline-block cursor-not-allowed">
                          <FiShield className="inline h-3.5 w-3.5 mr-1 -mt-0.5" />Protected<span className="hidden sm:inline"> (Admin)</span>
                        </span>
                      ) : (
                        <button
                          onClick={() =>
                            handleToggleBlock(user.id, user.is_blocked, user.username, user.role)
                          }
                          className={`px-4 py-2 rounded-lg text-white text-sm font-bold transition shadow-sm ${
                            user.is_blocked
                              ? "bg-emerald-600 hover:bg-emerald-700"
                              : "bg-rose-600 hover:bg-rose-700"
                          }`}
                        >
                          {user.is_blocked ? "Unblock User" : "Block User"}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={5} className="px-6 py-10 text-center text-gray-400 italic">
                  No matching users found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
