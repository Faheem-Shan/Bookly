"use client";

import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { useRouter } from 'next/navigation';
import { HiOutlineSearch, HiOutlineTrash, HiOutlineCheck, HiOutlineBan, HiOutlinePlus } from 'react-icons/hi';
import { deleteProduct, getAdminProducts, setProductStock } from '@/services/admin.service';
import { getMediaUrl } from '@/utils/media';
import type { Book } from '@/types';
import { FiBook } from 'react-icons/fi';

export default function AdminProductListPage() {
    const [products, setProducts] = useState<Book[]>([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const router = useRouter();

    const fetchProducts = async () => {
        setLoading(true);
        setError(null);
        try {
            setProducts(await getAdminProducts());
        } catch {
            setError('Failed to fetch product catalog');
            toast.error('Failed to load products');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        fetchProducts();
    }, []);

    // Search Logic
    const filteredProducts = products.filter(product =>
        (product.title || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (product.category_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (product.author || '').toLowerCase().includes(searchTerm.toLowerCase())
    );

    // Single item stock update
    const handleSetStock = async (id: number, currentStock: number) => {
        const newStockInput = window.prompt(`Enter new stock quantity for this book (current: ${currentStock}):`, String(currentStock > 0 ? currentStock : 10));
        if (newStockInput === null) return;

        const newStock = parseInt(newStockInput, 10);
        if (isNaN(newStock) || newStock < 0) {
            toast.error("Please enter a valid non-negative number");
            return;
        }

        try {
            await setProductStock(id, newStock);
            setProducts(prev => prev.map(p => p.id === id ? { ...p, stock: newStock } : p));
            toast.success(`Stock updated to ${newStock} units!`);
        } catch {
            toast.error("Failed to update stock");
        }
    };

    // Single item delete
    const handleDelete = async (id: number, name: string) => {
        if (!window.confirm(`Delete "${name}"?\n\nIt will be hidden from the shop. Past orders keep their record.`)) {
            return;
        }

        try {
            await deleteProduct(id);
            setProducts(prev => prev.filter(p => p.id !== id));
            setSelectedIds(prev => prev.filter(item => item !== id));
            toast.success(`Product "${name}" deleted.`);
        } catch {
            toast.error("Failed to delete product");
        }
    };

    // Bulk selection handlers
    const toggleSelectAll = () => {
        if (selectedIds.length === filteredProducts.length) {
            setSelectedIds([]);
        } else {
            setSelectedIds(filteredProducts.map(p => p.id));
        }
    };

    const toggleSelectItem = (id: number) => {
        setSelectedIds(prev => 
            prev.includes(id) ? prev.filter(itemId => itemId !== id) : [...prev, id]
        );
    };

    // Bulk Actions
    const handleBulkSetStock = async (stockAmount: number) => {
        if (selectedIds.length === 0) return;
        const confirmMsg = `Set stock of ${selectedIds.length} books to ${stockAmount} units?`;
        if (!window.confirm(confirmMsg)) return;

        try {
            await Promise.all(
                selectedIds.map(id => setProductStock(id, stockAmount))
            );
            setProducts(prev => prev.map(p => selectedIds.includes(p.id) ? { ...p, stock: stockAmount } : p));
            toast.success(`Updated stock for ${selectedIds.length} books!`);
            setSelectedIds([]);
        } catch {
            toast.error("Failed to perform bulk stock update");
        }
    };

    const handleBulkDelete = async () => {
        if (selectedIds.length === 0) return;
        if (!window.confirm(`Delete ${selectedIds.length} selected books?\n\nThey will be hidden from the shop. Past orders keep their record.`)) return;

        try {
            await Promise.all(
                selectedIds.map(id => deleteProduct(id))
            );
            setProducts(prev => prev.filter(p => !selectedIds.includes(p.id)));
            toast.success(`Deleted ${selectedIds.length} books successfully.`);
            setSelectedIds([]);
        } catch {
            toast.error("Failed to delete selected books");
        }
    };

    const getImageUrl = getMediaUrl;

    if (loading) return <div className="text-center py-20 text-base text-gray-500 animate-pulse">Loading catalog...</div>;
    if (error) return <div className="text-center py-20 text-base text-red-600 font-semibold">{error}</div>;

    const isAllSelected = filteredProducts.length > 0 && selectedIds.length === filteredProducts.length;

    return (
        <div className="max-w-[96rem] mx-auto space-y-6">
            
            {/* Header with Search and Add Button */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-4 sm:p-6 rounded-2xl border border-gray-100 shadow-sm">
                <div>
                    <h2 className="text-2xl font-bold text-gray-900">Book Catalog</h2>
                    <p className="text-sm md:text-base text-gray-500 mt-0.5">Manage stock, pricing, and book catalog entries ({filteredProducts.length} items)</p>
                </div>
                
                <div className="flex items-center gap-3 w-full md:w-auto flex-wrap">
                    <div className="relative flex-1 min-w-0 md:w-72">
                        <HiOutlineSearch className="absolute left-3.5 top-3 text-gray-400 text-base" />
                        <input 
                            type="text"
                            placeholder="Search title, author, or genre..."
                            className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900 text-sm font-semibold"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>

                    <button
                        onClick={() => router.push('/admin/product-form')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-black text-white text-sm font-bold rounded-xl shadow-sm transition active:scale-95 flex-shrink-0"
                    >
                        <HiOutlinePlus className="text-base" />
                        <span>Add New Book</span>
                    </button>
                </div>
            </div>

            {/* ── Bulk Actions Bar (Appears when items are selected) ──────────── */}
            {selectedIds.length > 0 && (
                <div className="flex items-center justify-between p-4 bg-slate-900 text-white rounded-2xl shadow-lg border border-slate-800 animate-fadeIn flex-wrap gap-3">
                    <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-rose-500 text-white font-semibold text-sm flex items-center justify-center">
                            {selectedIds.length}
                        </span>
                        <span className="text-sm font-medium">Books Selected</span>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                        <button
                            onClick={() => handleBulkSetStock(20)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-800 hover:bg-emerald-600 text-white text-sm font-bold rounded-lg transition"
                        >
                            <HiOutlineCheck className="text-base" />
                            <span>Set Stock (20 Units)</span>
                        </button>

                        <button
                            onClick={() => handleBulkSetStock(0)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-800 hover:bg-amber-600 text-white text-sm font-bold rounded-lg transition"
                        >
                            <HiOutlineBan className="text-base" />
                            <span>Mark Out of Stock</span>
                        </button>

                        <button
                            onClick={handleBulkDelete}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-sm font-bold rounded-lg transition"
                        >
                            <HiOutlineTrash className="text-base" />
                            <span>Bulk Delete</span>
                        </button>

                        <button
                            onClick={() => setSelectedIds([])}
                            className="px-3 py-1.5 bg-transparent hover:bg-slate-800 text-gray-300 text-sm font-semibold rounded-lg transition"
                        >
                            Deselect All
                        </button>
                    </div>
                </div>
            )}

            {/* Product Table */}
            <div className="overflow-x-auto bg-white rounded-2xl shadow-sm border border-gray-100">
                <table className="min-w-full divide-y divide-gray-100">
                    <thead className="bg-gray-50/70">
                        <tr>
                            <th className="hidden md:table-cell px-4 py-3.5 text-center w-10">
                                <input 
                                    type="checkbox" 
                                    checked={isAllSelected}
                                    onChange={toggleSelectAll}
                                    className="rounded border-gray-300 text-slate-900 focus:ring-slate-900 cursor-pointer w-4 h-4"
                                />
                            </th>
                            <th className="px-3 md:px-5 py-3.5 text-left text-sm font-bold text-gray-500 uppercase tracking-wider">Book</th>
                            <th className="hidden md:table-cell px-3 md:px-5 py-3.5 text-left text-sm font-bold text-gray-500 uppercase tracking-wider">Category</th>
                            <th className="hidden md:table-cell px-3 md:px-5 py-3.5 text-left text-sm font-bold text-gray-500 uppercase tracking-wider">Price</th>
                            <th className="hidden md:table-cell px-3 md:px-5 py-3.5 text-left text-sm font-bold text-gray-500 uppercase tracking-wider">Stock Units</th>
                            <th className="px-3 md:px-5 py-3.5 text-center text-sm font-bold text-gray-500 uppercase tracking-wider">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-50">
                        {filteredProducts.map((product) => {
                            const isAvailable = product.stock > 0;
                            const fullImgUrl = getImageUrl(product.image);
                            const isSelected = selectedIds.includes(product.id);

                            return (
                                <tr key={product.id} className={`transition-colors ${isSelected ? 'bg-indigo-50/40' : 'hover:bg-gray-50/60'}`}>
                                    {/* Selection Checkbox */}
                                    <td className="hidden md:table-cell px-4 py-4 text-center">
                                        <input 
                                            type="checkbox"
                                            checked={isSelected}
                                            onChange={() => toggleSelectItem(product.id)}
                                            className="rounded border-gray-300 text-slate-900 focus:ring-slate-900 cursor-pointer w-4 h-4"
                                        />
                                    </td>

                                    {/* Book Image + Title + Author */}
                                    <td className="px-3 md:px-5 py-4 md:whitespace-nowrap">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-14 bg-gray-100 rounded-lg overflow-hidden flex-shrink-0 border border-gray-200 shadow-sm relative flex items-center justify-center">
                                                {fullImgUrl ? (
                                                    <img 
                                                        src={fullImgUrl} 
                                                        alt={product.title} 
                                                        className="w-full h-full object-cover"
                                                        onError={(e) => {
                                                            const img = e.currentTarget;
                                                            img.style.display = 'none';
                                                            const fallback = img.nextSibling as HTMLElement | null;
                                                            if (fallback) fallback.style.display = 'flex';
                                                        }}
                                                    />
                                                ) : null}
                                                <div 
                                                    className="w-full h-full bg-gray-100 font-bold text-gray-400 text-base flex items-center justify-center"
                                                    style={{ display: fullImgUrl ? 'none' : 'flex' }}
                                                >
                                                    <FiBook className="h-5 w-5" />
                                                </div>
                                            </div>
                                            <div className="max-w-[7.5rem] min-[360px]:max-w-[9.5rem] sm:max-w-xs">
                                                <p className="font-medium text-sm text-gray-900 truncate" title={product.title}>
                                                    {product.title}
                                                </p>
                                                {product.author && (
                                                    <p className="text-xs text-gray-400 truncate">By {product.author}</p>
                                                )}
                                                {product.popular && (
                                                    <span className="inline-block bg-amber-50 text-amber-700 text-xs font-semibold px-1.5 py-0.2 rounded mt-0.5 border border-amber-200">
                                                        Popular
                                                    </span>
                                                )}
                                                {/* Phones: price and stock here instead of in their own columns */}
                                                <div className="md:hidden mt-1.5 flex flex-wrap items-center gap-2 text-sm">
                                                    <span className="font-semibold text-gray-900">₹{product.offer_price || product.price}</span>
                                                    <button
                                                        onClick={() => handleSetStock(product.id, product.stock)}
                                                        className={`px-2 py-0.5 rounded-lg text-xs font-bold text-white ${isAvailable ? 'bg-emerald-600' : 'bg-rose-600'}`}
                                                    >
                                                        {isAvailable ? `${product.stock} in stock` : 'Out of stock'}
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </td>

                                    {/* Category Badge */}
                                    <td className="hidden md:table-cell px-3 md:px-5 py-4 whitespace-nowrap">
                                        <span className="px-2.5 py-0.5 rounded-lg text-sm font-semibold bg-gray-100 text-gray-700 border border-gray-200">
                                            {product.category_name || 'General'}
                                        </span>
                                    </td>

                                    {/* Price */}
                                    <td className="hidden md:table-cell px-3 md:px-5 py-4 whitespace-nowrap text-sm">
                                        <div className="flex flex-col">
                                            <span className="font-semibold text-gray-900">
                                                ₹{product.offer_price || product.price}
                                            </span>
                                            {product.offer_price && (
                                                <span className="text-gray-400 text-xs line-through">
                                                    ₹{product.price}
                                                </span>
                                            )}
                                        </div>
                                    </td>

                                    {/* Stock Units & Toggle */}
                                    <td className="hidden md:table-cell px-3 md:px-5 py-4 whitespace-nowrap">
                                        <div className="flex items-center gap-3">
                                            <span className="font-medium text-sm text-gray-900 min-w-[50px]">
                                                {product.stock} units
                                            </span>
                                            <button
                                                onClick={() => handleSetStock(product.id, product.stock)}
                                                className={`px-2.5 py-1 rounded-lg text-xs font-bold text-white transition-all shadow-sm ${
                                                    isAvailable ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                                                }`}
                                                title="Click to restock or edit stock quantity"
                                            >
                                                {isAvailable ? 'In Stock' : 'Out of Stock'}
                                            </button>
                                        </div>
                                    </td>

                                    {/* Actions */}
                                    <td className="px-3 md:px-5 py-4 whitespace-nowrap text-center text-sm font-medium">
                                        <button 
                                            onClick={() => router.push(`/admin/product-form?id=${product.id}`)} 
                                            className="block md:inline-block w-full md:w-auto px-3 py-1 rounded-lg bg-gray-100 hover:bg-slate-900 hover:text-white mb-1.5 md:mb-0 md:mr-2 font-bold text-sm transition"
                                        >
                                            Edit
                                        </button>
                                        <button 
                                            onClick={() => handleDelete(product.id, product.title)} 
                                            className="block md:inline-block w-full md:w-auto px-3 py-1 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white font-bold text-sm transition"
                                        >
                                            Delete
                                        </button>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            {filteredProducts.length === 0 && (
                <div className="bg-white rounded-2xl p-12 text-center text-gray-400 text-sm border border-gray-100 shadow-sm">
                    No books found matching search term.
                </div>
            )}
        </div>
    );
}
