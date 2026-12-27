import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Shirt } from 'lucide-react';

interface CloudImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src?: string;
  alt: string;
  fallbackText?: string;
}

export const FALLBACK_BRIDAL_IMAGE =
  'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=400&q=80';

// Ask Cloudinary for a smaller, modern-format copy (much faster on mobile data)
const optimizeSrc = (url: string) =>
  url.startsWith('https://res.cloudinary.com/')
    ? url.replace(/\/image\/upload\/(v\d+\/)/, '/image/upload/f_auto,q_auto,c_limit,w_1000/$1')
    : url;

// One instance per image address, so state from a previous photo can never hide the next one
export const CloudImage: React.FC<CloudImageProps> = (props) => <ImageWithRetry key={props.src ?? ''} {...props} />;

const ImageWithRetry: React.FC<CloudImageProps> = ({ src, alt, className = '', fallbackText, ...rest }) => {
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0); // 0 optimised, 1 optimised again, 2 original file, 3 give up
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // An image already in the browser cache can finish before React hears about it
  const check = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth > 0) setLoaded(true);
  }, []);

  if (!src || attempt > 2) {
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
        key={attempt}
        ref={check}
        src={attempt < 2 ? optimizeSrc(src) : src}
        decoding="async"
        alt={alt}
        loading="lazy"
        onLoad={() => setLoaded(true)}
        onError={() => {
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => setAttempt((n) => n + 1), 1200);
        }}
        className={`w-full h-full object-cover transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
        {...rest}
      />
    </div>
  );
};
