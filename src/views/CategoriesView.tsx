import React, { useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { Category } from '../types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Tags, Plus, Edit, Trash2, X, ListChecks } from 'lucide-react';

interface CategoriesViewProps {
  onOpenListOfValues?: () => void;
}

export const CategoriesView: React.FC<CategoriesViewProps> = ({ onOpenListOfValues }) => {
  const { categories, addCategory, updateCategory, deleteCategory, products, language } = useBoutique();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [subcategories, setSubcategories] = useState<string[]>([]);
  const [newSubcatInput, setNewSubcatInput] = useState('');

  const handleOpenAdd = () => {
    setEditingCategory(null);
    setName('');
    setDescription('');
    setSubcategories(['Standard']);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (c: Category) => {
    setEditingCategory(c);
    setName(c.name);
    setDescription(c.description || '');
    setSubcategories(c.subcategories || []);
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    if (editingCategory) {
      await updateCategory(editingCategory.id, {
        name,
        description,
        subcategories,
      });
    } else {
      await addCategory({
        name,
        description,
        subcategories,
      });
    }

    setIsModalOpen(false);
  };

  const addSubcategoryItem = () => {
    if (newSubcatInput.trim() && !subcategories.includes(newSubcatInput.trim())) {
      setSubcategories([...subcategories, newSubcatInput.trim()]);
      setNewSubcatInput('');
    }
  };

  const removeSubcategoryItem = (idx: number) => {
    setSubcategories(subcategories.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 border-b border-zinc-800 gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Tags className="w-5 h-5 text-[#D4AF37]" />
            <h2 className="text-xl font-bold font-cinzel text-white">
              {language === 'ur' ? 'اقسام و ذیلی کیٹیگریز' : 'Boutique Categories & Subcategories'}
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            Configure garment categories (Lehengas, Maxis, Party Wear, Sharara, Gharara, Sherwani) and custom subcategories.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenListOfValues && (
            <button
              type="button"
              onClick={onOpenListOfValues}
              className="flex items-center gap-1.5 rounded-xl border border-[#C5A85C]/40 bg-[#C5A85C]/10 px-3.5 py-2 text-xs font-semibold text-[#DFCA95] hover:bg-[#C5A85C]/20 transition cursor-pointer"
            >
              <ListChecks className="w-4 h-4 text-[#C5A85C]" />
              <span>List of Values &amp; Invoice Items</span>
            </button>
          )}
          <button
            onClick={handleOpenAdd}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] px-4 py-2 text-xs font-bold text-black hover:brightness-110 transition shadow-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Category</span>
          </button>
        </div>
      </div>

      {/* Categories Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {categories.map((c) => {
          const productCount = products.filter((p) => p.category === c.name).length;
          return (
            <div
              key={c.id}
              className="rounded-2xl border border-zinc-800 bg-[#141414] p-5 space-y-4 hover:border-[#D4AF37]/40 transition shadow-lg flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="text-base font-bold font-cinzel text-white">{c.name}</h3>
                    <p className="text-xs text-zinc-400 mt-0.5">{c.description || 'Boutique category'}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-zinc-800 text-amber-300 text-xs font-mono font-bold">
                    {productCount} Items
                  </span>
                </div>

                {/* Subcategories list */}
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-zinc-500 font-cinzel block mb-1.5">
                    Subcategories:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {c.subcategories.map((sub, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-300 text-xs"
                      >
                        {sub}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Action buttons */}
              <div className="pt-3 border-t border-zinc-800 flex justify-end gap-2 text-xs">
                <button
                  onClick={() => handleOpenEdit(c)}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-white hover:border-[#D4AF37] transition cursor-pointer"
                >
                  <Edit className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCategoryToDelete(c)}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-500 hover:text-rose-400 hover:border-rose-500 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Category Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-[#161616] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
              <h3 className="text-sm font-bold font-cinzel text-white">
                {editingCategory ? 'Edit Category' : 'Create New Category'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-zinc-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div>
                <label className="block text-zinc-400 mb-1 font-bold">Category Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. BRIDAL MAXI"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Category description..."
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1 font-bold">Subcategories</label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={newSubcatInput}
                    onChange={(e) => setNewSubcatInput(e.target.value)}
                    placeholder="Add subcategory (e.g. Velvet Maxi)"
                    className="flex-1 rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                  />
                  <button
                    type="button"
                    onClick={addSubcategoryItem}
                    className="px-3 py-1.5 rounded-xl bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                  >
                    Add
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                  {subcategories.map((sub, idx) => (
                    <span
                      key={idx}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-300 text-xs"
                    >
                      <span>{sub}</span>
                      <button
                        type="button"
                        onClick={() => removeSubcategoryItem(idx)}
                        className="text-zinc-500 hover:text-rose-400"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] text-black font-bold"
                >
                  Save Category
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmDialog
        isOpen={Boolean(categoryToDelete)}
        title="Delete Category"
        itemName={categoryToDelete?.name}
        message="Are you sure you want to remove this garment category? Existing dresses will remain in inventory."
        confirmLabel="Delete Category"
        onCancel={() => setCategoryToDelete(null)}
        onConfirm={async () => {
          if (categoryToDelete) {
            await deleteCategory(categoryToDelete.id);
            setCategoryToDelete(null);
          }
        }}
      />
    </div>
  );
};
