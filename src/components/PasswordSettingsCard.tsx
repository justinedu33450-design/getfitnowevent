import { FormEvent, useState } from 'react';
import { ChevronDown, Eye, EyeOff, KeyRound, X } from 'lucide-react';
import { User } from 'firebase/auth';
import {
  setOrUpdateUserPassword,
  userHasPasswordProvider,
} from '../services/authService';

interface PasswordSettingsCardProps {
  user: User;
  stacked?: boolean;
  collapsible?: boolean;
  defaultExpanded?: boolean;
  onClose?: () => void;
}

export function PasswordSettingsCard({
  user,
  stacked = false,
  collapsible = false,
  defaultExpanded = false,
  onClose,
}: PasswordSettingsCardProps) {
  const hasPassword = userHasPasswordProvider(user);
  const [expanded, setExpanded] = useState(
    collapsible ? defaultExpanded : true
  );
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const isBodyVisible = !collapsible || expanded;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (newPassword.length < 6) {
      setFeedback({
        type: 'error',
        text: 'Votre mot de passe doit contenir au moins 6 caractères.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({
        type: 'error',
        text: 'Les deux nouveaux mots de passe ne correspondent pas.',
      });
      return;
    }

    setSaving(true);
    try {
      const outcome = await setOrUpdateUserPassword({
        user,
        currentPassword: hasPassword ? currentPassword : undefined,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setFeedback({
        type: 'success',
        text:
          outcome === 'linked'
            ? 'Votre mot de passe est configuré. Vous pouvez désormais vous connecter avec votre email et ce mot de passe.'
            : 'Votre mot de passe a bien été mis à jour.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible de mettre à jour votre mot de passe.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={
        onClose
          ? 'max-h-[92vh] overflow-y-auto rounded-t-[24px] border border-[var(--ios-separator)] bg-white p-5 shadow-2xl dark:bg-[#1C1C1E] sm:rounded-[24px]'
          : 'rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-5 dark:bg-[#1C1C1E]'
      }
    >
      <div
        className={`flex items-start justify-between gap-3 ${
          isBodyVisible
            ? 'border-b border-[var(--ios-separator)] pb-3.5'
            : ''
        }`}
      >
        {collapsible ? (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="flex flex-1 min-h-[44px] items-start gap-3 text-left cursor-pointer"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]">
              <KeyRound className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="ios-headline text-black dark:text-white">
                {hasPassword
                  ? 'Modifier mon mot de passe'
                  : 'Définir mon mot de passe de connexion'}
              </h3>
              <p className="mt-0.5 ios-footnote text-[var(--ios-label-secondary)]">
                {hasPassword
                  ? 'Mettez à jour le mot de passe associé à votre compte.'
                  : 'Définissez un mot de passe personnel pour sécuriser votre connexion par email.'}
              </p>
            </div>
          </button>
        ) : (
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]">
              <KeyRound className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <h3 className="ios-headline text-black dark:text-white">
                {hasPassword
                  ? 'Modifier mon mot de passe'
                  : 'Définir mon mot de passe de connexion'}
              </h3>
              <p className="mt-0.5 ios-footnote text-[var(--ios-label-secondary)]">
                {hasPassword
                  ? 'Mettez à jour le mot de passe associé à votre compte.'
                  : 'Définissez un mot de passe personnel pour sécuriser votre connexion par email.'}
              </p>
            </div>
          </div>
        )}

        {collapsible && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            aria-label={expanded ? 'Replier la section mot de passe' : 'Déplier la section mot de passe'}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-white text-[var(--ios-label-secondary)] hover:text-black dark:bg-[#2C2C2E] dark:hover:text-white cursor-pointer"
          >
            <ChevronDown
              className={`h-5 w-5 transition-transform duration-200 ${
                expanded ? 'rotate-180' : ''
              }`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>
        )}

        {onClose && !collapsible && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre de modification du mot de passe"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:text-black dark:bg-[#2C2C2E] dark:hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}
      </div>

      {isBodyVisible && (
      <form
        onSubmit={handleSubmit}
        autoComplete="off"
        className="mt-4 space-y-3.5"
      >
        {hasPassword && (
          <div>
            <label
              htmlFor="pwd-current"
              className="block text-[13px] font-semibold text-black dark:text-white"
            >
              Mot de passe actuel *
            </label>
            <div className="relative mt-1">
              <input
                id="pwd-current"
                type={showCurrentPassword ? 'text' : 'password'}
                required
                autoComplete="off"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white pl-3.5 pr-11 text-[15px] text-black focus:border-[#007AFF] focus:outline-none dark:bg-[#2C2C2E] dark:text-white dark:focus:border-[#0A84FF]"
              />
              <button
                type="button"
                onClick={() => setShowCurrentPassword((prev) => !prev)}
                aria-label={
                  showCurrentPassword
                    ? 'Masquer le mot de passe actuel'
                    : 'Afficher le mot de passe actuel'
                }
                aria-pressed={showCurrentPassword}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-[12px] text-[var(--ios-label-secondary)] hover:text-black dark:hover:text-white cursor-pointer"
              >
                {showCurrentPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        )}

        <div
          className={
            stacked
              ? 'grid grid-cols-1 gap-3'
              : 'grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end'
          }
        >
          <div>
            <label
              htmlFor="pwd-new"
              className="block text-[13px] font-semibold text-black dark:text-white"
            >
              Nouveau mot de passe *
            </label>
            <div className="relative mt-1">
              <input
                id="pwd-new"
                type={showNewPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="6 caractères minimum"
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white pl-3.5 pr-11 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:outline-none dark:bg-[#2C2C2E] dark:text-white dark:focus:border-[#0A84FF]"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((prev) => !prev)}
                aria-label={
                  showNewPassword
                    ? 'Masquer le nouveau mot de passe'
                    : 'Afficher le nouveau mot de passe'
                }
                aria-pressed={showNewPassword}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-[12px] text-[var(--ios-label-secondary)] hover:text-black dark:hover:text-white cursor-pointer"
              >
                {showNewPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="pwd-confirm"
              className="block text-[13px] font-semibold text-black dark:text-white"
            >
              Confirmer le mot de passe *
            </label>
            <div className="relative mt-1">
              <input
                id="pwd-confirm"
                type={showConfirmPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Répétez le mot de passe"
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white pl-3.5 pr-11 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:outline-none dark:bg-[#2C2C2E] dark:text-white dark:focus:border-[#0A84FF]"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={
                  showConfirmPassword
                    ? 'Masquer la confirmation du mot de passe'
                    : 'Afficher la confirmation du mot de passe'
                }
                aria-pressed={showConfirmPassword}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-[12px] text-[var(--ios-label-secondary)] hover:text-black dark:hover:text-white cursor-pointer"
              >
                {showConfirmPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>

        {feedback && (
          <div
            className={`rounded-[12px] border p-3 text-[13px] ${
              feedback.type === 'success'
                ? 'border-[#34C759]/30 bg-[#34C759]/10 text-[#248A3D] dark:border-[#30D158]/35 dark:bg-[#30D158]/15 dark:text-[#30D158]'
                : 'border-[#FF3B30]/30 bg-[#FF3B30]/10 text-[#D70015] dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF453A]'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] bg-[#007AFF] px-4 py-2 text-[15px] font-semibold text-white hover:opacity-90 dark:bg-[#0A84FF] disabled:opacity-60 cursor-pointer"
          >
            <KeyRound className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            {saving
              ? 'Enregistrement...'
              : hasPassword
                ? 'Mettre à jour le mot de passe'
                : 'Enregistrer mon mot de passe'}
          </button>
        </div>
      </form>
      )}
    </div>
  );
}
