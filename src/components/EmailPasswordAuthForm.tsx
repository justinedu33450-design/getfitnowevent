import { FormEvent, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  UserPlus,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  registerWithEmailPassword,
  sendPasswordReset,
  signInWithEmailPassword,
} from '../services/authService';
import { VALIDATION_LIMITS } from '../types';

type AuthMode = 'login' | 'register' | 'reset';

interface EmailPasswordAuthFormProps {
  audience: 'member' | 'coach';
  externalError?: string | null;
  onSuccess: (user: User) => void;
}

export function EmailPasswordAuthForm({
  audience,
  externalError,
  onSuccess,
}: EmailPasswordAuthFormProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  const displayedError = localError || externalError || null;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError(null);
    setResetSent(false);
    setPassword('');
    setConfirmPassword('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setResetSent(false);

    const cleanEmail = email.trim().toLowerCase();
    if (!VALIDATION_LIMITS.EMAIL_REGEX.test(cleanEmail)) {
      setLocalError('Veuillez saisir une adresse email valide.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        const loggedUser = await signInWithEmailPassword(cleanEmail, password);
        setPassword('');
        onSuccess(loggedUser);
      } else if (mode === 'register') {
        if (password.length < 6) {
          setLocalError('Le mot de passe doit contenir au moins 6 caractères.');
          setSubmitting(false);
          return;
        }
        if (password !== confirmPassword) {
          setLocalError('Les deux mots de passe ne correspondent pas.');
          setSubmitting(false);
          return;
        }
        const computedName =
          audience === 'member'
            ? `${firstName.trim()} ${lastName.trim()}`.trim()
            : fullName.trim();
        if (computedName.length < 2) {
          setLocalError(
            audience === 'member'
              ? 'Veuillez saisir votre prénom et votre nom.'
              : 'Veuillez saisir votre nom complet.'
          );
          setSubmitting(false);
          return;
        }
        const createdUser = await registerWithEmailPassword({
          email: cleanEmail,
          password,
          displayName: computedName,
        });
        setPassword('');
        setConfirmPassword('');
        onSuccess(createdUser);
      } else {
        await sendPasswordReset(cleanEmail);
        setResetSent(true);
      }
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Erreur d’authentification.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* iOS Segmented Control */}
      <div
        role="tablist"
        aria-label="Mode d’authentification"
        className="grid grid-cols-2 rounded-[10px] bg-black/[0.06] p-1 dark:bg-white/[0.1]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          onClick={() => switchMode('login')}
          className={`min-h-[36px] rounded-[8px] px-3 py-1.5 text-[13px] font-semibold transition-all cursor-pointer ${
            mode === 'login'
              ? 'bg-white text-black shadow-sm dark:bg-[#3A3A3C] dark:text-white'
              : 'text-[var(--ios-label-secondary)] hover:text-black dark:hover:text-white'
          }`}
        >
          Se connecter
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'register'}
          onClick={() => switchMode('register')}
          className={`min-h-[36px] rounded-[8px] px-3 py-1.5 text-[13px] font-semibold transition-all cursor-pointer ${
            mode === 'register'
              ? 'bg-white text-black shadow-sm dark:bg-[#3A3A3C] dark:text-white'
              : 'text-[var(--ios-label-secondary)] hover:text-black dark:hover:text-white'
          }`}
        >
          Créer un compte
        </button>
      </div>

      <form onSubmit={handleSubmit} autoComplete="off" className="space-y-3.5">
        {mode === 'register' &&
          (audience === 'member' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor={`${audience}-auth-firstname`}
                  className="block text-[13px] font-medium text-[var(--ios-label-secondary)]"
                >
                  Prénom *
                </label>
                <input
                  id={`${audience}-auth-firstname`}
                  type="text"
                  required
                  autoComplete="off"
                  maxLength={VALIDATION_LIMITS.FIRST_NAME_MAX}
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Camille"
                  className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:text-white dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/25"
                />
              </div>
              <div>
                <label
                  htmlFor={`${audience}-auth-lastname`}
                  className="block text-[13px] font-medium text-[var(--ios-label-secondary)]"
                >
                  Nom *
                </label>
                <input
                  id={`${audience}-auth-lastname`}
                  type="text"
                  required
                  autoComplete="off"
                  maxLength={VALIDATION_LIMITS.LAST_NAME_MAX}
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Laurent"
                  className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:text-white dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/25"
                />
              </div>
            </div>
          ) : (
            <div>
              <label
                htmlFor={`${audience}-auth-fullname`}
                className="block text-[13px] font-medium text-[var(--ios-label-secondary)]"
              >
                Nom complet *
              </label>
              <input
                id={`${audience}-auth-fullname`}
                type="text"
                required
                autoComplete="off"
                maxLength={VALIDATION_LIMITS.DISPLAY_NAME_MAX}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="David Frosio"
                className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:text-white dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/25"
              />
            </div>
          ))}

        <div>
          <label
            htmlFor={`${audience}-auth-email`}
            className="block text-[13px] font-medium text-[var(--ios-label-secondary)]"
          >
            Adresse email *
          </label>
          <input
            id={`${audience}-auth-email`}
            type="email"
            required
            autoComplete="off"
            maxLength={VALIDATION_LIMITS.EMAIL_MAX}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nom@exemple.fr"
            className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:text-white dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/25"
          />
        </div>

        {mode !== 'reset' && (
          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={`${audience}-auth-password`}
                className="block text-[13px] font-medium text-[var(--ios-label-secondary)]"
              >
                Mot de passe *
              </label>
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className="min-h-[32px] text-[13px] font-medium text-[#007AFF] hover:opacity-80 dark:text-[#0A84FF] cursor-pointer"
                >
                  Mot de passe oublié ?
                </button>
              )}
            </div>
            <div className="relative mt-1.5">
              <input
                id={`${audience}-auth-password`}
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="6 caractères minimum"
                className="min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] pl-3.5 pr-11 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:text-white dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/25"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword
                    ? 'Masquer le mot de passe'
                    : 'Afficher le mot de passe'
                }
                className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[10px] text-[var(--ios-label-secondary)] hover:text-black dark:hover:text-white cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        )}

        {mode === 'register' && (
          <div>
            <label
              htmlFor={`${audience}-auth-confirm`}
              className="block text-[13px] font-medium text-[var(--ios-label-secondary)]"
            >
              Confirmer le mot de passe *
            </label>
            <input
              id={`${audience}-auth-confirm`}
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="new-password"
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Répétez votre mot de passe"
              className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 text-[15px] text-black placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:text-white dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/25"
            />
          </div>
        )}

        {displayedError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[12px] border border-[#FF3B30]/25 bg-[#FF3B30]/10 p-3 text-[13px] text-[#D70015] dark:border-[#FF453A]/30 dark:bg-[#FF453A]/15 dark:text-[#FF6961]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF3B30] dark:text-[#FF453A]" aria-hidden="true" />
            <span>{displayedError}</span>
          </div>
        )}

        {resetSent && (
          <div className="flex items-start gap-2.5 rounded-[12px] border border-[#34C759]/25 bg-[#34C759]/10 p-3 text-[13px] text-[#248A3D] dark:border-[#30D158]/30 dark:bg-[#30D158]/15 dark:text-[#30D158]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#34C759] dark:text-[#30D158]" aria-hidden="true" />
            <span>
              Si un compte existe pour cette adresse, un email de réinitialisation vient d’être envoyé.
            </span>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#007AFF] px-4 py-2.5 text-[15px] font-semibold text-white transition-opacity hover:opacity-90 active:opacity-80 dark:bg-[#0A84FF] disabled:opacity-60 cursor-pointer"
        >
          {mode === 'login' && <LogIn className="h-4 w-4" aria-hidden="true" />}
          {mode === 'register' && (
            <UserPlus className="h-4 w-4" aria-hidden="true" />
          )}
          {mode === 'reset' && (
            <KeyRound className="h-4 w-4" aria-hidden="true" />
          )}
          {submitting
            ? 'Validation en cours...'
            : mode === 'login'
              ? 'Se connecter'
              : mode === 'register'
                ? 'Créer mon profil avec mot de passe'
                : 'Envoyer le lien de réinitialisation'}
        </button>

        {mode === 'reset' && (
          <button
            type="button"
            onClick={() => switchMode('login')}
            className="min-h-[44px] w-full text-center text-[13px] font-medium text-[#007AFF] hover:opacity-80 dark:text-[#0A84FF] cursor-pointer"
          >
            Retour à la connexion
          </button>
        )}
      </form>
    </div>
  );
}
