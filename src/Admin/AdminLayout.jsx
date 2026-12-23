import React from "react";
import { Outlet } from "react-router-dom";
import AdminSidebar from "./AdminSidebar";

const AdminLayout = () => {
    return (
        <div className="flex h-screen w-screen bg-[#f8fafc] overflow-hidden">
            {/* Hover-expanding sidebar (w-20 to w-64) */}
            <AdminSidebar />
            
            {/* Main content dynamically shrinks and expands with smooth transition */}
            <main className="flex-1 min-w-0 h-screen overflow-y-auto p-4 md:p-8 lg:p-10 transition-all duration-300 ease-in-out">
                <Outlet />
            </main>
        </div>
    );
};

export default AdminLayout;