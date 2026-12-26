'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { InlineMath, BlockMath } from 'react-katex';

interface AdaptiveMathFormulaProps {
  formula: string;
  preferBlock?: boolean;
  className?: string;
}

/**
 * Rend une formule inline ou en bloc. Si le rendu inline est coupé sur plusieurs
 * lignes ou déborde, bascule automatiquement en affichage bloc (nouvelle ligne).
 */
export default function AdaptiveMathFormula({
  formula,
  preferBlock = false,
  className = '',
}: AdaptiveMathFormulaProps) {
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const [displayBlock, setDisplayBlock] = useState(preferBlock);

  useLayoutEffect(() => {
    setDisplayBlock(preferBlock);
  }, [formula, preferBlock]);

  useLayoutEffect(() => {
    if (preferBlock || displayBlock) return;

    const measure = () => {
      const wrapper = wrapperRef.current;
      if (!wrapper) return;

      const katex = wrapper.querySelector('.katex') as HTMLElement | null;
      if (!katex) return;

      // Comparer à la largeur de la question, pas à la hauteur de ligne.
      // Firefox et Chrome ne mesurent pas la hauteur KaTeX de la même façon :
      // un ensemble ou un simple $T$ passait alors en bloc sur Firefox.
      const parentWidth = wrapper.parentElement?.clientWidth ?? 0;
      const formulaWidth = Math.max(katex.scrollWidth, katex.getBoundingClientRect().width);
      if (parentWidth > 0 && formulaWidth > parentWidth - 1) {
        setDisplayBlock(true);
      }
    };

    measure();
    const fonts = document.fonts;
    if (fonts?.ready) {
      fonts.ready.then(measure).catch(() => undefined);
    }
  }, [formula, preferBlock, displayBlock]);

  try {
    if (displayBlock) {
      return (
        <span className={`math-block-wrap block w-full max-w-full overflow-x-auto py-0.5 ${className}`.trim()}>
          <BlockMath math={formula} />
        </span>
      );
    }

    return (
      <span ref={wrapperRef} className={`math-inline-atomic ${className}`.trim()}>
        <InlineMath math={formula} />
      </span>
    );
  } catch (error) {
    console.warn('Erreur de rendu mathématique:', formula, error);
    return <span className={className}>{formula}</span>;
  }
}
