'use client';

import { useEffect, useLayoutEffect } from 'react';
import { usePathname } from 'next/navigation';

// useLayoutEffect en el cliente: el marcado .is-in se aplica antes de la
// primera pintura de cada ruta, evitando un parpadeo al navegar.
// En el servidor cae a useEffect (que no se ejecuta allí).
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const PENDING = '[data-reveal]:not(.is-in), [data-gold-line]:not(.is-in)';

/**
 * Inicializa el sistema de movimiento (ver globals.css, "Motion system").
 *
 * - El contenido es visible por defecto. La clase .motion-on solo se añade
 *   con JS activo, con IntersectionObserver disponible y sin reducción de
 *   movimiento. Sin esas condiciones, nada queda oculto.
 * - Un único IntersectionObserver compartido. Cada bloque se revela una
 *   sola vez (.is-in) y deja de observarse.
 * - Revela de inmediato: bloques ya visibles al montar, bloques que reciben
 *   foco por teclado y todo el contenido al imprimir.
 * - Se vuelve a ejecutar al cambiar de ruta (el layout no se remonta).
 *
 * No renderiza nada. El contenido ya está en el HTML del servidor.
 */
export function MotionInit() {
  const pathname = usePathname();

  useIsoLayoutEffect(() => {
    if (
      typeof window === 'undefined' ||
      !('IntersectionObserver' in window) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const root = document.documentElement;
    root.classList.add('motion-on');

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            observer.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
    );

    // Lo que ya está en pantalla al montar se revela de forma síncrona,
    // antes de pintar. El resto se observa.
    const viewportH = window.innerHeight;
    document.querySelectorAll<HTMLElement>(PENDING).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.top < viewportH * 0.92 && r.bottom > 0) {
        el.classList.add('is-in');
      } else {
        observer.observe(el);
      }
    });

    // Teclado: si un elemento enfocable está dentro de un bloque pendiente,
    // el bloque se revela al instante para que el foco nunca quede en
    // contenido invisible.
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      target?.closest('[data-reveal]:not(.is-in)')?.classList.add('is-in');
    };

    // Impresión: todo el contenido visible, sin estados pendientes.
    const onBeforePrint = () => {
      document.querySelectorAll<HTMLElement>(PENDING).forEach((el) => {
        el.classList.add('is-in');
      });
    };

    document.addEventListener('focusin', onFocusIn);
    window.addEventListener('beforeprint', onBeforePrint);

    return () => {
      observer.disconnect();
      document.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('beforeprint', onBeforePrint);
    };
  }, [pathname]);

  return null;
}
