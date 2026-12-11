import type { FAQ } from '@/types/faq';

interface FAQAccordionProps {
  faqs: FAQ[];
  title?: string;
}

/**
 * Acordeón basado en <details>/<summary>: funciona sin JavaScript, es
 * operable con teclado y todas las respuestas permanecen en el HTML del
 * servidor. Solo una respuesta abierta a la vez (atributo name). La
 * transición de altura está en globals.css (.faq-item).
 */
export function FAQAccordion({ faqs, title = 'Perguntas frequentes' }: FAQAccordionProps) {
  if (faqs.length === 0) return null;

  return (
    <div>
      {title && (
        <h2
          className="text-2xl md:text-3xl font-bold text-navy-900 mb-8"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {title}
        </h2>
      )}
      <div className="divide-y divide-neutral-200">
        {faqs.map((faq, index) => (
          <details
            key={index}
            name="faq"
            open={index === 0}
            className="faq-item group"
          >
            <summary className="w-full flex items-start justify-between py-5 text-left cursor-pointer list-none rounded-sm [&::-webkit-details-marker]:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 focus-visible:ring-offset-2 group">
              <span className="text-base md:text-lg font-medium text-neutral-900 pr-4 group-hover:text-navy-800 transition-colors">
                {faq.question}
              </span>
              <span className="shrink-0 mt-1 text-neutral-500 group-hover:text-navy-600 transition-colors">
                <svg
                  className="w-5 h-5 transition-transform duration-200 motion-reduce:transition-none group-open:rotate-180"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </span>
            </summary>
            <div className="pb-5 pr-8">
              <p className="text-neutral-600 leading-relaxed">{faq.answer}</p>
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
