import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { FaEdit, FaTrash, FaPlusCircle, FaCheck, FaTimes } from 'react-icons/fa';
import api from '../api/axios';

const AdminCategoryList = () => {
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [newCategoryName, setNewCategoryName] = useState('');
    const [editingId, setEditingId] = useState(null);
    const [editingName, setEditingName] = useState('');

    // Fetch Categories
    const fetchCategories = async () => {
        setLoading(true);
        try {
            const response = await api.get('admin/categories/');
            setCategories(response.data);
        } catch {
            toast.error('Error loading categories');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchCategories();
    }, []);

    // Add Category
    const handleAddCategory = async (e) => {
        e.preventDefault();
        const trimmedName = newCategoryName.trim();
        if (!trimmedName) return toast.error('Category name cannot be empty.');

        try {
            const response = await api.post('admin/categories/', { name: trimmedName });
            setCategories(prev => [...prev, response.data]);
            setNewCategoryName('');
            toast.success(`Category "${trimmedName}" added!`);
        } catch (error) {
            toast.error(error.response?.data?.name?.[0] || 'Error adding category');
        }
    };

    // Delete Category
    const handleDelete = async (id, name) => {
        if (!window.confirm(`Delete category: "${name}"?`)) return;

        try {
            await api.delete(`admin/categories/${id}/`);
            setCategories(prev => prev.filter(cat => cat.id !== id));
            toast.success(`Category "${name}" removed.`);
        } catch (error) {
            toast.error(error.response?.data?.error || 'Error deleting category. It might be linked to existing books.');
        }
    };

    // Edit Category
    const startEdit = (category) => {
        setEditingId(category.id);
        setEditingName(category.name);
    };
    
    const handleEditSave = async (category) => {
        const newName = editingName.trim();
        if (newName === category.name) {
            setEditingId(null);
            return;
        }
        if (!newName) return toast.error('Name cannot be empty.');

        try {
            const response = await api.patch(`admin/categories/${category.id}/`, { name: newName });
            setCategories(prev =>
                prev.map(cat => cat.id === category.id ? { ...cat, name: response.data.name } : cat)
            );
            setEditingId(null);
            toast.success(`Category renamed to "${newName}"`);
        } catch (error) {
            toast.error(error.response?.data?.name?.[0] || 'Failed to update category');
        }
    };

    return (
        <div className="max-w-4xl mx-auto space-y-6">
            <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                <h2 className="text-2xl font-bold text-gray-900">Book Categories</h2>
                <p className="text-xs md:text-sm text-gray-500 mt-0.5">Manage book genres and catalog taxonomy ({categories.length} categories)</p>

                {/* Add Category Input Form */}
                <form onSubmit={handleAddCategory} className="mt-5 flex gap-3 max-w-lg">
                    <input
                        type="text"
                        placeholder="e.g. Science Fiction, Self Help, Biography..."
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        className="flex-1 px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                    <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl shadow-sm transition active:scale-95"
                    >
                        <FaPlusCircle className="text-xs" />
                        <span>Add</span>
                    </button>
                </form>
            </div>

            {/* Category Table */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                {loading ? (
                    <div className="text-center py-20 text-gray-400 text-xs animate-pulse">Loading categories...</div>
                ) : categories.length === 0 ? (
                    <div className="text-center py-16 text-gray-400 text-xs">No categories found. Create one above.</div>
                ) : (
                    <table className="w-full text-left divide-y divide-gray-100 text-xs">
                        <thead className="bg-gray-50/70 text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                            <tr>
                                <th className="px-6 py-3.5 w-16">ID</th>
                                <th className="px-6 py-3.5">Category Name</th>
                                <th className="px-6 py-3.5 text-right w-36">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                            {categories.map((cat) => (
                                <tr key={cat.id} className="hover:bg-gray-50/60 transition-colors">
                                    <td className="px-6 py-4 font-mono font-bold text-gray-400">#{cat.id}</td>
                                    <td className="px-6 py-4 font-bold text-gray-900">
                                        {editingId === cat.id ? (
                                            <input
                                                type="text"
                                                value={editingName}
                                                onChange={(e) => setEditingName(e.target.value)}
                                                className="px-3 py-1 border border-slate-900 rounded-lg text-xs font-bold outline-none"
                                                autoFocus
                                            />
                                        ) : (
                                            cat.name
                                        )}
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        {editingId === cat.id ? (
                                            <div className="flex items-center justify-end gap-2">
                                                <button
                                                    onClick={() => handleEditSave(cat)}
                                                    className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white transition"
                                                >
                                                    <FaCheck size={12} />
                                                </button>
                                                <button
                                                    onClick={() => setEditingId(null)}
                                                    className="p-1.5 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 transition"
                                                >
                                                    <FaTimes size={12} />
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="flex items-center justify-end gap-2">
                                                <button
                                                    onClick={() => startEdit(cat)}
                                                    className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-slate-900 hover:text-white text-gray-700 font-bold text-[11px] transition"
                                                >
                                                    Edit
                                                </button>
                                                <button
                                                    onClick={() => handleDelete(cat.id, cat.name)}
                                                    className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-600 font-bold text-[11px] transition"
                                                >
                                                    Delete
                                                </button>
                                            </div>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
};

export default AdminCategoryList;