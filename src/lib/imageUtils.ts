import { Product } from '../types';

/**
 * Compresses and resizes an image File from desktop or mobile phone gallery
 * into a lightweight JPEG data URL suitable for localStorage & Firestore.
 */
export const compressImageFile = (
  file: File,
  maxDimension = 900,
  quality = 0.78
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(compressedDataUrl);
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
};

export interface DressQuickFilter {
  id: string;
  label: string;
  urLabel: string;
}

export const DRESS_QUICK_FILTERS: DressQuickFilter[] = [
  { id: 'ALL', label: 'All Dresses', urLabel: 'تمام ملبوسات' },
  { id: 'LEHENGA', label: 'Lehenga', urLabel: 'لہنگا' },
  { id: 'MAXI', label: 'Maxi', urLabel: 'میکسی' },
  { id: 'SUITS', label: 'Suits / Party Wear', urLabel: 'سوٹس / پارٹی ویئر' },
  { id: 'SHERWANI', label: 'Sherwani', urLabel: 'شیروانی' },
  { id: 'MEHNDI', label: 'Mehndi / Gharara', urLabel: 'مہندی / غرارہ' },
  { id: 'BRIDAL', label: 'Bridal', urLabel: 'برائیڈل' },
];

/**
 * Smart multi-field dress matcher supporting category, subcategory, and keywords
 * like Maxi, Suits, Lehenga, Sherwani, Mehndi Dresses, Sharara, Gharara, etc.
 */
export const matchesDressFilter = (product: Product, filterId: string): boolean => {
  if (!filterId || filterId === 'ALL' || filterId === 'All') return true;
  const f = filterId.toUpperCase();
  const haystack = `${product.category} ${product.subcategory} ${product.name} ${product.description || ''}`.toUpperCase();

  if (f === 'SUITS') {
    return (
      haystack.includes('SUIT') ||
      haystack.includes('PARTY WEAR') ||
      haystack.includes('FORMAL') ||
      haystack.includes('GOWN')
    );
  }
  if (f === 'MEHNDI') {
    return (
      haystack.includes('MEHNDI') ||
      haystack.includes('MAYON') ||
      haystack.includes('GHARARA') ||
      haystack.includes('SHARARA') ||
      haystack.includes('SHENDI')
    );
  }
  if (f === 'BRIDAL') {
    return (
      haystack.includes('BRIDAL') ||
      haystack.includes('BARAT') ||
      haystack.includes('WALIMA') ||
      haystack.includes('VALIMA')
    );
  }

  return haystack.includes(f);
};
