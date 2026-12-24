"use client";

import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { useSearchParams, useRouter } from 'next/navigation';
import { errorData } from '@/services/api';
import { createProduct, getAdminCategories, getAdminProduct, replaceProduct } from '@/services/admin.service';
import { getLanguages } from '@/services/book.service';
import type { Category } from '@/types';

interface ProductFormData {
    name: string;
    description: string;
    category: number | string; // Category ID
    language: string;
    price: string;
    offerPrice: string;
    stock: number | string; // Numerical stock quantity
    image: File | string | null; // File object OR existing URL string
    isPopular: boolean;
    author: string;
}

const initialProductData: ProductFormData = {
    name: '',
    description: '',
    category: '', // Category ID
    language: 'English',
    price: '',
    offerPrice: '',
    stock: 10,     // Numerical stock quantity
    image: null,   // File object OR existing URL string
    isPopular: false,
    author: '',
};

const AdminProductForm = () => {
    const [productData, setProductData] = useState<ProductFormData>(initialProductData);
    const [categories, setCategories] = useState<Category[]>([]);
    const [languages, setLanguages] = useState<string[]>(['English']);
    const searchParams = useSearchParams();
    const productId = searchParams.get('id');
    const isEditMode = Boolean(productId);
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const router = useRouter();

    useEffect(() => {
        return () => {
            if (imagePreview) URL.revokeObjectURL(imagePreview);
        };
    }, [imagePreview]);

    const fetchCategories = async () => {
        try {
            setCategories(await getAdminCategories());
            setLanguages(await getLanguages());
        } catch (err) {
            console.error(err);
            toast.error('Could not load categories');
        }
    };

    const fetchProductDetails = async (id: string) => {
        setLoading(true);
        try {
            const data = await getAdminProduct(id);

            setProductData({
                name: data.title || '',
                description: data.description || '',
                category: data.category || '',
                language: data.language || 'English',
                price: data.price || '',
                offerPrice: data.offer_price || '',
                stock: data.stock !== undefined ? data.stock : 10,
                image: data.image || null,
                isPopular: Boolean(data.popular),
                author: data.author || '',
            });
        } catch (error) {
            const detail = errorData(error)?.detail;
            toast.error(typeof detail === 'string' ? detail : 'Product not found');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        fetchCategories();
        if (productId) {
            fetchProductDetails(productId);
        }
    }, [productId]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        const { name, value, type } = e.target;
        const checked = (e.target as HTMLInputElement).checked;
        setProductData(prev => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value,
        }));
    };

    const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
        if (!allowedTypes.includes(file.type)) {
            toast.error('Only JPG, PNG, or WEBP images are allowed');
            e.target.value = '';
            return;
        }

        const maxSizeBytes = 5 * 1024 * 1024;
        if (file.size > maxSizeBytes) {
            toast.error('Image must be under 5MB');
            e.target.value = '';
            return;
        }

        setProductData(prev => ({ ...prev, image: file }));
        setImagePreview(URL.createObjectURL(file));
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setSubmitting(true);

        const formData = new FormData();
        formData.append('title', productData.name);
        formData.append('author', productData.author);
        formData.append('category', String(productData.category));
        formData.append('language', productData.language);
        formData.append('price', String(parseFloat(productData.price)));
        // An empty offer price must be sent as '' (stored as NULL). parseFloat('')
        // produced "NaN", which the API rejected, so books without an offer
        // could not be created.
        const offerPrice = String(productData.offerPrice ?? '').trim();
        formData.append('offer_price', offerPrice === '' ? '' : String(parseFloat(offerPrice)));
        formData.append('stock', String(parseInt(String(productData.stock), 10) || 0));
        formData.append('description', productData.description);
        formData.append('popular', String(productData.isPopular));

        if (productData.image instanceof File) {
            formData.append('image', productData.image);
        }

        try {
            if (isEditMode && productId) {
                await replaceProduct(productId, formData);
            } else {
                await createProduct(formData);
            }

            toast.success(`Product ${isEditMode ? 'updated' : 'added'} successfully!`);
            router.push('/admin/products');
        } catch (error) {
            const data = errorData(error);
            const message = (typeof data?.detail === 'string' ? data.detail : null) ||
                (typeof data === 'object' ? Object.values(data).flat().join(' ') : null) ||
                `Failed to ${isEditMode ? 'update' : 'add'} product`;
            toast.error(message);
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) return <div className="text-center py-20 text-gray-500 text-base animate-pulse">Loading product details...</div>;

    return (
        <div className="max-w-[96rem] mx-auto bg-white p-8 rounded-2xl shadow-sm border border-gray-100">
            <h2 className="text-2xl font-bold mb-6 text-gray-900 border-b border-gray-100 pb-4">
                {isEditMode ? 'Edit Product Details' : 'Add New Book'}
            </h2>

            <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-6">

                <div className="md:col-span-3">
                    <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wide">Book Title *</label>
                    <input type="text" name="name" value={productData.name} onChange={handleChange} className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-slate-900 outline-none text-sm font-semibold" placeholder="Enter book title..." required />
                </div>

                <div className="md:col-span-1">
                    <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wide">Author *</label>
                    <input type="text" name="author" value={productData.author} onChange={handleChange} className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-slate-900 outline-none text-sm font-semibold" placeholder="Author name" required />
                </div>

                <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wide">Category *</label>
                    <select name="category" value={productData.category} onChange={handleChange} className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-slate-900 outline-none bg-white text-sm font-semibold" required>
                        <option value="">Select Category</option>
                        {categories.map(cat => (
                            <option key={cat.id} value={cat.id}>{cat.name}</option>
                        ))}
                    </select>
                </div>

                <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wide">Language *</label>
                    <select name="language" value={productData.language} onChange={handleChange} className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-slate-900 outline-none bg-white text-sm font-semibold" required>
                        {languages.map(lang => (
                            <option key={lang} value={lang}>{lang}</option>
                        ))}
                    </select>
                </div>

                <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wide">Price (₹) *</label>
                    <input type="number" name="price" value={productData.price} onChange={handleChange} className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-slate-900 outline-none text-sm font-semibold" placeholder="0.00" step="0.01" min="0.01" required />
                </div>

                <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wide">Offer Price (₹) <span className="normal-case font-normal text-gray-400">(optional)</span></label>
                    <input type="number" name="offerPrice" value={productData.offerPrice} onChange={handleChange} className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-slate-900 outline-none text-sm font-semibold" placeholder="No discount" step="0.01" min="0" />
                </div>

                <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wide">Stock Quantity (Units) *</label>
                    <input type="number" name="stock" value={productData.stock} onChange={handleChange} min="0" className="w-full px-4 py-2.5 border border-emerald-200 rounded-xl focus:ring-2 focus:ring-slate-900 outline-none bg-emerald-50/40 text-sm font-semibold" placeholder="e.g. 50" required />
                </div>

                <div className="md:col-span-3">
                    <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wide">Book Cover Image *</label>

                    <div className="relative border-2 border-dashed border-gray-300 rounded-2xl p-6 hover:border-black transition-colors bg-gray-50/50 flex flex-col items-center justify-center text-center cursor-pointer">
                        <input
                            type="file"
                            name="image"
                            accept="image/*"
                            onChange={(e) => { e.currentTarget.setCustomValidity(''); handleImageChange(e); }}
                            onInvalid={(e) => e.currentTarget.setCustomValidity('Please add a cover image for the book.')}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                            required={!isEditMode && !productData.image}
                        />

                        {(imagePreview || (typeof productData.image === 'string' && productData.image)) ? (
                            <div className="flex flex-col items-center gap-2">
                                <img
                                    src={imagePreview || (typeof productData.image === 'string' ? productData.image : undefined)}
                                    alt="Preview"
                                    className="h-40 w-28 object-cover rounded-xl border shadow-md"
                                />
                                <p className="text-sm font-medium text-emerald-700 mt-1">✓ Cover Image Selected (Click or drag to change)</p>
                            </div>
                        ) : (
                            <div className="space-y-2 py-4">
                                <div className="w-12 h-12 bg-white rounded-full border shadow-sm flex items-center justify-center mx-auto text-2xl">
                                    📸
                                </div>
                                <div>
                                    <p className="text-sm font-medium text-gray-800">Click to upload or drag & drop</p>
                                    <p className="text-xs text-gray-500 mt-0.5">PNG, JPG, or WEBP (Max 5MB)</p>
                                </div>
                            </div>
                        )}
                    </div>
                    {isEditMode && typeof productData.image === 'string' && (
                        <p className="text-xs text-gray-500 mt-2">Leave image unchanged if you don&apos;t wish to replace the current book cover.</p>
                    )}
                </div>

                <div className="md:col-span-3">
                    <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wide">Description</label>
                    <textarea name="description" value={productData.description} onChange={handleChange} rows={4} className="w-full p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-slate-900 outline-none resize-none text-sm font-normal" placeholder="Describe the book..." required />
                </div>

                <div className="md:col-span-3 flex items-center gap-2.5 py-1">
                    <input id="isPopular" name="isPopular" type="checkbox" checked={productData.isPopular} onChange={handleChange} className="h-4 w-4 rounded border-gray-300 text-slate-900 focus:ring-slate-900 cursor-pointer" />
                    <label htmlFor="isPopular" className="text-gray-800 font-medium text-sm cursor-pointer">Mark as Popular</label>
                </div>

                <div className="md:col-span-3 flex justify-end gap-3 mt-4">
                    <button type="button" onClick={() => router.push('/admin/products')} className="px-5 py-2 rounded-xl border border-gray-200 font-bold text-sm hover:bg-gray-50 transition">Cancel</button>
                    <button type="submit" disabled={submitting} className="px-6 py-2 bg-slate-900 text-white rounded-xl font-bold text-sm hover:bg-black shadow-sm transition active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed">
                        {submitting ? 'Saving...' : isEditMode ? 'Save Changes' : 'Create Product'}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default AdminProductForm;
