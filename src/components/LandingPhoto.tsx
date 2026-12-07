import { useState } from 'react';

export function LandingPhoto({
  src,
  alt,
  className = '',
  fallbackBg = 'bg-mc-light-blue',
  priority = false,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackBg?: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (!src) {
    return <div className={`w-full h-full ${fallbackBg}`} aria-hidden="true" />;
  }

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`w-full h-full ${fallbackBg} flex items-center justify-center p-4 text-center text-xs text-mc-muted`}
      >
        {alt}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={priority ? 'eager' : 'lazy'}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
