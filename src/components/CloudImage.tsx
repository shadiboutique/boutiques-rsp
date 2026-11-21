import React, { useState, useEffect } from 'react';
import { Shirt } from 'lucide-react';

interface CloudImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src?: string;
  alt: string;
  fallbackText?: string;
}

export const FALLBACK_BRIDAL_IMAGE =
  'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=400&q=80';

export const CloudImage: React.FC<CloudImageProps> = ({
  src,
  alt,
  className = '',
  fallbackText,
  ...rest
}) => {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#121318] text-zinc-500 border border-zinc-800/80 ${className}`}
      >
        <Shirt className="w-6 h-6 text-[#C5A85C]/50 mb-1" />
        {fallbackText && <span className="text-[10px] text-center px-2 truncate max-w-full">{fallbackText}</span>}
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#121318] ${className}`}>
      {!loaded && <div className="absolute inset-0 animate-pulse bg-zinc-800/60" />}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
        {...rest}
      />
    </div>
  );
};
