import React, { useState } from 'react';
import {
    Fish, Mail, Lock, User, ArrowRight, Loader2, AlertCircle,
    Eye, EyeOff, Sparkles, CheckCircle2, RefreshCw, KeyRound, ArrowLeft
} from 'lucide-react';
import { supabase, isSupabaseConfigured, syncSupabaseProfile } from '../lib/supabase';

interface AuthProps {
    onLogin: (userData: { name: string; email: string; role?: 'user' | 'admin' }) => void;
}

// Seed the default admin account if not already present
const seedAdmin = () => {
    const users = JSON.parse(localStorage.getItem('aqualens_users') || '[]');
    if (!users.find((u: any) => u.email === 'admin@aqualens.com')) {
        users.push({
            id: 'ADMIN-001',
            name: 'Admin',
            email: 'admin@aqualens.com',
            password: 'admin123',
            role: 'admin',
            joinedAt: new Date().toISOString(),
            phone: '',
            location: '',
            bio: 'System Administrator',
            totalScans: 0,
        });
        localStorage.setItem('aqualens_users', JSON.stringify(users));
    }
};
seedAdmin();

const evaluatePasswordStrength = (password: string) => {
    const checks = {
        length: password.length >= 8,
        upper: /[A-Z]/.test(password),
        lower: /[a-z]/.test(password),
        number: /[0-9]/.test(password),
        special: /[^A-Za-z0-9]/.test(password),
    };
    const score = Object.values(checks).filter(Boolean).length;
    let label: 'Weak' | 'Fair' | 'Good' | 'Strong' = 'Weak';
    let color = 'bg-red-500';
    let textColor = 'text-red-400';

    if (score >= 5) {
        label = 'Strong';
        color = 'bg-emerald-500';
        textColor = 'text-emerald-400';
    } else if (score === 4) {
        label = 'Good';
        color = 'bg-cyan-500';
        textColor = 'text-cyan-400';
    } else if (score === 3) {
        label = 'Fair';
        color = 'bg-amber-500';
        textColor = 'text-amber-400';
    }

    return { checks, score, label, color, textColor };
};

const generateStrongPassword = (length = 14): string => {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lower = 'abcdefghijkmnopqrstuvwxyz';
    const numbers = '23456789';
    const special = '!@#$%^&*_-+=?';
    const all = upper + lower + numbers + special;

    const getRandomIndex = (max: number) => {
        const array = new Uint32Array(1);
        crypto.getRandomValues(array);
        return array[0] % max;
    };

    const chars = [
        upper[getRandomIndex(upper.length)],
        lower[getRandomIndex(lower.length)],
        numbers[getRandomIndex(numbers.length)],
        special[getRandomIndex(special.length)],
    ];

    for (let i = chars.length; i < length; i++) {
        chars.push(all[getRandomIndex(all.length)]);
    }

    // Fisher-Yates shuffle
    for (let i = chars.length - 1; i > 0; i--) {
        const j = getRandomIndex(i + 1);
        [chars[i], chars[j]] = [chars[j], chars[i]];
    }

    return chars.join('');
};

export default function Auth({ onLogin }: AuthProps) {
    const [isLogin, setIsLogin] = useState(true);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [showPassword, setShowPassword] = useState(false);

    // Email verification pending state
    const [verificationEmail, setVerificationEmail] = useState<string | null>(null);
    const [resending, setResending] = useState(false);
    const [resendSuccess, setResendSuccess] = useState(false);

    // Forgot password state
    const [showForgotPassword, setShowForgotPassword] = useState(false);
    const [resetEmail, setResetEmail] = useState('');
    const [resetNewPassword, setResetNewPassword] = useState('');
    const [showResetPassword, setShowResetPassword] = useState(false);
    const [resetLoading, setResetLoading] = useState(false);
    const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);

    const [formData, setFormData] = useState({
        name: '',
        email: '',
        password: ''
    });

    const strength = evaluatePasswordStrength(formData.password);

    const handleSuggestPassword = () => {
        const strong = generateStrongPassword(14);
        setFormData(prev => ({ ...prev, password: strong }));
        setShowPassword(true);
    };

    const handleResendVerification = async () => {
        if (!supabase || !verificationEmail || resending) return;
        setResending(true);
        setResendSuccess(false);
        setError(null);
        try {
            const { error: resendErr } = await supabase.auth.resend({
                type: 'signup',
                email: verificationEmail,
                options: { emailRedirectTo: window.location.origin },
            });
            if (resendErr) {
                setError(resendErr.message);
            } else {
                setResendSuccess(true);
            }
        } catch {
            setError('Failed to resend verification email.');
        } finally {
            setResending(false);
        }
    };

    const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!resetEmail.trim()) return;
        setResetLoading(true);
        setError(null);
        setResetSuccessMsg(null);

        try {
            if (isSupabaseConfigured && supabase) {
                const { error: resetErr } = await supabase.auth.resetPasswordForEmail(resetEmail.trim(), {
                    redirectTo: window.location.origin,
                });
                if (resetErr) {
                    setError(resetErr.message);
                } else {
                    setResetSuccessMsg(`Password reset link sent to ${resetEmail.trim()}. Check your inbox.`);
                }
            } else {
                const resetStrength = evaluatePasswordStrength(resetNewPassword);
                if (resetStrength.score < 4) {
                    setError('Please enter a strong new password (8+ chars with uppercase, lowercase, number & symbol).');
                    return;
                }
                const storedUsers = JSON.parse(localStorage.getItem('aqualens_users') || '[]');
                const idx = storedUsers.findIndex((u: any) => u.email === resetEmail.trim());
                if (idx === -1) {
                    setError('No account found with this email address.');
                } else {
                    storedUsers[idx].password = resetNewPassword;
                    localStorage.setItem('aqualens_users', JSON.stringify(storedUsers));
                    setResetSuccessMsg('Password updated successfully! You can now log in with your new password.');
                    setResetNewPassword('');
                }
            }
        } catch {
            setError('Could not process password reset. Please try again.');
        } finally {
            setResetLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        try {
            if (isLogin) {
                // Allow local seeded admin login even when Supabase is connected
                const storedUsers = JSON.parse(localStorage.getItem('aqualens_users') || '[]');
                const localAdmin = storedUsers.find(
                    (u: any) => u.email === formData.email && u.password === formData.password && u.role === 'admin'
                );
                if (localAdmin) {
                    localStorage.setItem('aqualens_logged_in', 'true');
                    localStorage.setItem('aqualens_current_user', JSON.stringify({
                        name: localAdmin.name,
                        email: localAdmin.email,
                        role: 'admin',
                    }));
                    onLogin({ name: localAdmin.name, email: localAdmin.email, role: 'admin' });
                    return;
                }

                if (isSupabaseConfigured && supabase) {
                    const { data, error: signInError } = await supabase.auth.signInWithPassword({
                        email: formData.email,
                        password: formData.password,
                    });

                    if (signInError) {
                        if (signInError.message.toLowerCase().includes('email not confirmed')) {
                            setVerificationEmail(formData.email);
                        } else {
                            setError(signInError.message);
                        }
                        return;
                    }

                    if (data.user) {
                        const profile = await syncSupabaseProfile(data.user);
                        localStorage.setItem('aqualens_logged_in', 'true');
                        localStorage.setItem('aqualens_current_user', JSON.stringify({
                            name: profile.name,
                            email: profile.email,
                            role: profile.role,
                        }));
                        onLogin({ name: profile.name, email: profile.email, role: profile.role });
                    }
                } else {
                    await new Promise(resolve => setTimeout(resolve, 600));
                    const user = storedUsers.find((u: any) => u.email === formData.email && u.password === formData.password);
                    if (user) {
                        localStorage.setItem('aqualens_logged_in', 'true');
                        localStorage.setItem('aqualens_current_user', JSON.stringify({
                            name: user.name,
                            email: user.email,
                            role: user.role || 'user',
                        }));
                        onLogin({ name: user.name, email: user.email, role: user.role || 'user' });
                    } else {
                        setError('Invalid email or password');
                    }
                }
            } else {
                if (!formData.name || !formData.email || !formData.password) {
                    setError('All fields are required');
                    return;
                }

                if (strength.score < 4) {
                    setError('Please choose a stronger password (at least 8 chars with uppercase, lowercase, number & symbol) or click "Suggest Strong Password".');
                    return;
                }

                if (isSupabaseConfigured && supabase) {
                    const { data, error: signUpError } = await supabase.auth.signUp({
                        email: formData.email,
                        password: formData.password,
                        options: {
                            data: { name: formData.name },
                            emailRedirectTo: window.location.origin,
                        },
                    });

                    if (signUpError) {
                        setError(signUpError.message);
                        return;
                    }

                    // Keep a local directory record for Admin Portal visibility
                    const storedUsers = JSON.parse(localStorage.getItem('aqualens_users') || '[]');
                    if (!storedUsers.some((u: any) => u.email === formData.email)) {
                        storedUsers.push({
                            id: data.user?.id || 'USER-' + Date.now().toString(36).toUpperCase(),
                            name: formData.name,
                            email: formData.email,
                            password: formData.password,
                            role: 'user',
                            joinedAt: new Date().toISOString(),
                            phone: '',
                            location: '',
                            bio: '',
                            totalScans: 0,
                        });
                        localStorage.setItem('aqualens_users', JSON.stringify(storedUsers));
                    }

                    if (data.user && !data.session) {
                        // Supabase requires email verification before creating a session
                        setVerificationEmail(formData.email);
                    } else if (data.session && data.user) {
                        const profile = await syncSupabaseProfile(data.user);
                        localStorage.setItem('aqualens_logged_in', 'true');
                        localStorage.setItem('aqualens_current_user', JSON.stringify({
                            name: profile.name,
                            email: profile.email,
                            role: profile.role,
                        }));
                        onLogin({ name: profile.name, email: profile.email, role: profile.role });
                    }
                } else {
                    await new Promise(resolve => setTimeout(resolve, 600));
                    const storedUsers = JSON.parse(localStorage.getItem('aqualens_users') || '[]');
                    if (storedUsers.some((u: any) => u.email === formData.email)) {
                        setError('Email already registered');
                    } else {
                        const newUser = {
                            id: 'USER-' + Date.now().toString(36).toUpperCase(),
                            name: formData.name,
                            email: formData.email,
                            password: formData.password,
                            role: 'user',
                            joinedAt: new Date().toISOString(),
                            phone: '',
                            location: '',
                            bio: '',
                            totalScans: 0,
                        };
                        storedUsers.push(newUser);
                        localStorage.setItem('aqualens_users', JSON.stringify(storedUsers));
                        localStorage.setItem('aqualens_logged_in', 'true');
                        localStorage.setItem('aqualens_current_user', JSON.stringify({
                            name: newUser.name,
                            email: newUser.email,
                            role: 'user',
                        }));
                        onLogin({ name: newUser.name, email: newUser.email, role: 'user' });
                    }
                }
            }
        } catch {
            setError('An error occurred. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    if (showForgotPassword) {
        const resetStrength = evaluatePasswordStrength(resetNewPassword);
        return (
            <div className="relative flex items-center justify-center w-full min-h-screen p-4 overflow-hidden bg-slate-950">
                <div className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] rounded-full bg-blue-600/10 blur-[100px] animate-pulse-ring"></div>
                <div className="absolute bottom-[-10%] right-[-10%] w-[500px] h-[500px] rounded-full bg-cyan-500/10 blur-[100px] animate-pulse-ring" style={{ animationDelay: '1s' }}></div>

                <div className="relative z-10 w-full max-w-md animate-fade-in">
                    <div className="glass-card rounded-[2.5rem] p-8 border border-white/10 shadow-2xl backdrop-blur-3xl bg-slate-900/40">
                        <div className="mb-6 text-center">
                            <div className="inline-flex p-4 mb-4 border rounded-3xl bg-cyan-500/15 border-cyan-500/30">
                                <KeyRound className="w-8 h-8 text-cyan-400" />
                            </div>
                            <h2 className="text-2xl font-black text-white">Forgot Password</h2>
                            <p className="mt-1 text-xs text-slate-400">
                                {isSupabaseConfigured
                                    ? 'Enter your email and we will send a password reset link.'
                                    : 'Enter your registered email and set a new strong password.'}
                            </p>
                        </div>

                        <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
                            <div className="space-y-2">
                                <label className="ml-1 text-xs font-bold tracking-widest uppercase text-slate-500">Email Address</label>
                                <div className="relative group">
                                    <Mail className="absolute w-5 h-5 transition-colors -translate-y-1/2 left-4 top-1/2 text-slate-500 group-focus-within:text-cyan-400" />
                                    <input
                                        type="email"
                                        required
                                        value={resetEmail}
                                        onChange={e => setResetEmail(e.target.value)}
                                        placeholder="name@example.com"
                                        className="w-full py-4 pl-12 pr-4 text-white transition-all border outline-none bg-slate-950/50 border-white/10 rounded-2xl placeholder-slate-600 focus:border-cyan-500/50 focus:ring-4 focus:ring-cyan-500/5"
                                    />
                                </div>
                            </div>

                            {!isSupabaseConfigured && (
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between ml-1">
                                        <label className="text-xs font-bold tracking-widest uppercase text-slate-500">New Password</label>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setResetNewPassword(generateStrongPassword(14));
                                                setShowResetPassword(true);
                                            }}
                                            className="flex items-center gap-1 text-[11px] font-bold text-cyan-400 hover:text-cyan-300"
                                        >
                                            <Sparkles className="w-3.5 h-3.5" />
                                            Suggest Strong
                                        </button>
                                    </div>
                                    <div className="relative group">
                                        <Lock className="absolute w-5 h-5 -translate-y-1/2 left-4 top-1/2 text-slate-500" />
                                        <input
                                            type={showResetPassword ? 'text' : 'password'}
                                            required
                                            value={resetNewPassword}
                                            onChange={e => setResetNewPassword(e.target.value)}
                                            placeholder="••••••••"
                                            className="w-full py-4 pl-12 pr-12 text-white border outline-none bg-slate-950/50 border-white/10 rounded-2xl placeholder-slate-600 focus:border-cyan-500/50"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowResetPassword(!showResetPassword)}
                                            className="absolute -translate-y-1/2 right-4 top-1/2 text-slate-500 hover:text-cyan-400"
                                        >
                                            {showResetPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                                        </button>
                                    </div>
                                    {resetNewPassword && (
                                        <div className="flex items-center justify-between px-1 text-xs">
                                            <span className="text-slate-400">Strength:</span>
                                            <span className={`font-bold ${resetStrength.textColor}`}>{resetStrength.label}</span>
                                        </div>
                                    )}
                                </div>
                            )}

                            {error && (
                                <div className="flex items-center gap-2 p-3 text-xs text-red-400 border rounded-xl bg-red-500/10 border-red-500/20">
                                    <AlertCircle className="w-4 h-4 shrink-0" />
                                    <p>{error}</p>
                                </div>
                            )}

                            {resetSuccessMsg && (
                                <div className="flex items-center gap-2 p-3 text-xs font-bold text-emerald-400 border rounded-xl bg-emerald-500/10 border-emerald-500/20">
                                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                                    <p>{resetSuccessMsg}</p>
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={resetLoading}
                                className="flex items-center justify-center w-full gap-2 py-4 text-sm font-bold text-white transition-all rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50"
                            >
                                {resetLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : (isSupabaseConfigured ? 'Send Reset Link' : 'Update Password')}
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    setShowForgotPassword(false);
                                    setError(null);
                                    setResetSuccessMsg(null);
                                }}
                                className="flex items-center justify-center w-full gap-2 py-3 text-sm font-bold transition-all border rounded-2xl bg-white/5 border-white/10 text-slate-300 hover:bg-white/10"
                            >
                                <ArrowLeft className="w-4 h-4" />
                                Back to Login
                            </button>
                        </form>
                    </div>
                </div>
            </div>
        );
    }

    if (verificationEmail) {
        return (
            <div className="relative flex items-center justify-center w-full min-h-screen p-4 overflow-hidden bg-slate-950">
                <div className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] rounded-full bg-blue-600/10 blur-[100px] animate-pulse-ring"></div>
                <div className="absolute bottom-[-10%] right-[-10%] w-[500px] h-[500px] rounded-full bg-cyan-500/10 blur-[100px] animate-pulse-ring" style={{ animationDelay: '1s' }}></div>

                <div className="relative z-10 w-full max-w-md animate-fade-in">
                    <div className="glass-card rounded-[2.5rem] p-8 border border-white/10 shadow-2xl backdrop-blur-3xl bg-slate-900/40 text-center">
                        <div className="inline-flex p-4 mb-5 border rounded-3xl bg-cyan-500/15 border-cyan-500/30">
                            <Mail className="w-10 h-10 text-cyan-400" />
                        </div>
                        <h2 className="mb-2 text-2xl font-black text-white">Verify Your Email</h2>
                        <p className="mb-4 text-sm leading-relaxed text-slate-300">
                            We sent a verification link via Supabase to:
                        </p>
                        <p className="px-4 py-2 mb-6 font-mono text-xs font-bold border rounded-xl text-cyan-300 bg-slate-950/60 border-white/10 break-all">
                            {verificationEmail}
                        </p>
                        <p className="mb-6 text-xs text-slate-400">
                            Click the link in your inbox (or spam folder) to verify your account, then sign in.
                        </p>

                        {resendSuccess && (
                            <div className="flex items-center justify-center gap-2 p-3 mb-4 text-xs font-bold text-emerald-400 border rounded-xl bg-emerald-500/10 border-emerald-500/20">
                                <CheckCircle2 className="w-4 h-4" /> Verification email resent!
                            </div>
                        )}

                        {error && (
                            <div className="flex items-center gap-2 p-3 mb-4 text-xs text-red-400 border rounded-xl bg-red-500/10 border-red-500/20">
                                <AlertCircle className="w-4 h-4 shrink-0" />
                                <p>{error}</p>
                            </div>
                        )}

                        <div className="space-y-3">
                            <button
                                type="button"
                                onClick={handleResendVerification}
                                disabled={resending}
                                className="flex items-center justify-center w-full gap-2 py-3.5 text-sm font-bold text-white transition-all rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50"
                            >
                                {resending ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                                Resend Verification Email
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setVerificationEmail(null);
                                    setIsLogin(true);
                                    setError(null);
                                    setResendSuccess(false);
                                }}
                                className="w-full py-3.5 text-sm font-bold transition-all border rounded-2xl bg-white/5 border-white/10 text-slate-300 hover:bg-white/10"
                            >
                                Back to Login
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="relative flex items-center justify-center w-full min-h-screen p-4 overflow-hidden bg-slate-950">
            {/* Animated Background Elements */}
            <div className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] rounded-full bg-blue-600/10 blur-[100px] animate-pulse-ring"></div>
            <div className="absolute bottom-[-10%] right-[-10%] w-[500px] h-[500px] rounded-full bg-cyan-500/10 blur-[100px] animate-pulse-ring" style={{ animationDelay: '1s' }}></div>

            <div className="relative z-10 w-full max-w-md animate-fade-in">
                {/* Logo Section */}
                <div className="mb-8 text-center">
                    <div className="inline-block p-4 mb-4 shadow-2xl rounded-3xl bg-gradient-to-tr from-cyan-500 to-blue-600 shadow-cyan-500/20 animate-float">
                        <Fish className="w-12 h-12 text-white" />
                    </div>
                    <h1 className="text-4xl font-black bg-clip-text text-transparent bg-gradient-to-r from-blue-100 via-cyan-100 to-white tracking-tight font-['Outfit']">
                        AquaLens
                    </h1>
                    <p className="mt-2 font-medium text-slate-400">Smart Marine Identification</p>
                </div>

                {/* Auth Card */}
                <div className="glass-card rounded-[2.5rem] p-8 border border-white/10 shadow-2xl backdrop-blur-3xl bg-slate-900/40">
                    <div className="flex gap-4 p-1 mb-8 border bg-slate-950/50 rounded-2xl border-white/5">
                        <button
                            onClick={() => { setIsLogin(true); setError(null); }}
                            className={`flex-1 py-3 px-4 rounded-xl font-bold transition-all ${isLogin ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-lg shadow-cyan-500/20' : 'text-slate-500 hover:text-slate-300'}`}
                        >
                            Login
                        </button>
                        <button
                            onClick={() => { setIsLogin(false); setError(null); }}
                            className={`flex-1 py-3 px-4 rounded-xl font-bold transition-all ${!isLogin ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-lg shadow-cyan-500/20' : 'text-slate-500 hover:text-slate-300'}`}
                        >
                            Register
                        </button>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-5">
                        {!isLogin && (
                            <div className="space-y-2">
                                <label className="ml-1 text-xs font-bold tracking-widest uppercase text-slate-500">Full Name</label>
                                <div className="relative group">
                                    <User className="absolute w-5 h-5 transition-colors -translate-y-1/2 left-4 top-1/2 text-slate-500 group-focus-within:text-cyan-400" />
                                    <input
                                        type="text"
                                        required
                                        value={formData.name}
                                        onChange={e => setFormData({ ...formData, name: e.target.value })}
                                        placeholder="Enter your name"
                                        className="w-full py-4 pl-12 pr-4 text-white transition-all border outline-none bg-slate-950/50 border-white/10 rounded-2xl placeholder-slate-600 focus:border-cyan-500/50 focus:ring-4 focus:ring-cyan-500/5"
                                    />
                                </div>
                            </div>
                        )}

                        <div className="space-y-2">
                            <label className="ml-1 text-xs font-bold tracking-widest uppercase text-slate-500">Email Address</label>
                            <div className="relative group">
                                <Mail className="absolute w-5 h-5 transition-colors -translate-y-1/2 left-4 top-1/2 text-slate-500 group-focus-within:text-cyan-400" />
                                <input
                                    type="email"
                                    required
                                    value={formData.email}
                                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                                    placeholder="name@example.com"
                                    className="w-full py-4 pl-12 pr-4 text-white transition-all border outline-none bg-slate-950/50 border-white/10 rounded-2xl placeholder-slate-600 focus:border-cyan-500/50 focus:ring-4 focus:ring-cyan-500/5"
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <div className="flex items-center justify-between ml-1">
                                <label className="text-xs font-bold tracking-widest uppercase text-slate-500">Password</label>
                                {isLogin ? (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowForgotPassword(true);
                                            setResetEmail(formData.email);
                                            setError(null);
                                            setResetSuccessMsg(null);
                                        }}
                                        className="text-[11px] font-bold text-cyan-400 hover:text-cyan-300 transition-colors"
                                    >
                                        Forgot Password?
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={handleSuggestPassword}
                                        className="flex items-center gap-1 text-[11px] font-bold text-cyan-400 hover:text-cyan-300 transition-colors"
                                    >
                                        <Sparkles className="w-3.5 h-3.5" />
                                        Suggest Strong Password
                                    </button>
                                )}
                            </div>
                            <div className="relative group">
                                <Lock className="absolute w-5 h-5 transition-colors -translate-y-1/2 left-4 top-1/2 text-slate-500 group-focus-within:text-cyan-400" />
                                <input
                                    type={showPassword ? "text" : "password"}
                                    required
                                    value={formData.password}
                                    onChange={e => setFormData({ ...formData, password: e.target.value })}
                                    placeholder="••••••••"
                                    className="w-full py-4 pl-12 pr-12 text-white transition-all border outline-none bg-slate-950/50 border-white/10 rounded-2xl placeholder-slate-600 focus:border-cyan-500/50 focus:ring-4 focus:ring-cyan-500/5"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute transition-colors -translate-y-1/2 right-4 top-1/2 text-slate-500 hover:text-cyan-400"
                                >
                                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                                </button>
                            </div>

                            {/* Password Strength Meter & Checklist (Register mode) */}
                            {!isLogin && formData.password && (
                                <div className="p-3 mt-2 space-y-2 border rounded-2xl bg-slate-950/50 border-white/5">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="font-semibold text-slate-400">Password Strength</span>
                                        <span className={`font-bold ${strength.textColor}`}>{strength.label}</span>
                                    </div>
                                    <div className="grid grid-cols-5 gap-1.5">
                                        {[1, 2, 3, 4, 5].map(level => (
                                            <div
                                                key={level}
                                                className={`h-1.5 rounded-full transition-all ${strength.score >= level ? strength.color : 'bg-slate-800'}`}
                                            />
                                        ))}
                                    </div>
                                    <div className="grid grid-cols-2 gap-1 pt-1 text-[10px]">
                                        {[
                                            { ok: strength.checks.length, text: '8+ characters' },
                                            { ok: strength.checks.upper, text: 'Uppercase (A-Z)' },
                                            { ok: strength.checks.lower, text: 'Lowercase (a-z)' },
                                            { ok: strength.checks.number, text: 'Number (0-9)' },
                                            { ok: strength.checks.special, text: 'Symbol (!@#$...)' },
                                        ].map((rule, idx) => (
                                            <span key={idx} className={`flex items-center gap-1 ${rule.ok ? 'text-emerald-400' : 'text-slate-500'}`}>
                                                <span>{rule.ok ? '✓' : '○'}</span> {rule.text}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        {error && (
                            <div className="flex items-center gap-2 p-4 text-sm text-red-400 border rounded-2xl bg-red-500/10 border-red-500/20 animate-shake">
                                <AlertCircle className="w-4 h-4 shrink-0" />
                                <p>{error}</p>
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-bold py-4 rounded-2xl transition-all shadow-xl shadow-cyan-500/20 active:scale-[0.98] flex items-center justify-center gap-3 disabled:opacity-50 group hover:shadow-cyan-500/40"
                        >
                            {loading ? (
                                <Loader2 className="w-6 h-6 animate-spin" />
                            ) : (
                                <>
                                    {isLogin ? 'Login Now' : 'Create Account'}
                                    <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1" />
                                </>
                            )}
                        </button>
                    </form>

                    <p className="mt-8 text-sm font-medium text-center text-slate-500">
                        {isLogin ? "Don't have an account?" : "Already have an account?"}{' '}
                        <button
                            onClick={() => { setIsLogin(!isLogin); setError(null); }}
                            className="font-bold underline transition-all text-cyan-400 hover:text-cyan-300 underline-offset-4 decoration-2 decoration-cyan-400/30 hover:decoration-cyan-400"
                        >
                            {isLogin ? 'Register New User' : 'Login Here'}
                        </button>
                    </p>
                </div>
            </div>
        </div>
    );
}
