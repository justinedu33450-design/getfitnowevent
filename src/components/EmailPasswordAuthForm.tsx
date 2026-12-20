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
      {/* Mode Switcher */}
      <div
        role="tablist"
        aria-label="Mode d’authentification"
        className="grid grid-cols-2 rounded-full border border-[#14181A]/[0.06] bg-[#F2F5F5] p-1 dark:border-[#F2F5F5]/[0.08] dark:bg-[#121517]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          onClick={() => switchMode('login')}
          className={`min-h-[38px] rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            mode === 'login'
              ? 'bg-white text-[#14181A] shadow-xs dark:bg-[#2C3236] dark:text-[#F2F5F5]'
              : 'text-[#546062] hover:text-[#14181A] dark:text-[#7E8A8F] dark:hover:text-[#F2F5F5]'
          }`}
        >
          Se connecter
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'register'}
          onClick={() => switchMode('register')}
          className={`min-h-[38px] rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            mode === 'register'
              ? 'bg-white text-[#14181A] shadow-xs dark:bg-[#2C3236] dark:text-[#F2F5F5]'
              : 'text-[#546062] hover:text-[#14181A] dark:text-[#7E8A8F] dark:hover:text-[#F2F5F5]'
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
                  className="block text-xs font-semibold text-[#14181A] dark:text-[#F2F5F5]"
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
                  className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[#14181A]/[0.1] bg-[#F2F5F5]/70 px-3.5 text-sm text-[#14181A] placeholder:text-[#647072] focus:border-[#1F6E65] focus:outline-none focus:ring-2 focus:ring-[#1F6E65]/20 dark:border-[#F2F5F5]/[0.1] dark:bg-[#1E2225] dark:text-[#F2F5F5] dark:placeholder:text-[#7E8A8F] dark:focus:border-[#B8ECE4] dark:focus:ring-[#B8ECE4]/20"
                />
              </div>
              <div>
                <label
                  htmlFor={`${audience}-auth-lastname`}
                  className="block text-xs font-semibold text-[#14181A] dark:text-[#F2F5F5]"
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
                  className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[#14181A]/[0.1] bg-[#F2F5F5]/70 px-3.5 text-sm text-[#14181A] placeholder:text-[#647072] focus:border-[#1F6E65] focus:outline-none focus:ring-2 focus:ring-[#1F6E65]/20 dark:border-[#F2F5F5]/[0.1] dark:bg-[#1E2225] dark:text-[#F2F5F5] dark:placeholder:text-[#7E8A8F] dark:focus:border-[#B8ECE4] dark:focus:ring-[#B8ECE4]/20"
                />
              </div>
            </div>
          ) : (
            <div>
              <label
                htmlFor={`${audience}-auth-fullname`}
                className="block text-xs font-semibold text-[#14181A] dark:text-[#F2F5F5]"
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
                className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[#14181A]/[0.1] bg-[#F2F5F5]/70 px-3.5 text-sm text-[#14181A] placeholder:text-[#647072] focus:border-[#1F6E65] focus:outline-none focus:ring-2 focus:ring-[#1F6E65]/20 dark:border-[#F2F5F5]/[0.1] dark:bg-[#1E2225] dark:text-[#F2F5F5] dark:placeholder:text-[#7E8A8F] dark:focus:border-[#B8ECE4] dark:focus:ring-[#B8ECE4]/20"
              />
            </div>
          ))}

        <div>
          <label
            htmlFor={`${audience}-auth-email`}
            className="block text-xs font-semibold text-[#14181A] dark:text-[#F2F5F5]"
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
            className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[#14181A]/[0.1] bg-[#F2F5F5]/70 px-3.5 text-sm text-[#14181A] placeholder:text-[#647072] focus:border-[#1F6E65] focus:outline-none focus:ring-2 focus:ring-[#1F6E65]/20 dark:border-[#F2F5F5]/[0.1] dark:bg-[#1E2225] dark:text-[#F2F5F5] dark:placeholder:text-[#7E8A8F] dark:focus:border-[#B8ECE4] dark:focus:ring-[#B8ECE4]/20"
          />
        </div>

        {mode !== 'reset' && (
          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={`${audience}-auth-password`}
                className="block text-xs font-semibold text-[#14181A] dark:text-[#F2F5F5]"
              >
                Mot de passe *
              </label>
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className="text-[11px] font-medium text-[#1F6E65] hover:underline dark:text-[#B8ECE4] cursor-pointer"
                >
                  Mot de passe oublié ?
                </button>
              )}
            </div>
            <div className="relative mt-1">
              <input
                id={`${audience}-auth-password`}
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="6 caractères minimum"
                className="min-h-[44px] w-full rounded-[12px] border border-[#14181A]/[0.1] bg-[#F2F5F5]/70 pl-3.5 pr-10 text-sm text-[#14181A] placeholder:text-[#647072] focus:border-[#1F6E65] focus:outline-none focus:ring-2 focus:ring-[#1F6E65]/20 dark:border-[#F2F5F5]/[0.1] dark:bg-[#1E2225] dark:text-[#F2F5F5] dark:placeholder:text-[#7E8A8F] dark:focus:border-[#B8ECE4] dark:focus:ring-[#B8ECE4]/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword
                    ? 'Masquer le mot de passe'
                    : 'Afficher le mot de passe'
                }
                className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-[8px] text-[#546062] hover:text-[#14181A] dark:text-[#7E8A8F] dark:hover:text-[#F2F5F5] cursor-pointer"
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
              className="block text-xs font-semibold text-[#14181A] dark:text-[#F2F5F5]"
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
              className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[#14181A]/[0.1] bg-[#F2F5F5]/70 px-3.5 text-sm text-[#14181A] placeholder:text-[#647072] focus:border-[#1F6E65] focus:outline-none focus:ring-2 focus:ring-[#1F6E65]/20 dark:border-[#F2F5F5]/[0.1] dark:bg-[#1E2225] dark:text-[#F2F5F5] dark:placeholder:text-[#7E8A8F] dark:focus:border-[#B8ECE4] dark:focus:ring-[#B8ECE4]/20"
            />
          </div>
        )}

        {displayedError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[12px] border border-[#D63638]/25 bg-[#D63638]/10 p-3 text-xs text-[#D63638] dark:border-[#FF7A75]/30 dark:bg-[#FF7A75]/10 dark:text-[#FF7A75]"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{displayedError}</span>
          </div>
        )}

        {resetSent && (
          <div className="flex items-start gap-2 rounded-[12px] border border-[#1F6E65]/25 bg-[#B8ECE4]/25 p-3 text-xs text-[#14181A] dark:border-[#B8ECE4]/30 dark:bg-[#B8ECE4]/12 dark:text-[#F2F5F5]">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1F6E65] dark:text-[#B8ECE4]" aria-hidden="true" />
            <span>
              Si un compte existe pour cette adresse, un email de réinitialisation vient d’être envoyé.
            </span>
          </div>
        )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[#B8ECE4] px-4 py-2.5 text-sm font-semibold text-[#14181A] transition-colors hover:bg-[#C5F1EA] disabled:opacity-60 cursor-pointer"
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
              className="w-full text-center text-xs font-medium text-[#546062] hover:text-[#14181A] dark:text-[#7E8A8F] dark:hover:text-[#F2F5F5] cursor-pointer"
            >
              Retour à la connexion
            </button>
          )}
      </form>
    </div>
  );
}
