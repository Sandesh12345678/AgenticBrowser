import React, { useState, useEffect, useRef } from 'react';
import { useBrowser } from '../context/BrowserContext';
import { api } from '../services/api';
import {
  X,
  Mail,
  Lock,
  KeyRound,
  ShieldCheck,
  ArrowRight,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ArrowLeft,
  UserCheck,
  LogOut
} from 'lucide-react';

// Helper to convert hex colors to translucent rgba
function hexToRgba(hex, alpha) {
  if (!hex || !hex.startsWith('#')) return `rgba(99, 102, 241, ${alpha})`;
  let c = hex.substring(1);
  if (c.length === 3) c = c.split('').map(x => x + x).join('');
  const num = parseInt(c, 16);
  if (isNaN(num)) return `rgba(99, 102, 241, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export default function AuthModal() {
  const {
    isAuthOpen,
    setIsAuthOpen,
    user,
    setUser,
    signOut,
    profiles,
    activeProfileId
  } = useBrowser();

  // Active profile color integration
  const activeProfile = profiles?.find(p => p.id === activeProfileId) || profiles?.[0];
  const profileColor = (activeProfile?.avatar_url && activeProfile.avatar_url.startsWith('#'))
    ? activeProfile.avatar_url
    : '#6366f1';

  // Mode: 'signin' | 'signup' | 'forgot'
  const [mode, setMode] = useState('signin');
  // In signin: 'password' | 'otp'
  const [loginMethod, setLoginMethod] = useState('password');

  // Form states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [targetEmail, setTargetEmail] = useState('');
  const pendingSignUpRef = useRef({ email: '', password: '' });

  // Step states for OTP flows (1: enter details, 2: enter OTP)
  const [otpStep, setOtpStep] = useState(1);
  const [signupStep, setSignupStep] = useState(1);
  const [timer, setTimer] = useState(0);

  // Status & loading
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Reset form helper
  const resetForm = () => {
    setError('');
    setSuccess('');
    setEmail('');
    setPassword('');
    setOtpCode('');
    setNewPassword('');
    setTargetEmail('');
    setLoadingMessage('');
    pendingSignUpRef.current = { email: '', password: '' };
    setOtpStep(1);
    setSignupStep(1);
  };

  const switchMode = (newMode) => {
    setMode(newMode);
    resetForm();
  };

  // Cooldown timer effect
  useEffect(() => {
    let interval = null;
    if (timer > 0) {
      interval = setInterval(() => setTimer(prev => prev - 1), 1000);
    }
    return () => clearInterval(interval);
  }, [timer]);

  // Clean form state whenever modal closes
  const prevAuthOpen = useRef(isAuthOpen);
  useEffect(() => {
    if (prevAuthOpen.current && !isAuthOpen) {
      resetForm();
    }
    prevAuthOpen.current = isAuthOpen;
  }, [isAuthOpen]);

  // 1. Password Login
  const handlePasswordLogin = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Please enter both email and password.');
      return;
    }
    const submittedEmail = email.trim();
    const submittedPassword = password;

    setIsLoading(true);
    setLoadingMessage('Authenticating...');
    setError('');
    setSuccess('');

    try {
      const res = await api.login(submittedEmail, submittedPassword);
      if (res.success && res.user) {
        setSuccess('Signed in successfully!');
        setTimeout(() => {
          setUser(res.user);
          setIsAuthOpen(false);
          resetForm();
        }, 500);
      } else {
        setError(res.message || 'Login failed.');
        setPassword('');
      }
    } catch (err) {
      setError(err.message || 'Incorrect email or password.');
      setPassword('');
    } finally {
      setIsLoading(false);
    }
  };

  // 2. Request OTP (for login or forgot password)
  const handleRequestOtp = async (purpose) => {
    const submittedEmail = (email || targetEmail || '').trim();
    if (!submittedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submittedEmail)) {
      setError('Please provide a valid email address.');
      return;
    }
    setTargetEmail(submittedEmail);
    setEmail(submittedEmail);
    setOtpCode('');
    setIsLoading(true);
    setLoadingMessage('Sending verification code...');
    setError('');
    setSuccess('');

    try {
      const res = await api.sendOtp(submittedEmail, purpose);
      if (res.success) {
        setSuccess(`A 6-digit verification code has been dispatched to ${submittedEmail}. Please check your inbox and spam folder.`);
        setOtpStep(2);
        setTimer(60);
      } else {
        setError(res.message || 'Failed to dispatch code.');
      }
    } catch (err) {
      setError(err.message || 'Failed to send verification code.');
    } finally {
      setIsLoading(false);
    }
  };

  // 3. Verify OTP Login
  const handleVerifyOtpLogin = async (e) => {
    e.preventDefault();
    if (!otpCode.trim() || otpCode.trim().length !== 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }
    const submittedOtp = otpCode.trim();
    const submittedEmail = targetEmail || email.trim();

    setIsLoading(true);
    setLoadingMessage('Verifying code & signing in...');
    setError('');

    try {
      const res = await api.verifyOtp(submittedEmail, submittedOtp, 'login');
      if (res.success && res.user) {
        setSuccess('Signed in successfully!');
        setTimeout(() => {
          setUser(res.user);
          setIsAuthOpen(false);
          resetForm();
        }, 500);
      } else {
        setError(res.message || 'Invalid verification code.');
        setOtpCode('');
      }
    } catch (err) {
      setError(err.message || 'Invalid or expired code.');
      setOtpCode('');
    } finally {
      setIsLoading(false);
    }
  };

  // 4. Sign Up - Step 1: Request OTP
  const handleRequestSignUpOtp = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const submittedEmail = (email || targetEmail || '').trim();
    const submittedPassword = password || pendingSignUpRef.current.password;

    if (!submittedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submittedEmail)) {
      setError('Please provide a valid email address.');
      return;
    }
    if (!submittedPassword || submittedPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    pendingSignUpRef.current = { email: submittedEmail, password: submittedPassword };
    setTargetEmail(submittedEmail);
    // Keep email visible so the user clearly sees where their OTP is being sent!
    setEmail(submittedEmail);
    setOtpCode('');
    setIsLoading(true);
    setLoadingMessage('Sending verification code...');
    setError('');
    setSuccess('');

    try {
      const res = await api.sendOtp(submittedEmail, 'signup');
      if (res.success) {
        setSuccess(`Verification code dispatched to ${submittedEmail}. Please check your inbox and spam folder.`);
        setSignupStep(2);
        setTimer(60);
      } else {
        setError(res.message || 'Failed to dispatch verification code.');
      }
    } catch (err) {
      setError(err.message || 'An account with this email already exists.');
    } finally {
      setIsLoading(false);
    }
  };

  // 4. Sign Up - Step 2: Verify OTP & Create Account
  const handleVerifySignUpOtp = async (e) => {
    e.preventDefault();
    if (!otpCode.trim() || otpCode.trim().length !== 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }
    const submittedOtp = otpCode.trim();
    const { email: pendingEmail, password: pendingPassword } = pendingSignUpRef.current;
    const emailToUse = pendingEmail || targetEmail || email.trim();

    setIsLoading(true);
    setLoadingMessage('Creating account & activating...');
    setError('');

    try {
      const res = await api.verifyOtp(emailToUse, submittedOtp, 'signup', pendingPassword);
      if (res.success && res.user) {
        setSuccess('Account created successfully! Logging you in...');
        setTimeout(() => {
          setUser(res.user);
          setIsAuthOpen(false);
          resetForm();
        }, 700);
      } else {
        setError(res.message || 'Verification failed. Please check the code.');
        setOtpCode('');
      }
    } catch (err) {
      setError(err.message || 'Invalid or expired verification code.');
      setOtpCode('');
    } finally {
      setIsLoading(false);
    }
  };

  // 5. Forgot Password - Reset
  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!otpCode.trim() || otpCode.trim().length !== 6) {
      setError('Please enter the 6-digit code received via email.');
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setError('New password must be at least 6 characters long.');
      return;
    }
    const submittedOtp = otpCode.trim();
    const submittedPassword = newPassword;
    const emailToUse = targetEmail || email.trim();

    setIsLoading(true);
    setLoadingMessage('Resetting password...');
    setError('');

    try {
      const res = await api.forgotPasswordReset(emailToUse, submittedOtp, submittedPassword);
      if (res.success) {
        setSuccess('Password updated successfully! You can now sign in.');
        setTimeout(() => {
          setMode('signin');
          setLoginMethod('password');
          resetForm();
        }, 1200);
      } else {
        setError(res.message || 'Failed to reset password.');
        setOtpCode('');
      }
    } catch (err) {
      setError(err.message || 'Invalid or expired verification code.');
      setOtpCode('');
    } finally {
      setIsLoading(false);
    }
  };

  if (!isAuthOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'var(--bg-modal-backdrop)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 99999,
        padding: '16px'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isLoading) setIsAuthOpen(false);
      }}
    >
      <style>{`
        @keyframes authProgressShimmer {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
        @keyframes authSpinner {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes authFadeIn {
          from { opacity: 0; transform: translateY(4px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes authPulseGlow {
          0%, 100% { box-shadow: 0 4px 12px ${hexToRgba(profileColor, 0.35)}; }
          50% { box-shadow: 0 0 24px ${hexToRgba(profileColor, 0.65)}; }
        }
      `}</style>

      <div
        style={{
          width: '100%',
          maxWidth: '440px',
          backgroundColor: 'var(--bg-surface)',
          borderRadius: '16px',
          border: '1px solid var(--border-subtle)',
          boxShadow: `var(--shadow-modal), 0 0 35px ${hexToRgba(profileColor, 0.2)}`,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          color: 'var(--text-primary)',
          position: 'relative',
          transition: 'all 0.25s ease'
        }}
      >
        {/* Animated Top Progress Bar when loading */}
        {isLoading && (
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '3px', overflow: 'hidden', zIndex: 100 }}>
            <div
              style={{
                width: '100%',
                height: '100%',
                background: `linear-gradient(90deg, transparent, ${profileColor}, #ffffff, ${profileColor}, transparent)`,
                animation: 'authProgressShimmer 1.1s infinite linear'
              }}
            />
          </div>
        )}
        {/* Header with Title & Tabs */}
        <div
          style={{
            padding: '24px 24px 16px 24px',
            borderBottom: '1px solid var(--border-subtle)',
            position: 'relative'
          }}
        >
          <button
            onClick={() => setIsAuthOpen(false)}
            style={{
              position: 'absolute',
              top: '20px',
              right: '20px',
              background: 'none',
              border: 'none',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              padding: '4px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: '6px'
            }}
          >
            <X size={20} />
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: profileColor,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: `0 4px 14px ${hexToRgba(profileColor, 0.4)}`,
                color: '#ffffff'
              }}
            >
              <Sparkles size={20} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: 'var(--text-primary)' }}>
                AI-Browser Account
              </h2>
              <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-secondary)' }}>
                {activeProfile ? `Profile: ${activeProfile.name}` : 'Multi-tenant secure account'}
              </p>
            </div>
          </div>

          {/* Mode Switcher Tabs (Only when not signed in and not forgot password) */}
          {!user && mode !== 'forgot' && (
            <div
              style={{
                display: 'flex',
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '8px',
                padding: '3px'
              }}
            >
              <button
                type="button"
                onClick={() => switchMode('signin')}
                style={{
                  flex: 1,
                  padding: '8px',
                  border: 'none',
                  borderRadius: '6px',
                  background: mode === 'signin' ? profileColor : 'transparent',
                  color: mode === 'signin' ? '#ffffff' : 'var(--text-secondary)',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  boxShadow: mode === 'signin' ? `0 2px 8px ${hexToRgba(profileColor, 0.35)}` : 'none'
                }}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                style={{
                  flex: 1,
                  padding: '8px',
                  border: 'none',
                  borderRadius: '6px',
                  background: mode === 'signup' ? profileColor : 'transparent',
                  color: mode === 'signup' ? '#ffffff' : 'var(--text-secondary)',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  boxShadow: mode === 'signup' ? `0 2px 8px ${hexToRgba(profileColor, 0.35)}` : 'none'
                }}
              >
                Sign Up
              </button>
            </div>
          )}
        </div>

        {/* Content Body */}
        <div style={{ padding: '24px' }}>
          {/* Notifications */}
          {error && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 14px',
                backgroundColor: 'rgba(239, 68, 68, 0.15)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                borderRadius: '8px',
                color: '#ef4444',
                fontSize: '13px',
                marginBottom: '16px'
              }}
            >
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 14px',
                backgroundColor: 'rgba(16, 185, 129, 0.15)',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                borderRadius: '8px',
                color: '#10b981',
                fontSize: '13px',
                marginBottom: '16px'
              }}
            >
              <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
              <span>{success}</span>
            </div>
          )}

          {/* USER ALREADY SIGNED IN VIEW */}
          {user ? (
            <div style={{ textAlign: 'center', padding: '12px 0' }}>
              <div
                style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  background: profileColor,
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '22px',
                  fontWeight: 700,
                  margin: '0 auto 14px auto',
                  boxShadow: `0 8px 20px ${hexToRgba(profileColor, 0.35)}`
                }}
              >
                {user.email?.charAt(0)?.toUpperCase() || 'U'}
              </div>
              <h3 style={{ margin: '0 0 4px 0', fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>
                {user.name || user.email?.split('@')[0]}
              </h3>
              <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: 'var(--text-secondary)' }}>
                {user.email}
              </p>

              <div
                style={{
                  padding: '12px',
                  backgroundColor: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '10px',
                  fontSize: '12px',
                  color: 'var(--text-secondary)',
                  lineHeight: '1.5',
                  marginBottom: '20px',
                  textAlign: 'left',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px'
                }}
              >
                <ShieldCheck size={20} color={profileColor} style={{ flexShrink: 0 }} />
                <span>Your history, bookmarks, settings, and profiles are encrypted and isolated for this user account.</span>
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => {
                    signOut();
                    resetForm();
                  }}
                  style={{
                    flex: 1,
                    padding: '10px',
                    backgroundColor: 'rgba(239, 68, 68, 0.12)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    borderRadius: '8px',
                    color: '#ef4444',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px'
                  }}
                >
                  <LogOut size={15} />
                  <span>Sign Out</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    signOut();
                    switchMode('signin');
                  }}
                  style={{
                    flex: 1,
                    padding: '10px',
                    backgroundColor: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '8px',
                    color: 'var(--text-primary)',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  Switch Account
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* VIEW 1: SIGN IN */}
              {mode === 'signin' && (
                <div>
                  {/* Method Toggle: Password vs OTP */}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '16px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMethod(loginMethod === 'password' ? 'otp' : 'password');
                        resetForm();
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: profileColor,
                        fontSize: '12px',
                        fontWeight: 500,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      {loginMethod === 'password' ? 'Sign in with Email OTP instead' : 'Sign in with Password instead'}
                    </button>
                  </div>

                  {loginMethod === 'password' ? (
                    /* PASSWORD SIGN IN */
                    <form onSubmit={handlePasswordLogin}>
                      <div style={{ marginBottom: '14px' }}>
                        <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                          Email Address
                        </label>
                        <div style={{ position: 'relative' }}>
                          <Mail
                            size={16}
                            color="var(--text-muted)"
                            style={{ position: 'absolute', left: '12px', top: '11px' }}
                          />
                          <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@domain.com"
                            style={{
                              width: '100%',
                              padding: '10px 12px 10px 38px',
                              backgroundColor: 'var(--bg-surface-elevated)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: '8px',
                              color: 'var(--text-primary)',
                              fontSize: '13px',
                              outline: 'none',
                              boxSizing: 'border-box'
                            }}
                            onFocus={(e) => e.target.style.borderColor = profileColor}
                            onBlur={(e) => e.target.style.borderColor = 'var(--border-subtle)'}
                          />
                        </div>
                      </div>

                      <div style={{ marginBottom: '10px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Password</label>
                          <button
                            type="button"
                            onClick={() => switchMode('forgot')}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: profileColor,
                              fontSize: '12px',
                              cursor: 'pointer',
                              padding: 0
                            }}
                          >
                            Forgot password?
                          </button>
                        </div>
                        <div style={{ position: 'relative' }}>
                          <Lock
                            size={16}
                            color="var(--text-muted)"
                            style={{ position: 'absolute', left: '12px', top: '11px' }}
                          />
                          <input
                            type="password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••"
                            style={{
                              width: '100%',
                              padding: '10px 12px 10px 38px',
                              backgroundColor: 'var(--bg-surface-elevated)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: '8px',
                              color: 'var(--text-primary)',
                              fontSize: '13px',
                              outline: 'none',
                              boxSizing: 'border-box'
                            }}
                            onFocus={(e) => e.target.style.borderColor = profileColor}
                            onBlur={(e) => e.target.style.borderColor = 'var(--border-subtle)'}
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={isLoading}
                        style={{
                          width: '100%',
                          marginTop: '16px',
                          padding: '11px',
                          background: profileColor,
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '8px',
                          fontSize: '14px',
                          fontWeight: 600,
                          cursor: isLoading ? 'wait' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '8px',
                          opacity: isLoading ? 0.85 : 1,
                          boxShadow: `0 4px 12px ${hexToRgba(profileColor, 0.35)}`,
                          animation: isLoading ? 'authPulseGlow 1.5s infinite ease-in-out' : 'none'
                        }}
                      >
                        {isLoading ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', animation: 'authFadeIn 0.2s ease-out' }}>
                            <RefreshCw size={15} style={{ animation: 'authSpinner 0.8s linear infinite' }} />
                            <span>{loadingMessage || 'Signing In...'}</span>
                          </div>
                        ) : (
                          'Sign In'
                        )}
                      </button>
                    </form>
                  ) : (
                    /* EMAIL OTP SIGN IN */
                    <div>
                      {otpStep === 1 ? (
                        <div>
                          <div style={{ marginBottom: '14px' }}>
                            <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                              Email Address
                            </label>
                            <div style={{ position: 'relative' }}>
                              <Mail
                                size={16}
                                color="var(--text-muted)"
                                style={{ position: 'absolute', left: '12px', top: '11px' }}
                              />
                              <input
                                type="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="you@domain.com"
                                style={{
                                  width: '100%',
                                  padding: '10px 12px 10px 38px',
                                  backgroundColor: 'var(--bg-surface-elevated)',
                                  border: '1px solid var(--border-subtle)',
                                  borderRadius: '8px',
                                  color: 'var(--text-primary)',
                                  fontSize: '13px',
                                  outline: 'none',
                                  boxSizing: 'border-box'
                                }}
                                onFocus={(e) => e.target.style.borderColor = profileColor}
                                onBlur={(e) => e.target.style.borderColor = 'var(--border-subtle)'}
                              />
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRequestOtp('login')}
                            disabled={isLoading}
                            style={{
                              width: '100%',
                              marginTop: '8px',
                              padding: '11px',
                              background: profileColor,
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '8px',
                              fontSize: '14px',
                              fontWeight: 600,
                              cursor: isLoading ? 'wait' : 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '8px',
                              opacity: isLoading ? 0.85 : 1,
                              boxShadow: `0 4px 12px ${hexToRgba(profileColor, 0.35)}`,
                              animation: isLoading ? 'authPulseGlow 1.5s infinite ease-in-out' : 'none'
                            }}
                          >
                            {isLoading ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', animation: 'authFadeIn 0.2s ease-out' }}>
                                <RefreshCw size={15} style={{ animation: 'authSpinner 0.8s linear infinite' }} />
                                <span>{loadingMessage || 'Sending Code...'}</span>
                              </div>
                            ) : (
                              'Send Verification Code'
                            )}
                          </button>
                        </div>
                      ) : (
                        <form onSubmit={handleVerifyOtpLogin}>
                          {/* Email Confirmation Card */}
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '10px 14px',
                              backgroundColor: 'var(--bg-surface-elevated)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: '10px',
                              marginBottom: '14px'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', overflow: 'hidden' }}>
                              <div
                                style={{
                                  width: '32px',
                                  height: '32px',
                                  borderRadius: '8px',
                                  background: hexToRgba(profileColor, 0.15),
                                  color: profileColor,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  flexShrink: 0
                                }}
                              >
                                <Mail size={16} />
                              </div>
                              <div style={{ overflow: 'hidden' }}>
                                <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Verification code sent to</div>
                                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                                  {targetEmail || email}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setEmail(targetEmail || email);
                                setOtpStep(1);
                              }}
                              style={{
                                background: 'transparent',
                                border: `1px solid ${hexToRgba(profileColor, 0.3)}`,
                                color: profileColor,
                                padding: '4px 10px',
                                borderRadius: '6px',
                                fontSize: '11px',
                                fontWeight: 600,
                                cursor: 'pointer',
                                flexShrink: 0
                              }}
                            >
                              Edit
                            </button>
                          </div>

                          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '0 0 14px 0', lineHeight: '1.4' }}>
                            Please check your inbox (and spam/junk folder) and enter the 6-digit code below:
                          </p>

                          <div style={{ marginBottom: '16px' }}>
                            <input
                              type="text"
                              maxLength={6}
                              autoFocus
                              required
                              value={otpCode}
                              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                              placeholder="••••••"
                              style={{
                                width: '100%',
                                padding: '12px',
                                backgroundColor: 'var(--bg-surface-elevated)',
                                border: '1px solid var(--border-subtle)',
                                borderRadius: '10px',
                                color: 'var(--text-primary)',
                                fontSize: '20px',
                                letterSpacing: '8px',
                                textAlign: 'center',
                                fontWeight: 700,
                                outline: 'none',
                                boxSizing: 'border-box'
                              }}
                              onFocus={(e) => e.target.style.borderColor = profileColor}
                              onBlur={(e) => e.target.style.borderColor = 'var(--border-subtle)'}
                            />
                          </div>

                          <button
                            type="submit"
                            disabled={isLoading}
                            style={{
                              width: '100%',
                              padding: '11px',
                              background: profileColor,
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '8px',
                              fontSize: '14px',
                              fontWeight: 600,
                              cursor: isLoading ? 'wait' : 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '8px',
                              opacity: isLoading ? 0.85 : 1,
                              boxShadow: `0 4px 12px ${hexToRgba(profileColor, 0.35)}`,
                              animation: isLoading ? 'authPulseGlow 1.5s infinite ease-in-out' : 'none'
                            }}
                          >
                            {isLoading ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', animation: 'authFadeIn 0.2s ease-out' }}>
                                <RefreshCw size={15} style={{ animation: 'authSpinner 0.8s linear infinite' }} />
                                <span>{loadingMessage || 'Verifying...'}</span>
                              </div>
                            ) : (
                              'Verify & Sign In'
                            )}
                          </button>

                          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '12px' }}>
                            <button
                              type="button"
                              onClick={() => {
                                setEmail(targetEmail || email);
                                setOtpStep(1);
                              }}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: 'var(--text-secondary)',
                                fontSize: '12px',
                                cursor: 'pointer'
                              }}
                            >
                              Change Email
                            </button>
                            <button
                              type="button"
                              disabled={timer > 0 || isLoading}
                              onClick={() => handleRequestOtp('login')}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: timer > 0 ? 'var(--text-muted)' : profileColor,
                                fontSize: '12px',
                                cursor: timer > 0 ? 'not-allowed' : 'pointer'
                              }}
                            >
                              {timer > 0 ? `Resend code in ${timer}s` : 'Resend Code'}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* VIEW 2: SIGN UP (EMAIL OTP VERIFICATION + MINIMAL DETAILS) */}
              {mode === 'signup' && (
                <div>
                  {signupStep === 1 ? (
                    /* SIGN UP STEP 1: ENTER EMAIL & PASSWORD */
                    <form onSubmit={handleRequestSignUpOtp}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                        <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px' }}>
                          Step 1 of 2: Create Account
                        </span>
                        <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                          Email & Password
                        </span>
                      </div>

                      <div style={{ marginBottom: '14px' }}>
                        <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                          Email Address
                        </label>
                        <div style={{ position: 'relative' }}>
                          <Mail
                            size={16}
                            color="var(--text-muted)"
                            style={{ position: 'absolute', left: '12px', top: '11px' }}
                          />
                          <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@domain.com"
                            style={{
                              width: '100%',
                              padding: '10px 12px 10px 38px',
                              backgroundColor: 'var(--bg-surface-elevated)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: '8px',
                              color: 'var(--text-primary)',
                              fontSize: '13px',
                              outline: 'none',
                              boxSizing: 'border-box'
                            }}
                            onFocus={(e) => e.target.style.borderColor = profileColor}
                            onBlur={(e) => e.target.style.borderColor = 'var(--border-subtle)'}
                          />
                        </div>
                      </div>

                      <div style={{ marginBottom: '14px' }}>
                        <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                          Create Password
                        </label>
                        <div style={{ position: 'relative' }}>
                          <Lock
                            size={16}
                            color="var(--text-muted)"
                            style={{ position: 'absolute', left: '12px', top: '11px' }}
                          />
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="At least 6 characters"
                            style={{
                              width: '100%',
                              padding: '10px 12px 10px 38px',
                              backgroundColor: 'var(--bg-surface-elevated)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: '8px',
                              color: 'var(--text-primary)',
                              fontSize: '13px',
                              outline: 'none',
                              boxSizing: 'border-box'
                            }}
                            onFocus={(e) => e.target.style.borderColor = profileColor}
                            onBlur={(e) => e.target.style.borderColor = 'var(--border-subtle)'}
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={isLoading}
                        style={{
                          width: '100%',
                          marginTop: '16px',
                          padding: '11px',
                          background: profileColor,
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '8px',
                          fontSize: '14px',
                          fontWeight: 600,
                          cursor: isLoading ? 'wait' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '8px',
                          opacity: isLoading ? 0.85 : 1,
                          boxShadow: `0 4px 12px ${hexToRgba(profileColor, 0.35)}`,
                          animation: isLoading ? 'authPulseGlow 1.5s infinite ease-in-out' : 'none'
                        }}
                      >
                        {isLoading ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', animation: 'authFadeIn 0.2s ease-out' }}>
                            <RefreshCw size={15} style={{ animation: 'authSpinner 0.8s linear infinite' }} />
                            <span>{loadingMessage || 'Sending Code...'}</span>
                          </div>
                        ) : (
                          'Send Verification Code'
                        )}
                      </button>
                    </form>
                  ) : (
                    /* SIGN UP STEP 2: VERIFY EMAIL OTP */
                    <form onSubmit={handleVerifySignUpOtp}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                        <span style={{ fontSize: '11px', fontWeight: 600, color: profileColor, textTransform: 'uppercase', letterSpacing: '0.6px' }}>
                          Step 2 of 2: Email Verification
                        </span>
                        <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                          Enter OTP
                        </span>
                      </div>

                      {/* Prominent Email Confirmation Card */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '12px 14px',
                          backgroundColor: 'var(--bg-surface-elevated)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: '10px',
                          marginBottom: '14px'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: '32px',
                              height: '32px',
                              borderRadius: '8px',
                              background: hexToRgba(profileColor, 0.15),
                              color: profileColor,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0
                            }}
                          >
                            <Mail size={16} />
                          </div>
                          <div style={{ overflow: 'hidden' }}>
                            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Verification code sent to</div>
                            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                              {targetEmail || email}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEmail(targetEmail || email);
                            if (pendingSignUpRef.current?.password) {
                              setPassword(pendingSignUpRef.current.password);
                            }
                            setSignupStep(1);
                          }}
                          style={{
                            background: 'transparent',
                            border: `1px solid ${hexToRgba(profileColor, 0.3)}`,
                            color: profileColor,
                            padding: '4px 10px',
                            borderRadius: '6px',
                            fontSize: '11px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            flexShrink: 0
                          }}
                        >
                          Edit
                        </button>
                      </div>

                      <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '0 0 14px 0', lineHeight: '1.4' }}>
                        Please enter the 6-digit confirmation code sent to your inbox to activate your account:
                      </p>

                      <div style={{ marginBottom: '16px' }}>
                        <input
                          type="text"
                          maxLength={6}
                          autoFocus
                          required
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                          placeholder="••••••"
                          style={{
                            width: '100%',
                            padding: '12px',
                            backgroundColor: 'var(--bg-surface-elevated)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: '10px',
                            color: 'var(--text-primary)',
                            fontSize: '20px',
                            letterSpacing: '8px',
                            textAlign: 'center',
                            fontWeight: 700,
                            outline: 'none',
                            boxSizing: 'border-box'
                          }}
                          onFocus={(e) => e.target.style.borderColor = profileColor}
                          onBlur={(e) => e.target.style.borderColor = 'var(--border-subtle)'}
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={isLoading}
                        style={{
                          width: '100%',
                          padding: '11px',
                          background: profileColor,
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '8px',
                          fontSize: '14px',
                          fontWeight: 600,
                          cursor: isLoading ? 'wait' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '8px',
                          opacity: isLoading ? 0.85 : 1,
                          boxShadow: `0 4px 12px ${hexToRgba(profileColor, 0.35)}`,
                          animation: isLoading ? 'authPulseGlow 1.5s infinite ease-in-out' : 'none'
                        }}
                      >
                        {isLoading ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', animation: 'authFadeIn 0.2s ease-out' }}>
                            <RefreshCw size={15} style={{ animation: 'authSpinner 0.8s linear infinite' }} />
                            <span>{loadingMessage || 'Activating Account...'}</span>
                          </div>
                        ) : (
                          'Verify & Create Account'
                        )}
                      </button>

                      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '12px' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setEmail(targetEmail || email);
                            if (pendingSignUpRef.current?.password) {
                              setPassword(pendingSignUpRef.current.password);
                            }
                            setSignupStep(1);
                          }}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--text-secondary)',
                            fontSize: '12px',
                            cursor: 'pointer'
                          }}
                        >
                          Change Email / Password
                        </button>
                        <button
                          type="button"
                          disabled={timer > 0 || isLoading}
                          onClick={handleRequestSignUpOtp}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: timer > 0 ? 'var(--text-muted)' : profileColor,
                            fontSize: '12px',
                            cursor: timer > 0 ? 'not-allowed' : 'pointer'
                          }}
                        >
                          {timer > 0 ? `Resend code in ${timer}s` : 'Resend Code'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              {/* VIEW 3: FORGOT PASSWORD */}
              {mode === 'forgot' && (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
                    <button
                      type="button"
                      onClick={() => switchMode('signin')}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-secondary)',
                        cursor: 'pointer',
                        padding: 0,
                        display: 'flex',
                        alignItems: 'center'
                      }}
                    >
                      <ArrowLeft size={16} />
                    </button>
                    <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      Reset Password
                    </h3>
                  </div>

                  {otpStep === 1 ? (
                    <div>
                      <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '0 0 14px 0' }}>
                        Enter your account email to receive a password reset code:
                      </p>
                      <div style={{ marginBottom: '14px' }}>
                        <div style={{ position: 'relative' }}>
                          <Mail
                            size={16}
                            color="var(--text-muted)"
                            style={{ position: 'absolute', left: '12px', top: '11px' }}
                          />
                          <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@domain.com"
                            style={{
                              width: '100%',
                              padding: '10px 12px 10px 38px',
                              backgroundColor: 'var(--bg-surface-elevated)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: '8px',
                              color: 'var(--text-primary)',
                              fontSize: '13px',
                              outline: 'none',
                              boxSizing: 'border-box'
                            }}
                            onFocus={(e) => e.target.style.borderColor = profileColor}
                            onBlur={(e) => e.target.style.borderColor = 'var(--border-subtle)'}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRequestOtp('forgot_password')}
                        disabled={isLoading}
                        style={{
                          width: '100%',
                          padding: '11px',
                          background: profileColor,
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '8px',
                          fontSize: '14px',
                          fontWeight: 600,
                          cursor: isLoading ? 'wait' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '8px',
                          opacity: isLoading ? 0.85 : 1,
                          boxShadow: `0 4px 12px ${hexToRgba(profileColor, 0.35)}`,
                          animation: isLoading ? 'authPulseGlow 1.5s infinite ease-in-out' : 'none'
                        }}
                      >
                        {isLoading ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', animation: 'authFadeIn 0.2s ease-out' }}>
                            <RefreshCw size={15} style={{ animation: 'authSpinner 0.8s linear infinite' }} />
                            <span>{loadingMessage || 'Sending Code...'}</span>
                          </div>
                        ) : (
                          'Send Reset Code'
                        )}
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleResetPassword}>
                      {/* Email Confirmation Card */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '10px 14px',
                          backgroundColor: 'var(--bg-surface-elevated)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: '10px',
                          marginBottom: '14px'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: '32px',
                              height: '32px',
                              borderRadius: '8px',
                              background: hexToRgba(profileColor, 0.15),
                              color: profileColor,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0
                            }}
                          >
                            <Mail size={16} />
                          </div>
                          <div style={{ overflow: 'hidden' }}>
                            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Reset code sent to</div>
                            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                              {targetEmail || email}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEmail(targetEmail || email);
                            setOtpStep(1);
                          }}
                          style={{
                            background: 'transparent',
                            border: `1px solid ${hexToRgba(profileColor, 0.3)}`,
                            color: profileColor,
                            padding: '4px 10px',
                            borderRadius: '6px',
                            fontSize: '11px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            flexShrink: 0
                          }}
                        >
                          Edit
                        </button>
                      </div>

                      <p style={{ fontSize: '12px', color: 'var(--text-secondary)', margin: '0 0 14px 0', lineHeight: '1.4' }}>
                        Enter the 6-digit code received via email and set your new password:
                      </p>

                      <div style={{ marginBottom: '14px' }}>
                        <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                          Verification Code
                        </label>
                        <div style={{ position: 'relative' }}>
                          <KeyRound
                            size={16}
                            color="var(--text-muted)"
                            style={{ position: 'absolute', left: '12px', top: '11px' }}
                          />
                          <input
                            type="text"
                            maxLength={6}
                            autoFocus
                            required
                            value={otpCode}
                            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                            placeholder="123456"
                            style={{
                              width: '100%',
                              padding: '10px 12px 10px 38px',
                              backgroundColor: 'var(--bg-surface-elevated)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: '8px',
                              color: 'var(--text-primary)',
                              fontSize: '16px',
                              letterSpacing: '4px',
                              fontWeight: 600,
                              outline: 'none',
                              boxSizing: 'border-box'
                            }}
                            onFocus={(e) => e.target.style.borderColor = profileColor}
                            onBlur={(e) => e.target.style.borderColor = 'var(--border-subtle)'}
                          />
                        </div>
                      </div>

                      <div style={{ marginBottom: '14px' }}>
                        <label style={{ display: 'block', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                          New Password
                        </label>
                        <div style={{ position: 'relative' }}>
                          <Lock
                            size={16}
                            color="var(--text-muted)"
                            style={{ position: 'absolute', left: '12px', top: '11px' }}
                          />
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="At least 6 characters"
                            style={{
                              width: '100%',
                              padding: '10px 12px 10px 38px',
                              backgroundColor: 'var(--bg-surface-elevated)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: '8px',
                              color: 'var(--text-primary)',
                              fontSize: '13px',
                              outline: 'none',
                              boxSizing: 'border-box'
                            }}
                            onFocus={(e) => e.target.style.borderColor = profileColor}
                            onBlur={(e) => e.target.style.borderColor = 'var(--border-subtle)'}
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={isLoading}
                        style={{
                          width: '100%',
                          padding: '11px',
                          background: profileColor,
                          color: '#ffffff',
                          border: 'none',
                          borderRadius: '8px',
                          fontSize: '14px',
                          fontWeight: 600,
                          cursor: isLoading ? 'wait' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '8px',
                          opacity: isLoading ? 0.85 : 1,
                          boxShadow: `0 4px 12px ${hexToRgba(profileColor, 0.35)}`,
                          animation: isLoading ? 'authPulseGlow 1.5s infinite ease-in-out' : 'none'
                        }}
                      >
                        {isLoading ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', animation: 'authFadeIn 0.2s ease-out' }}>
                            <RefreshCw size={15} style={{ animation: 'authSpinner 0.8s linear infinite' }} />
                            <span>{loadingMessage || 'Updating Password...'}</span>
                          </div>
                        ) : (
                          'Set New Password & Login'
                        )}
                      </button>

                      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '12px' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setEmail(targetEmail);
                            setOtpStep(1);
                          }}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--text-secondary)',
                            fontSize: '12px',
                            cursor: 'pointer'
                          }}
                        >
                          Change Email
                        </button>
                        <button
                          type="button"
                          disabled={timer > 0 || isLoading}
                          onClick={() => handleRequestOtp('forgot_password')}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: timer > 0 ? 'var(--text-muted)' : profileColor,
                            fontSize: '12px',
                            cursor: timer > 0 ? 'not-allowed' : 'pointer'
                          }}
                        >
                          {timer > 0 ? `Resend code in ${timer}s` : 'Resend Code'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Security Footer Notice */}
        <div
          style={{
            padding: '12px 24px',
            backgroundColor: 'var(--bg-surface-elevated)',
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '11px',
            color: 'var(--text-muted)'
          }}
        >
          <ShieldCheck size={14} color={profileColor} />
          <span>Security alert email sent automatically on every successful login.</span>
        </div>
      </div>
    </div>
  );
}
