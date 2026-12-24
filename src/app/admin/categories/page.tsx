"use client";

import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { FaPlusCircle, FaCheck, FaTimes } from 'react-icons/fa';
import { errorData, errorMessage } from '@/services/api';
import { createCategory, deleteCategory, getAdminCategories, renameCategory } from '@/services/admin.service';
import type { Category } from '@/types';

// First message of a {"name": ["..."]} field error, if any
const nameError = (error: unknown): string | undefined => {
    const name = errorData(error)?.name;
    return Array.isArray(name) && typeof name[0] === 'string' ? name[0] : undefined;
};

export default function AdminCategoryListPage() {
    const [categories, setCategories] = useState<Category[]>([]);
    const [loading, setLoading] = useState(true);
    const [newCategoryName, setNewCategoryName] = useState('');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [editingName, setEditingName] = useState('');

    // Fetch Categories
    const fetchCategories = async () => {
        setLoading(true);
        try {
            setCategories(await getAdminCategories());
        } catch {
            toast.error('Error loading categories');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        fetchCategories();
    }, []);

    // Add Category
    const handleAddCategory = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const trimmedName = newCategoryName.trim();
        if (!trimmedName) return toast.error('Category name cannot be empty.');

        try {
            const created = await createCategory(trimmedName);
            setCategories(prev => [...prev, created]);
            setNewCategoryName('');
            toast.success(`Category "${trimmedName}" added!`);
        } catch (error) {
            toast.error(nameError(error) || 'Error adding category');
        }
    };

    // Delete Category
    const handleDelete = async (id: number, name: string) => {
        if (!window.confirm(`Delete the category "${name}"?\n\nThis only works when no books are in it.`)) return;

        try {
            await deleteCategory(id);
            setCategories(prev => prev.filter(cat => cat.id !== id));
            toast.success(`Category "${name}" removed.`);
        } catch (error) {
            toast.error(errorMessage(error, 'Error deleting category. It might be linked to existing books.'));
        }
    };

    // Edit Category
    const startEdit = (category: Category) => {
        setEditingId(category.id);
        setEditingName(category.name);
    };

    const handleEditSave = async (category: Category) => {
        const newName = editingName.trim();
        if (newName === category.name) {
            setEditingId(null);
            return;
        }
        if (!newName) return toast.error('Name cannot be empty.');

        try {
            const updated = await renameCategory(category.id, newName);
            setCategories(prev =>
                prev.map(cat => cat.id === category.id ? { ...cat, name: updated.name } : cat)
            );
            setEditingId(null);
            toast.success(`Category renamed to "${newName}"`);
        } catch (error) {
            toast.error(nameError(error) || 'Failed to update category');
        }
    };

    return (
        <div className="max-w-[96rem] mx-auto space-y-6">
            <div className="bg-white p-4 sm:p-6 rounded-2xl border border-gray-100 shadow-sm">
                <h2 className="text-2xl font-bold text-gray-900">Book Categories</h2>
                <p className="text-sm md:text-base text-gray-500 mt-0.5">Manage book genres and catalog taxonomy ({categories.length} categories)</p>

                {/* Add Category Input Form */}
                <form onSubmit={handleAddCategory} className="mt-5 flex gap-3 max-w-lg">
                    <input
                        type="text"
                        placeholder="e.g. Science Fiction, Self Help, Biography..."
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        className="flex-1 min-w-0 px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                    <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-slate-900 hover:bg-black text-white text-sm font-bold rounded-xl shadow-sm transition active:scale-95"
                    >
                        <FaPlusCircle className="text-sm" />
                        <span>Add</span>
                    </button>
                </form>
            </div>

            {/* Category Table */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
                {loading ? (
                    <div className="text-center py-20 text-gray-400 text-sm animate-pulse">Loading categories...</div>
                ) : categories.length === 0 ? (
                    <div className="text-center py-16 text-gray-400 text-sm">No categories found. Create one above.</div>
                ) : (
                    <table className="w-full text-left divide-y divide-gray-100 text-sm">
                        <thead className="bg-gray-50/70 text-xs font-bold text-gray-400 uppercase tracking-wider">
                            <tr>
                                <th className="hidden sm:table-cell px-6 py-3.5 w-16">ID</th>
                                <th className="px-3 sm:px-6 py-3.5">Category Name</th>
                                <th className="px-3 sm:px-6 py-3.5 text-right sm:w-36">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                            {categories.map((cat) => (
                                <tr key={cat.id} className="hover:bg-gray-50/60 transition-colors">
                                    <td className="hidden sm:table-cell px-6 py-4 font-mono font-bold text-gray-400">#{cat.id}</td>
                                    <td className="px-3 sm:px-6 py-4 font-bold text-gray-900">
                                        {editingId === cat.id ? (
                                            <input
                                                type="text"
                                                value={editingName}
                                                onChange={(e) => setEditingName(e.target.value)}
                                                className="px-3 py-1 border border-slate-900 rounded-lg text-sm font-bold outline-none"
                                                autoFocus
                                            />
                                        ) : (
                                            cat.name
                                        )}
                                    </td>
                                    <td className="px-3 sm:px-6 py-4 text-right whitespace-nowrap">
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
                                                    className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-slate-900 hover:text-white text-gray-700 font-bold text-xs transition"
                                                >
                                                    Edit
                                                </button>
                                                <button
                                                    onClick={() => handleDelete(cat.id, cat.name)}
                                                    className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-600 font-bold text-xs transition"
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
}
