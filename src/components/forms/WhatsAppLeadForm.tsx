'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { buildWhatsappUrl } from '@/content/site';
import { trackEvent } from '@/lib/analytics';
import { captureUTMs, getUTMs } from '@/lib/utm';

/**
 * Formulário de três passos que leva a conversa ao WhatsApp.
 *
 * - Sem backend, sem base de dados e sem dados pessoais além do nome
 *   (opcional). O nome só viaja na mensagem que o visitante envia; nunca
 *   vai para a analítica.
 * - O WhatsApp só abre quando o visitante clica no botão final (um <a>
 *   com target=_blank). Nada é enviado automaticamente.
 * - Sem JavaScript: o formulário fica oculto (CSS, grupo data-ready) e
 *   aparecem links diretos ao WhatsApp e à página de contato.
 */

const LOCATION = 'home_hero';
const AUTO_ADVANCE_MS = 180;
const STEP_TITLES = ['Seu interesse', 'Sua empresa', 'Seus dados'] as const;

interface Option {
  id: string;
  label: string;
}

export const INTEREST_OPTIONS: Option[] = [
  { id: 'abertura-de-empresa', label: 'Abertura de empresa' },
  { id: 'troca-de-contador', label: 'Troca de contador' },
  { id: 'consultoria-contabil', label: 'Consultoria contábil' },
  { id: 'planejamento-tributario', label: 'Planejamento tributário' },
  { id: 'gestao-fiscal-e-tributaria', label: 'Gestão fiscal e tributária' },
  { id: 'outros-assuntos', label: 'Outros assuntos' },
];

export const SITUATION_OPTIONS: Option[] = [
  { id: 'ainda-nao-tenho-empresa', label: 'Ainda não tenho empresa' },
  { id: 'ja-tenho-empresa', label: 'Já tenho uma empresa' },
  { id: 'profissional-autonomo', label: 'Sou profissional autônomo' },
  { id: 'preciso-regularizar', label: 'Preciso regularizar minha empresa' },
];

const INTRO = 'Olá! Vim pelo site da DM2 Contabilidade e gostaria de mais informações.';

/** Etiqueta dentro de una frase: primera letra en minúscula ("já tenho…"). */
function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** Mensagem para o WhatsApp en una sola línea. La frase del nombre se omite si está vacío. */
export function buildLeadMessage(input: {
  name: string;
  interest: string;
  situation: string;
}): string {
  const name = input.name.replace(/\s+/g, ' ').trim();
  const parts = [INTRO];
  if (name) parts.push(`Meu nome é ${name}.`);
  parts.push(`Tenho interesse em ${lowerFirst(input.interest)}.`);
  parts.push(`Minha situação atual: ${lowerFirst(input.situation)}.`);
  parts.push('Podem me orientar sobre o atendimento?');
  return parts.join(' ');
}

function track(event: string, params: Record<string, string>) {
  // Atribuição existente (UTM e click IDs). Sem dados pessoais.
  // Solo UTM (atribución existente). Sin gclid/fbclid, nombre ni mensaje.
  trackEvent(event, { form_location: LOCATION, ...params, ...getUTMs() });
}

export function WhatsAppLeadForm() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [interest, setInterest] = useState<Option | null>(null);
  const [situation, setSituation] = useState<Option | null>(null);
  const [name, setName] = useState('');
  const [mounted, setMounted] = useState(false);

  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const fired = useRef(new Set<string>());
  const movedByUser = useRef(false);
  const activeHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    setMounted(true);
    captureUTMs();
    return () => clearTimeout(timer.current);
  }, []);

  // Foco en el título del paso activo tras una acción del usuario (teclado
  // y lectores de pantalla). preventScroll evita saltos de página.
  useEffect(() => {
    if (movedByUser.current) activeHeading.current?.focus({ preventScroll: true });
  }, [step]);

  /** Evento una sola vez por clave: evita duplicados por dobles toques. */
  const trackOnce = (key: string, event: string, params: Record<string, string>) => {
    if (fired.current.has(key)) return;
    fired.current.add(key);
    track(event, params);
  };

  const goTo = (next: 1 | 2 | 3) => {
    movedByUser.current = true;
    clearTimeout(timer.current);
    busy.current = false;
    setStep(next);
  };

  const advance = (next: 2 | 3) => {
    if (busy.current) return;
    busy.current = true;
    movedByUser.current = true;
    timer.current = setTimeout(() => {
      busy.current = false;
      setStep(next);
    }, AUTO_ADVANCE_MS);
  };

  const chooseInterest = (opt: Option) => {
    if (busy.current || step !== 1) return;
    setInterest(opt);
    trackOnce('start', 'accounting_form_start', {});
    trackOnce(`step1:${opt.id}`, 'accounting_form_step_completed', { step: '1', answer: opt.id });
    advance(2);
  };

  const chooseSituation = (opt: Option) => {
    if (busy.current || step !== 2 || !interest) return;
    setSituation(opt);
    trackOnce(`step2:${opt.id}`, 'accounting_form_step_completed', { step: '2', answer: opt.id });
    trackOnce(`completed:${interest.id}:${opt.id}`, 'accounting_form_completed', {
      interest: interest.id,
      situation: opt.id,
    });
    advance(3);
  };

  const whatsappUrl = buildWhatsappUrl(
    buildLeadMessage({
      name,
      interest: interest?.label ?? '',
      situation: situation?.label ?? '',
    }),
  );

  const lastWhatsappClick = useRef(0);
  const onWhatsappClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    // Doble clic: el segundo no registra evento ni abre otra pestaña.
    const now = Date.now();
    if (now - lastWhatsappClick.current < 1500) {
      e.preventDefault();
      return;
    }
    lastWhatsappClick.current = now;
    // Clic de salida hacia WhatsApp. No equivale a conversación ni a lead.
    track('whatsapp_contact_click', {
      interest: interest?.id ?? '',
      situation: situation?.id ?? '',
    });
  };

  const stepClass = (n: 1 | 2 | 3) =>
    [
      // visibility sin transición: el paso activo es enfocable en el mismo frame.
      '[grid-area:1/1] transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none',
      step === n ? 'opacity-100 translate-y-0 visible' : 'opacity-0 translate-y-2 invisible pointer-events-none',
    ].join(' ');

  const optionClass = (selected: boolean) =>
    [
      'w-full min-h-[44px] rounded-md border px-4 py-2.5 text-left text-[15px] text-navy-900',
      'transition-colors duration-150 motion-reduce:transition-none',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:ring-offset-2',
      selected
        ? 'border-gold-500 bg-gold-500/15 font-semibold'
        : 'border-navy-100 bg-white hover:border-navy-600 hover:bg-navy-50',
    ].join(' ');

  const backButton = (target: 1 | 2, label: string) => (
    <button
      type="button"
      onClick={() => goTo(target)}
      className="inline-flex min-h-[44px] items-center text-sm font-semibold text-navy-800 underline underline-offset-4 hover:text-navy-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:ring-offset-2 rounded-sm"
    >
      <span aria-hidden="true" className="mr-1">←</span>
      {label}
    </button>
  );

  const heading = (n: 1 | 2 | 3, text: string) => (
    <h3
      id={`wa-step-${n}-title`}
      tabIndex={-1}
      ref={step === n ? activeHeading : undefined}
      className="text-lg md:text-xl font-bold text-navy-900 leading-snug outline-none"
      style={{ fontFamily: 'var(--font-display)' }}
    >
      {text}
    </h3>
  );

  return (
    <div
      data-ready={mounted ? '' : undefined}
      className="group/quiz w-full rounded-lg overflow-hidden bg-white shadow-2xl shadow-black/30"
    >
      <header className="bg-navy-900 px-6 md:px-8 py-4 text-white">
        <p
          className="text-[11px] sm:text-xs uppercase tracking-[0.22em] text-gold-500"
          style={{ fontFamily: 'var(--font-label)' }}
        >
          ATENDIMENTO CONTÁBIL
        </p>
        <h2
          className="mt-2 text-2xl md:text-[1.65rem] font-bold leading-snug"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Como podemos ajudar sua empresa?
        </h2>
        <p className="mt-2 text-sm md:text-[15px] text-white/85 leading-relaxed">
          Responda algumas perguntas e inicie uma conversa com nossa equipe pelo WhatsApp.
        </p>
      </header>

      {/* Contenedor de altura reservada (medida del formulario): el cambio
          de respaldo a formulario al hidratar no desplaza el hero (CLS). */}
      <div className="min-h-[484px] max-sm:min-h-[505px]">
      {/* Sin JavaScript: enlaces directos. Con JavaScript, este bloque se oculta. */}
      <div className="px-6 md:px-8 py-4 group-data-[ready]/quiz:hidden">
        <p className="text-neutral-700 leading-relaxed">
          Fale com a equipe pelo WhatsApp ou pelo formulário de contato.
        </p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <Button href={buildWhatsappUrl()} target="_blank" rel="noopener noreferrer" variant="gold" size="lg" className="w-full sm:w-auto">
            Falar pelo WhatsApp
          </Button>
          <Button href="/contato" variant="secondary" size="lg" className="w-full sm:w-auto">
            Entrar em contato
          </Button>
        </div>
      </div>

      <div className="hidden group-data-[ready]/quiz:block px-6 md:px-8 py-4">
        {/* Progreso */}
        <ol className="grid grid-cols-3 gap-2" aria-label="Progresso do formulário">
          {[1, 2, 3].map((n) => (
            <li
              key={n}
              aria-current={step === n ? 'step' : undefined}
              className="h-1.5 overflow-hidden rounded-full bg-navy-100"
            >
              <span
                className={`block h-full bg-gold-500 transition-[width] duration-300 motion-reduce:transition-none ${
                  step >= n ? 'w-full' : 'w-0'
                }`}
              />
            </li>
          ))}
        </ol>
        <div className="mt-3 flex min-h-[44px] items-center justify-between gap-3">
          <p className="text-xs font-semibold tracking-wide text-navy-800" aria-live="polite">
            Etapa {step} de 3 | {STEP_TITLES[step - 1]}
          </p>
          {step > 1 && backButton(step === 3 ? 2 : 1, 'Voltar')}
        </div>

        {/* Pasos superpuestos en la misma celda: la altura es la del paso más alto */}
        <div className="mt-4 grid">
          {/* Paso 1 */}
          <section aria-labelledby="wa-step-1-title" className={stepClass(1)} aria-hidden={step !== 1}>
            {heading(1, 'Qual serviço você procura?')}
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {INTEREST_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={interest?.id === opt.id}
                  onClick={() => chooseInterest(opt)}
                  className={optionClass(interest?.id === opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </section>

          {/* Paso 2 */}
          <section aria-labelledby="wa-step-2-title" className={stepClass(2)} aria-hidden={step !== 2}>
            {heading(2, 'Qual é a sua situação atual?')}
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {SITUATION_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={situation?.id === opt.id}
                  onClick={() => chooseSituation(opt)}
                  className={optionClass(situation?.id === opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </section>

          {/* Paso 3 */}
          <section aria-labelledby="wa-step-3-title" className={stepClass(3)} aria-hidden={step !== 3}>
            {heading(3, 'Como podemos chamar você?')}
            <label htmlFor="wa-name" className="mt-3 block text-sm font-semibold text-navy-900">
              Seu nome
            </label>
            <input
              id="wa-name"
              type="text"
              autoComplete="given-name"
              placeholder="Digite seu nome"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-2 w-full min-h-[44px] rounded-md border border-navy-100 bg-white px-4 py-2.5 text-[15px] text-navy-900 placeholder:text-neutral-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:border-navy-800"
            />

            <dl className="mt-4 space-y-2.5 rounded-md bg-navy-50 p-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-navy-800">Seu interesse</dt>
                  <dd className="mt-0.5 font-medium text-navy-900">{interest?.label}</dd>
                </div>
                <button
                  type="button"
                  onClick={() => goTo(1)}
                  className="min-h-[44px] shrink-0 text-navy-800 underline underline-offset-4 hover:text-navy-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:ring-offset-2 rounded-sm"
                >
                  Alterar<span className="sr-only"> seu interesse</span>
                </button>
              </div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-navy-800">Sua empresa</dt>
                  <dd className="mt-0.5 font-medium text-navy-900">{situation?.label}</dd>
                </div>
                <button
                  type="button"
                  onClick={() => goTo(2)}
                  className="min-h-[44px] shrink-0 text-navy-800 underline underline-offset-4 hover:text-navy-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-800 focus-visible:ring-offset-2 rounded-sm"
                >
                  Alterar<span className="sr-only"> sua situação</span>
                </button>
              </div>
            </dl>

            <Button
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              variant="gold"
              size="lg"
              className="mt-4 w-full"
              onClick={onWhatsappClick}
            >
              Entrar em contato pelo WhatsApp
            </Button>
            <p className="mt-3 text-sm text-neutral-600">
              Você será direcionado ao WhatsApp para enviar sua solicitação.
            </p>
          </section>
        </div>
      </div>
      </div>
    </div>
  );
}
