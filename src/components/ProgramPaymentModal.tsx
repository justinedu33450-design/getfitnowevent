import { FormEvent, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Download,
  Lock,
  MapPin,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  EventPaymentMode,
  MemberScheduleSession,
  TrainingProgram,
} from '../types';
import {
  payMemberScheduleSession,
  payTrainingProgram,
} from '../services/firestoreService';
import {
  formatFrenchDateLong,
  formatPriceEuros,
} from '../utils/dateAndValidation';
import {
  detectCardBrand,
  downloadPaymentReceipt,
  formatCardExpiryInput,
  formatCardNumberInput,
  sanitizeCardDigits,
  validateCardCvc,
  validateCardExpiry,
  validateLuhn,
} from '../utils/paymentHelpers';

export type PayableProgramTarget =
  | { kind: 'program'; program: TrainingProgram }
  | { kind: 'session'; session: MemberScheduleSession };

interface ProgramPaymentModalProps {
  target: PayableProgramTarget;
  onClose: () => void;
  onPaid?: (message: string) => void;
}

export function ProgramPaymentModal({
  target,
  onClose,
  onPaid,
}: ProgramPaymentModalProps) {
  const isProgram = target.kind === 'program';
  const title = isProgram ? target.program.title : target.session.title;
  const priceCents = isProgram
    ? target.program.priceCents
    : target.session.priceCents ?? 900;
  const paymentMode: EventPaymentMode = isProgram
    ? target.program.paymentMode
    : target.session.paymentMode ?? 'both';
  const paymentStatus = isProgram
    ? target.program.paymentStatus
    : target.session.paymentStatus ?? 'pending';
  const paymentMethod = isProgram
    ? target.program.paymentMethod
    : target.session.paymentMethod ?? '';
  const paymentReference = isProgram
    ? target.program.paymentReference
    : target.session.paymentReference ?? '';
  const memberName = isProgram
    ? target.program.memberName
    : target.session.memberName;
  const memberEmail = isProgram
    ? target.program.memberEmail
    : target.session.memberEmail;
  const coachName = isProgram
    ? target.program.coachName
    : target.session.coachName || 'Coach';
  const startAt = isProgram ? target.program.startAt : target.session.startAt;

  const canPayOnline = paymentMode === 'online' || paymentMode === 'both';
  const canPayOnsite = paymentMode === 'onsite' || paymentMode === 'both';

  const [selectedMethod, setSelectedMethod] = useState<'card' | 'onsite'>(() =>
    canPayOnline ? 'card' : 'onsite'
  );
  const [cardHolder, setCardHolder] = useState(memberName);
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cardDigits = sanitizeCardDigits(cardNumber);
  const cardBrand = detectCardBrand(cardDigits);

  const handleDownloadReceipt = () => {
    downloadPaymentReceipt({
      event: {
        id: isProgram ? target.program.id : target.session.id,
        title,
        discipline: isProgram
          ? `Programme running ${target.program.durationWeeks || 12} semaines`
          : target.session.discipline,
        location: isProgram ? 'Suivi personnalisé en ligne / piste' : target.session.location || 'Suivi personnalisé',
        city: 'GetFitNow',
        startAt,
        coachName,
      },
      memberName,
      memberEmail,
      amountCents: priceCents,
      method: paymentMethod === 'card' ? 'card' : 'onsite',
      status: paymentStatus === 'paid' ? 'paid' : 'pending',
      reference: paymentReference || 'GFN-PROGRAM',
      cardBrand: isProgram ? target.program.cardBrand : target.session.cardBrand,
      cardLast4: isProgram ? target.program.cardLast4 : target.session.cardLast4,
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (selectedMethod === 'card') {
      if (!canPayOnline) {
        setError('Le paiement en ligne n’est pas activé pour ce programme.');
        return;
      }
      if (!cardHolder.trim() || cardHolder.trim().length < 2) {
        setError('Veuillez saisir le nom du titulaire de la carte.');
        return;
      }
      if (!validateLuhn(cardDigits)) {
        setError('Numéro de carte bancaire invalide.');
        return;
      }
      if (!validateCardExpiry(cardExpiry)) {
        setError('Date d’expiration invalide ou expirée (MM/AA).');
        return;
      }
      if (!validateCardCvc(cardCvc, cardBrand)) {
        setError('Code CVC invalide.');
        return;
      }
    } else if (!canPayOnsite) {
      setError('Le règlement sur place n’est pas proposé pour ce programme.');
      return;
    }

    setSubmitting(true);
    try {
      const last4 = cardDigits.slice(-4);
      if (isProgram) {
        await payTrainingProgram({
          program: target.program,
          method: selectedMethod,
          cardBrand: selectedMethod === 'card' ? cardBrand : undefined,
          cardLast4: selectedMethod === 'card' ? last4 : undefined,
        });
      } else {
        await payMemberScheduleSession({
          session: target.session,
          method: selectedMethod,
          cardBrand: selectedMethod === 'card' ? cardBrand : undefined,
          cardLast4: selectedMethod === 'card' ? last4 : undefined,
        });
      }
      onPaid?.(
        selectedMethod === 'card'
          ? isProgram
            ? `Paiement de ${formatPriceEuros(priceCents)} confirmé. Votre Semaine 1 vient d’être envoyée ! Les semaines suivantes seront envoyées à la fin de chaque semaine.`
            : `Paiement de ${formatPriceEuros(priceCents)} confirmé. Votre séance personnalisée est débloquée !`
          : 'Demande de règlement sur place enregistrée. Votre coach activera le programme dès réception du paiement.'
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible d’enregistrer le paiement pour le moment.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="program-payment-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-md dark:bg-black/70 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-[24px] border border-[var(--ios-separator)] bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl dark:bg-[#1C1C1E] sm:rounded-[24px] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-black/15 dark:bg-white/20 sm:hidden" />

        <div className="flex items-start justify-between gap-3 border-b border-[var(--ios-separator)] pb-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#007AFF]/10 text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]">
              <CreditCard className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="program-payment-title"
                className="ios-headline text-black dark:text-white"
              >
                {paymentStatus === 'paid'
                  ? 'Reçu de paiement du programme'
                  : 'Régler votre programme personnalisé'}
              </h2>
              <p className="mt-0.5 truncate text-[13px] text-[var(--ios-label-secondary)]">
                {title} · Coach {coachName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre de paiement"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#F2F2F7] text-[var(--ios-label-secondary)] transition-colors hover:bg-black/10 hover:text-black dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] dark:hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Summary strip */}
        <div className="mt-4 flex items-center justify-between gap-3 rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-4 py-3 dark:bg-[#2C2C2E]">
          <div className="min-w-0 text-[13px]">
            <p className="font-semibold text-black dark:text-white">
              {isProgram
                ? `Plan ${target.program.distance.toUpperCase()} · ${target.program.durationWeeks} semaines (${target.program.sessionsPerWeek} séances/sem.)`
                : `${target.session.discipline} · ${target.session.durationMinutes} min`}
            </p>
            <p className="mt-0.5 text-[var(--ios-label-secondary)] capitalize">
              Début : {formatFrenchDateLong(startAt.toDate())}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ios-label-secondary)]">
              Tarif
            </p>
            <p className="text-[20px] font-bold text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
              {formatPriceEuros(priceCents)}
            </p>
          </div>
        </div>

        {paymentStatus === 'paid' ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-2.5 rounded-[16px] border border-[#34C759]/25 bg-[#34C759]/10 p-4 text-[13px] text-[#248A3D] dark:border-[#30D158]/30 dark:bg-[#30D158]/15 dark:text-[#30D158]">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-[#34C759] dark:text-[#30D158]"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">
                  {isProgram
                    ? 'Programme réglé · Envoi semaine par semaine actif'
                    : 'Programme réglé et actif'}
                </p>
                <p className="mt-0.5 text-black/75 dark:text-white/75">
                  Référence : <span className="font-semibold tabular-nums text-black dark:text-white">{paymentReference}</span>
                  {isProgram
                    ? ' · Semaine 1 envoyée dès le règlement, puis chaque semaine suivante à la fin de la précédente.'
                    : ''}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={handleDownloadReceipt}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-[#F2F2F7] px-4 py-2 text-[14px] font-semibold text-black transition-colors hover:bg-black/10 dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-[#3A3A3C] cursor-pointer"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Télécharger le reçu
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-[12px] bg-[#007AFF] px-4 py-2 text-[14px] font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0A84FF] cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {canPayOnline && canPayOnsite && (
              <div className="grid grid-cols-2 rounded-[10px] bg-black/[0.06] p-1 dark:bg-white/[0.1]">
                <button
                  type="button"
                  onClick={() => setSelectedMethod('card')}
                  className={`flex min-h-[38px] items-center justify-center gap-2 rounded-[8px] px-3 py-1.5 text-[13px] font-semibold transition-all cursor-pointer ${
                    selectedMethod === 'card'
                      ? 'bg-white text-black shadow-sm dark:bg-[#3A3A3C] dark:text-white'
                      : 'text-[var(--ios-label-secondary)] hover:text-black dark:hover:text-white'
                  }`}
                >
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                  <span>Carte bancaire</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMethod('onsite')}
                  className={`flex min-h-[38px] items-center justify-center gap-2 rounded-[8px] px-3 py-1.5 text-[13px] font-semibold transition-all cursor-pointer ${
                    selectedMethod === 'onsite'
                      ? 'bg-white text-black shadow-sm dark:bg-[#3A3A3C] dark:text-white'
                      : 'text-[var(--ios-label-secondary)] hover:text-black dark:hover:text-white'
                  }`}
                >
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  <span>Sur place (coach)</span>
                </button>
              </div>
            )}

            {selectedMethod === 'card' && canPayOnline ? (
              <div className="space-y-3 rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-4 dark:bg-[#2C2C2E]">
                <div className="flex items-center justify-between text-[13px] text-[var(--ios-label-secondary)]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-black dark:text-white">
                    <Lock className="h-3.5 w-3.5 text-[#34C759] dark:text-[#30D158]" aria-hidden="true" />
                    Paiement sécurisé par carte
                  </span>
                  <span className="text-[12px] font-semibold text-black dark:text-white tabular-nums">
                    {cardBrand}
                  </span>
                </div>

                <div>
                  <label
                    htmlFor="pgm-card-holder"
                    className="block text-[13px] font-medium text-[var(--ios-label-secondary)]"
                  >
                    Titulaire de la carte *
                  </label>
                  <input
                    id="pgm-card-holder"
                    type="text"
                    required
                    value={cardHolder}
                    onChange={(e) => setCardHolder(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3.5 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:outline-none dark:bg-[#1C1C1E] dark:text-white dark:focus:border-[#0A84FF]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="pgm-card-number"
                    className="block text-[13px] font-medium text-[var(--ios-label-secondary)]"
                  >
                    Numéro de carte *
                  </label>
                  <input
                    id="pgm-card-number"
                    type="text"
                    inputMode="numeric"
                    required
                    value={cardNumber}
                    onChange={(e) =>
                      setCardNumber(formatCardNumberInput(e.target.value))
                    }
                    placeholder="4532 •••• •••• ••••"
                    className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3.5 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] tabular-nums focus:border-[#007AFF] focus:outline-none dark:bg-[#1C1C1E] dark:text-white dark:focus:border-[#0A84FF]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="pgm-card-expiry"
                      className="block text-[13px] font-medium text-[var(--ios-label-secondary)]"
                    >
                      Expiration (MM/AA) *
                    </label>
                    <input
                      id="pgm-card-expiry"
                      type="text"
                      inputMode="numeric"
                      required
                      value={cardExpiry}
                      onChange={(e) =>
                        setCardExpiry(formatCardExpiryInput(e.target.value))
                      }
                      placeholder="12/28"
                      className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3.5 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] tabular-nums focus:border-[#007AFF] focus:outline-none dark:bg-[#1C1C1E] dark:text-white dark:focus:border-[#0A84FF]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pgm-card-cvc"
                      className="block text-[13px] font-medium text-[var(--ios-label-secondary)]"
                    >
                      CVC *
                    </label>
                    <input
                      id="pgm-card-cvc"
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={4}
                      value={cardCvc}
                      onChange={(e) =>
                        setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))
                      }
                      placeholder="123"
                      className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3.5 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] tabular-nums focus:border-[#007AFF] focus:outline-none dark:bg-[#1C1C1E] dark:text-white dark:focus:border-[#0A84FF]"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-[16px] border border-[#FF9500]/25 bg-[#FF9500]/10 p-4 text-[13px] text-[#C93400] dark:border-[#FF9F0A]/30 dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A]">
                <p className="font-semibold">Règlement sur place auprès du coach</p>
                <p className="mt-1 leading-relaxed text-black/75 dark:text-white/75">
                  Votre programme reste en attente jusqu’à validation de votre
                  règlement de {formatPriceEuros(priceCents)} par votre coach.
                </p>
              </div>
            )}

            {error && (
              <div className="rounded-[12px] border border-[#FF3B30]/25 bg-[#FF3B30]/10 p-3 text-[13px] text-[#D70015] dark:border-[#FF453A]/30 dark:bg-[#FF453A]/15 dark:text-[#FF6961]">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ios-separator)] pt-4">
              <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--ios-label-secondary)]">
                <ShieldCheck className="h-4 w-4 text-[#34C759] dark:text-[#30D158]" aria-hidden="true" />
                Déblocage immédiat par carte
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] rounded-[12px] bg-[#F2F2F7] px-4 py-2 text-[14px] font-medium text-black transition-colors hover:bg-black/10 dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-[#3A3A3C] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-[#007AFF] px-4 py-2 text-[14px] font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0A84FF] disabled:opacity-60 cursor-pointer"
                >
                  {submitting
                    ? 'Traitement...'
                    : selectedMethod === 'card'
                      ? `Payer ${formatPriceEuros(priceCents)}`
                      : 'Confirmer paiement sur place'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
