import React, { useState } from 'react';
import { Scissors } from 'lucide-react';
import { shopLogoUrl } from '@/lib/shopLogo';
import { cx } from '@/components/ui';

interface ShopLogoProps {
  path: string | null | undefined;
  name: string;
  /** classes de tamanho e arredondamento, ex.: "h-9 w-9 rounded-xl" */
  className?: string;
  iconSize?: number;
}

/** Logo da barbearia; sem logo (ou se a imagem falhar), mostra a tesoura padrão. */
const ShopLogo: React.FC<ShopLogoProps> = ({ path, name, className = 'h-9 w-9 rounded-xl', iconSize = 18 }) => {
  const url = shopLogoUrl(path);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (url && failedUrl !== url) {
    return (
      <img
        src={url}
        alt={`Logo da ${name}`}
        className={cx('object-contain bg-zinc-900 flex-shrink-0', className)}
        onError={() => setFailedUrl(url)}
      />
    );
  }

  return (
    <span className={cx('bg-amber-500 inline-flex items-center justify-center flex-shrink-0', className)} aria-hidden="true">
      <Scissors size={iconSize} className="text-zinc-950" />
    </span>
  );
};

export default ShopLogo;
