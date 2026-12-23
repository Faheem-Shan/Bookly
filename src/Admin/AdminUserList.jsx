// import React, { useEffect, useState } from "react";
// import toast from "react-hot-toast";

// const API_URL = "http://127.0.0.1:8000/api/admin/users/";

// const AdminUserList = () => {
//   const [users, setUsers] = useState([]);
//   const [loading, setLoading] = useState(true);

//   // Fetch all users
//   const fetchUsers = async () => {
//     try {
//       const res = await fetch(API_URL);
//       if (!res.ok) throw new Error("Failed to fetch");
//       const data = await res.json();
//       setUsers(data);
//     } catch (error) {
//       console.error(error);
//       toast.error("Failed to load users");
//     } finally {
//       setLoading(false);
//     }
//   };

//   useEffect(() => {
//     fetchUsers();
//   }, []);

//   // Block / Unblock a user
//   const handleToggleBlock = async (userId, currentStatus, userName) => {
//     const confirmAction = window.confirm(
//       `Are you sure you want to ${currentStatus ? "unblock" : "block"} ${userName}?`
//     );
//     if (!confirmAction) return;

//     try {
//       const response = await fetch(`${API_URL}/${userId}`, {
//         method: "PATCH",
//         headers: { "Content-Type": "application/json" },
//         body: JSON.stringify({ isBlocked: !currentStatus }),
//       });

//       if (!response.ok) throw new Error("Failed to update user");

//       // Update state locally
//       setUsers((prev) =>
//         prev.map((user) =>
//           user.id === userId ? { ...user, isBlocked: !currentStatus } : user
//         )
//       );

//       toast.success(
//         `User ${currentStatus ? "unblocked" : "blocked"} successfully`
//       );
//     } catch (error) {
//       console.error(error);
//       toast.error("Failed to update user status");
//     }
//   };

//   if (loading) {
//     return <div className="text-center py-10 text-gray-600">Loading users...</div>;
//   }

//   return (
//     <div className="max-w-5xl mx-auto p-6">
//       <h1 className="text-2xl font-semibold mb-6 text-gray-800">Manage Users</h1>

//       {/* Small Stats */}
//       <div className="flex gap-4 mb-6">
//         <div className="bg-blue-100 text-blue-800 px-4 py-2 rounded-lg">
//           Total: {users.length}
//         </div>
//         <div className="bg-green-100 text-green-800 px-4 py-2 rounded-lg">
//           Active: {users.filter((u) => !u.isBlocked).length}
//         </div>
//         <div className="bg-red-100 text-red-800 px-4 py-2 rounded-lg">
//           Blocked: {users.filter((u) => u.isBlocked).length}
//         </div>
//       </div>

//       {/* Users Table */}
//       <div className="bg-white border rounded-lg shadow-sm overflow-x-auto">
//         <table className="min-w-full text-sm text-gray-700">
//           <thead className="bg-gray-100">
//             <tr>
//               <th className="py-3 px-4 text-left">User</th>
//               <th className="py-3 px-4 text-left">Email</th>
//               <th className="py-3 px-4 text-left">Status</th>
//               <th className="py-3 px-4 text-center">Action</th>
//             </tr>
//           </thead>
//           <tbody>
//             {users.length > 0 ? (
//               users.map((user) => (
//                 <tr key={user.id} className="border-t hover:bg-gray-50">
//                   <td className="py-3 px-4 font-medium">{user.name}</td>
//                   <td className="py-3 px-4">{user.email}</td>
//                   <td className="py-3 px-4">
//                     <span
//                       className={`px-2 py-1 rounded-full text-xs font-semibold ${
//                         user.isBlocked
//                           ? "bg-red-100 text-red-700"
//                           : "bg-green-100 text-green-700"
//                       }`}
//                     >
//                       {user.isBlocked ? "Blocked" : "Active"}
//                     </span>
//                   </td>
//                   <td className="py-3 px-4 text-center">
//                     <button
//                       onClick={() =>
//                         handleToggleBlock(user.id, user.isBlocked, user.name)
//                       }
//                       className={`px-3 py-1.5 rounded-md text-white font-medium text-xs transition ${
//                         user.isBlocked
//                           ? "bg-green-500 hover:bg-green-600"
//                           : "bg-red-500 hover:bg-red-600"
//                       }`}
//                     >
//                       {user.isBlocked ? "Unblock" : "Block"}
//                     </button>
//                   </td>
//                 </tr>
//               ))
//             ) : (
//               <tr>
//                 <td
//                   colSpan="4"
//                   className="text-center text-gray-500 py-6 italic"
//                 >
//                   No users found
//                 </td>
//               </tr>
//             )}
//           </tbody>
//         </table>
//       </div>
//     </div>
//   );
// };

// export default AdminUserList;

import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import api from "../api/axios";

const AdminUserList = () => {
  const [users, setUsers] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);

  const currentUsername = JSON.parse(localStorage.getItem('user'))?.username || "";

  // Fetch all users from Django using central Axios instance
  const fetchUsers = async () => {
    try {
      const res = await api.get("admin/users/");
      setUsers(res.data);
    } catch (error) {
      console.error(error);
      toast.error("Failed to load users");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  // Block / Unblock a user using Django PATCH
  const handleToggleBlock = async (userId, currentStatus, userName, userRole) => {
    if (userRole === 'admin' || userName === currentUsername) {
      toast.error("Admin accounts cannot be blocked!");
      return;
    }

    const confirmAction = window.confirm(
      `Are you sure you want to ${currentStatus ? "unblock" : "block"} user "${userName}"?`
    );
    if (!confirmAction) return;

    try {
      const response = await api.patch(`admin/users/${userId}/toggle-block/`);
      const data = response.data;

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
      const errMsg = error.response?.data?.error || error.message || "Failed to update user status";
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
    <div className="max-w-6xl mx-auto p-6">
      <div className="flex flex-col md:flex-row justify-between items-center mb-8 gap-4">
        <h1 className="text-3xl font-bold text-gray-800">User Management</h1>
        
        {/* Search bar */}
        <div className="w-full md:w-72">
          <input
            type="text"
            placeholder="Search username or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-sm"
          />
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="bg-blue-50 border border-blue-200 p-5 rounded-xl shadow-sm">
          <p className="text-blue-600 text-xs font-bold uppercase tracking-wider">Total Registered Users</p>
          <p className="text-3xl font-black text-blue-900 mt-1">{users.length}</p>
        </div>
        <div className="bg-green-50 border border-green-200 p-5 rounded-xl shadow-sm">
          <p className="text-green-600 text-xs font-bold uppercase tracking-wider">Active Customers</p>
          <p className="text-3xl font-black text-green-900 mt-1">{users.filter((u) => !u.is_blocked).length}</p>
        </div>
        <div className="bg-red-50 border border-red-200 p-5 rounded-xl shadow-sm">
          <p className="text-red-600 text-xs font-bold uppercase tracking-wider">Blocked Accounts</p>
          <p className="text-3xl font-black text-red-900 mt-1">{users.filter((u) => u.is_blocked).length}</p>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-xl shadow-md border border-gray-100 overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Username</th>
              <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Email</th>
              <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Role</th>
              <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase tracking-wider">Status</th>
              <th className="px-6 py-4 text-center text-xs font-bold text-gray-500 uppercase tracking-wider">Action</th>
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
                    <td className="px-6 py-4 whitespace-nowrap font-bold text-gray-900 flex items-center gap-2">
                      {user.username}
                      {isSelf && <span className="bg-gray-200 text-gray-700 text-[10px] px-2 py-0.5 rounded font-mono">(You)</span>}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-gray-600 text-sm">{user.email || '—'}</td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2.5 py-1 rounded-md text-xs font-extrabold uppercase tracking-tight ${
                        isAdmin ? 'bg-purple-100 text-purple-800 border border-purple-200' : 'bg-gray-100 text-gray-700'
                      }`}>
                        {user.role || 'user'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-bold ${
                          user.is_blocked
                            ? "bg-red-100 text-red-600"
                            : "bg-green-100 text-green-600"
                        }`}
                      >
                        {user.is_blocked ? "Blocked" : "Active"}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      {isProtected ? (
                        <span className="text-xs text-gray-400 font-semibold italic bg-gray-100 px-3 py-1.5 rounded-lg border border-gray-200 inline-block cursor-not-allowed">
                          🛡️ Protected (Admin)
                        </span>
                      ) : (
                        <button
                          onClick={() =>
                            handleToggleBlock(user.id, user.is_blocked, user.username, user.role)
                          }
                          className={`px-4 py-2 rounded-lg text-white text-xs font-bold transition shadow-sm ${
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
                <td colSpan="5" className="px-6 py-10 text-center text-gray-400 italic">
                  No matching users found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AdminUserList;