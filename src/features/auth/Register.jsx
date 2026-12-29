import React, { useContext, useRef, useState, useMemo, lazy, Suspense } from 'react';
import { Helmet } from 'react-helmet-async';
import { AuthCtx } from '../../core/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useMutation } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import FaGlyph from '../../ui/FaGlyph';
import { checkEmailTypo } from '../../utils/emailTypo';
const Terms = lazy(() => import('../../pages/Terms'));
const Privacy = lazy(() => import('../../pages/Privacy'));
import styles from '../../styles/auth/Login.module.css';

const registerSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  display_name: z.string().min(2, 'Display name must be at least 2 characters'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Za-z]/, 'Password must include a letter')
    .regex(/[0-9]/, 'Password must include a number'),
  agreedToTerms: z.literal(true, {
    errorMap: () => ({ message: 'You must agree to the Terms & Conditions and Privacy Policy' })
  }),
});

export default function Register() {
  const { register: registerAction } = useContext(AuthCtx);
  const nav = useNavigate();
  const [showPwd, setShowPwd] = useState(false);
  const pwdRef = useRef(null);
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);

  const handleScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.target;
    // Increase tolerance to 150px to ensure it triggers easily when near the bottom
    if (scrollHeight - Math.ceil(scrollTop) <= clientHeight + 150) {
      setHasScrolledToBottom(true);
    }
  };

  const {
    register,
    handleSubmit,
    setError,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: '',
      display_name: '',
      password: '',
      agreedToTerms: false,
    },
  });

  const watchedEmail = watch('email');
  const typoWarning = useMemo(() => checkEmailTypo(watchedEmail), [watchedEmail]);
  const [acknowledgedEmail, setAcknowledgedEmail] = useState('');

  const registerMutation = useMutation({
    mutationFn: async (data) => {
      // Passes the form data to AuthContext's register function
      await registerAction(data.email, data.display_name, data.password);
      return data;
    },
    onSuccess: () => {
      toast.success('Registration successful! Welcome to the Court.');
      nav('/');
    },
    onError: (error) => {
      const status = error?.response?.status;
      const data = error?.response?.data;
      let errMsg = 'Registration failed. Please try again.';

      if (status === 409) errMsg = 'This email may already be registered.';
      else if (data?.error) errMsg = data.error;
      else if (data?.message) errMsg = data.message;
      // Thrown directly by AuthContext.register() when the account was
      // created but the follow-up session check couldn't be confirmed:
      // there's no error.response for this one, just error.message.
      else if (error?.message) errMsg = error.message;

      toast.error(errMsg);
    },
  });

  const onSubmit = async (data) => {
    // If a typo warning is present and the user has not confirmed this exact email yet, prompt confirmation
    if (typoWarning && acknowledgedEmail !== data.email.trim().toLowerCase()) {
      setAcknowledgedEmail(data.email.trim().toLowerCase());
      toast.warning(`Did you mean ${typoWarning.suggestedDomain}? Click Register again to proceed with this email.`);
      return;
    }
    registerMutation.mutate(data);
  };

  const handleApplySuggestion = (suggestedEmail) => {
    setValue('email', suggestedEmail, { shouldValidate: true, shouldDirty: true });
    setAcknowledgedEmail('');
  };

  const toggleShowPwd = () => {
    setShowPwd((prev) => !prev);
  };

  const { ref: pwdRegisterRef, ...pwdRest } = register('password');

  return (
    <div className={`${styles['login-page']} ${styles['vamp-bg']}`}>
      <Helmet>
        <title>Register : Erebus Portal | Athens Through Time</title>
        <meta
          name="description"
          content="Create your account for the Athens Through Time Vampire: The Masquerade LARP and start building your character in the Erebus Portal."
        />
        <meta property="og:title" content="Register : Erebus Portal | Athens Through Time" />
        <meta
          property="og:description"
          content="Create your account for the Athens Through Time Vampire: The Masquerade LARP and start building your character in the Erebus Portal."
        />
      </Helmet>
      <div className={styles.vignette} aria-hidden="true" />
      <header className={styles['login-header']} aria-label="App header">
        <img
          src="/img/ATT-logo-256-v2.webp"
          alt="ATT LARP Logo"
          className={styles['login-logo']}
          draggable="false"
        />
        <h1 className={styles.brand}>Erebus Portal</h1>
      </header>

      <main className={styles['login-main']}>
        <motion.form 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          onSubmit={handleSubmit(onSubmit)} 
          className={styles['login-card']}
        >
          <h2 className={styles.title}>Register</h2>

          <div className={styles.field}>
            <label htmlFor="email" className={styles['field-label']}>Email</label>
            <input
              type="email"
              id="email"
              className={styles.input}
              placeholder="vampire@domain.com"
              autoComplete="email"
              {...register('email')}
            />
            {typoWarning && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  flexWrap: 'wrap',
                  marginTop: '0.35rem',
                  fontSize: '0.82rem',
                  color: '#fbbf24',
                  background: 'rgba(251, 191, 36, 0.08)',
                  border: '1px solid rgba(251, 191, 36, 0.25)',
                  borderRadius: '6px',
                  padding: '0.35rem 0.6rem',
                }}
              >
                <FaGlyph name="fa-triangle-exclamation" size={13} style={{ color: '#fbbf24', flexShrink: 0 }} />
                <span>Did you mean <strong>{typoWarning.suggestedDomain}</strong>?</span>
                <button
                  type="button"
                  onClick={() => handleApplySuggestion(typoWarning.suggestedEmail)}
                  style={{
                    background: 'rgba(251, 191, 36, 0.2)',
                    border: '1px solid rgba(251, 191, 36, 0.4)',
                    color: '#fef3c7',
                    borderRadius: '4px',
                    padding: '0.15rem 0.5rem',
                    fontSize: '0.78rem',
                    cursor: 'pointer',
                    fontWeight: 600,
                  }}
                  data-cuelume-press
                  data-cuelume-hover
                >
                  Use {typoWarning.suggestedEmail}
                </button>
              </div>
            )}
            {errors.email && <span style={{ color: '#ef4444', fontSize: '0.85rem', marginTop: '0.25rem', display: 'block' }}>{errors.email.message}</span>}
          </div>

          <div className={styles.field}>
            <label htmlFor="display_name" className={styles['field-label']}>Display Name</label>
            <input
              type="text"
              id="display_name"
              className={styles.input}
              placeholder="Your Real Name"
              autoComplete="nickname"
              {...register('display_name')}
            />
            {errors.display_name && <span style={{ color: '#ef4444', fontSize: '0.85rem', marginTop: '0.25rem', display: 'block' }}>{errors.display_name.message}</span>}
          </div>

          <div className={styles.field}>
            <label htmlFor="password" className={styles['field-label']}>Password</label>
            <div className={styles['input-group']}>
              <input
                id="password"
                type={showPwd ? 'text' : 'password'}
                className={`${styles.input} ${styles['input-has-button']}`}
                placeholder="••••••••"
                autoComplete="new-password"
                {...pwdRest}
                ref={(e) => {
                  pwdRegisterRef(e);
                  pwdRef.current = e;
                }}
              />
              <button
                type="button"
                className={`${styles['ghost-btn']} ${styles['eye-btn']}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={toggleShowPwd}
                aria-label={showPwd ? 'Hide password' : 'Show password'}
                title={showPwd ? 'Hide password' : 'Show password'}
                data-cuelume-press="pop"
                data-cuelume-hover
              >
                {showPwd ? (
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                    <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.12 13.12 0 0 0 2 12s3 7 10 7a9.75 9.75 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/>
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                    <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>
                  </svg>
                )}
              </button>
            </div>
            {errors.password && <span style={{ color: '#ef4444', fontSize: '0.85rem', marginTop: '0.25rem', display: 'block' }}>{errors.password.message}</span>}
          </div>



          <div 
            onScroll={handleScroll}
            style={{ 
              height: '250px', 
              overflowY: 'auto', 
              border: '1px solid rgba(255,255,255,0.1)', 
              marginBottom: '1rem', 
              borderRadius: '8px', 
              fontSize: '0.75rem', 
              color: 'rgba(255,255,255,0.7)',
              backgroundColor: 'rgba(0,0,0,0.5)'
            }}
          >
            <div style={{ padding: '10px' }}>
              <Suspense fallback={<div style={{ textAlign: 'center', padding: '2rem' }}>Loading documents...</div>}>
                <Terms />
                <hr style={{ margin: '40px 0', borderColor: 'rgba(255,255,255,0.1)' }} />
                <Privacy />
              </Suspense>
            </div>
          </div>

          <div className={styles['captcha-and-terms']}>
            <label 
              className={styles['terms-checkbox']} 
              style={{ 
                opacity: hasScrolledToBottom ? 1 : 0.5, 
                pointerEvents: hasScrolledToBottom ? 'auto' : 'none',
                transition: 'opacity 0.3s ease'
              }}
            >
              <input
                type="checkbox"
                disabled={!hasScrolledToBottom}
                {...register('agreedToTerms')}
              />
              <span className={styles.consentText}>
                I have scrolled through and agree to the Terms & Conditions and Privacy Policy.
              </span>
            </label>
            {!hasScrolledToBottom && (
              <span style={{ color: '#fbbf24', fontSize: '0.85rem', marginTop: '0.25rem', display: 'block' }}>
                Please scroll through the terms above to enable the checkbox.
              </span>
            )}
            {errors.agreedToTerms && <span style={{ color: '#ef4444', fontSize: '0.85rem', marginTop: '0.25rem', display: 'block' }}>{errors.agreedToTerms.message}</span>}
          </div>



          <button
            type="submit"
            className={styles.cta}
            disabled={registerMutation.isPending}
            style={{ opacity: registerMutation.isPending ? 0.7 : 1 }}
            data-cuelume-press
            data-cuelume-release="success"
            data-cuelume-hover
          >
            {registerMutation.isPending ? 'Registering…' : 'Register'}
          </button>

          <div className={styles.muted}>
            Already have an account? <Link to="/login" className={styles.link} data-cuelume-press data-cuelume-hover>Log in here.</Link>
          </div>
        </motion.form>
      </main>
    </div>
  );
}
