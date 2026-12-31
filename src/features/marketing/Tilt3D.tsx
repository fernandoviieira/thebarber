import React, { useEffect, useRef } from 'react';

/**
 * Inclina o conteúdo em 3D seguindo o ponteiro (só mouse/trackpad).
 * No celular, faz um balanço lento; com "reduzir movimento", fica parado no ângulo base.
 * Os filhos podem usar `translateZ(...)` para ganhar profundidade (transform-style: preserve-3d).
 */
interface Tilt3DProps {
  children: React.ReactNode;
  className?: string;
  /** Inclinação máxima em graus a partir do ângulo base. */
  max?: number;
  /** Ângulo base em X (vira para frente/trás). */
  baseX?: number;
  /** Ângulo base em Y (vira para os lados). */
  baseY?: number;
  perspective?: number;
}

const Tilt3D: React.FC<Tilt3DProps> = ({ children, className = '', max = 8, baseX = 0, baseY = 0, perspective = 1400 }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const inner = innerRef.current;
    if (!host || !inner) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const apply = (x: number, y: number) => {
      inner.style.transform = `rotateX(${(baseX + y).toFixed(2)}deg) rotateY(${(baseY + x).toFixed(2)}deg)`;
    };
    apply(0, 0);

    if (reduce) return;
    if (!finePointer) {
      inner.style.transform = '';
      inner.classList.add('tilt-idle');
      return () => inner.classList.remove('tilt-idle');
    }

    let targetX = 0, targetY = 0, curX = 0, curY = 0, raf = 0;
    const step = () => {
      curX += (targetX - curX) * 0.1;
      curY += (targetY - curY) * 0.1;
      apply(curX, curY);
      raf = Math.abs(targetX - curX) > 0.02 || Math.abs(targetY - curY) > 0.02 ? requestAnimationFrame(step) : 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(step); };
    const onMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      targetX = ((e.clientX - r.left) / r.width - 0.5) * 2 * max;
      targetY = -((e.clientY - r.top) / r.height - 0.5) * 2 * max;
      kick();
    };
    const onLeave = () => { targetX = 0; targetY = 0; kick(); };

    host.addEventListener('pointermove', onMove);
    host.addEventListener('pointerleave', onLeave);
    return () => {
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [max, baseX, baseY]);

  return (
    <div ref={hostRef} className={className} style={{ perspective: `${perspective}px` }}>
      <div
        ref={innerRef}
        style={{
          transformStyle: 'preserve-3d',
          ['--bx' as string]: `${baseX}deg`,
          ['--by' as string]: `${baseY}deg`,
        } as React.CSSProperties}
      >
        {children}
      </div>
    </div>
  );
};

export default Tilt3D;
