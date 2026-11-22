import { Router } from 'express';
import {
  findUserByEmail,
  findUserById,
  createUser,
  updateUserPassword,
  updateUserLastLogin,
  saveOtp,
  verifyAndConsumeOtp
} from '../services/store.js';
import {
  hashPassword,
  verifyPassword,
  generateNumericOtp,
  generateToken
} from '../utils/security.js';
import {
  sendEmail,
  buildOtpEmailHtml,
  buildLoginAlertEmailHtml
} from '../services/mailer.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

// ================= 1. SEND OTP CODE =================
// POST /api/auth/send-otp
router.post('/send-otp', async (req, res) => {
  try {
    const { email, purpose = 'login' } = req.body;

    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const existingUser = await findUserByEmail(cleanEmail);

    if (purpose === 'signup' && existingUser) {
      return res.status(400).json({
        success: false,
        message: 'An account with this email already exists. Please sign in instead.'
      });
    }

    if (purpose === 'login' && !existingUser) {
      return res.status(404).json({
        success: false,
        message: 'No account found with this email. Please sign up to create an account.'
      });
    }

    if (purpose === 'forgot_password' && !existingUser) {
      return res.status(404).json({
        success: false,
        message: 'No account found with this email. Please check the spelling or sign up.'
      });
    }

    // Generate secure 6-digit OTP
    const otpCode = generateNumericOtp(6);

    // Send formatted HTML email in background without blocking response
    const emailHtml = buildOtpEmailHtml({ otpCode, purpose, email: cleanEmail });
    let subject = 'Your AI-Browser Verification Code';
    if (purpose === 'signup') subject = 'Verify your new AI-Browser account';
    if (purpose === 'forgot_password') subject = 'Reset your AI-Browser password';

    sendEmail({
      to: cleanEmail,
      subject,
      html: emailHtml,
      text: `Your AI-Browser verification code is: ${otpCode}. It expires in 10 minutes.`
    }).catch(err => {
      console.warn('Background email dispatch warning:', err.message);
    });

    // Save OTP record concurrently
    await saveOtp({ email: cleanEmail, otp_code: otpCode, purpose, expires_in_minutes: 10 });

    res.json({
      success: true,
      message: `Verification code sent to ${cleanEmail}. Please check your inbox.`
    });
  } catch (err) {
    console.error('send-otp error:', err);
    res.status(500).json({ success: false, message: 'Failed to dispatch verification email. Please try again.' });
  }
});

// ================= 2. VERIFY OTP & SIGN IN / SIGN UP =================
// POST /api/auth/verify-otp
router.post('/verify-otp', async (req, res) => {
  try {
    const { email, otp_code, purpose = 'login', password = '' } = req.body;

    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'Valid email is required.' });
    }
    if (!otp_code || otp_code.trim().length !== 6) {
      return res.status(400).json({ success: false, message: 'Please enter the 6-digit verification code.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = otp_code.trim();

    // Verify OTP
    const verifyResult = await verifyAndConsumeOtp({ email: cleanEmail, otp_code: cleanCode, purpose });
    if (!verifyResult.valid) {
      return res.status(400).json({ success: false, message: verifyResult.message || 'Invalid code.' });
    }

    let user = await findUserByEmail(cleanEmail);

    if (purpose === 'signup') {
      if (user) {
        return res.status(400).json({ success: false, message: 'An account with this email already exists. Please log in.' });
      }
      if (!password || password.length < 6) {
        return res.status(400).json({ success: false, message: 'Password must be at least 6 characters long.' });
      }
      const passwordHash = hashPassword(password);
      user = await createUser({
        email: cleanEmail,
        password_hash: passwordHash,
        name: cleanEmail.split('@')[0]
      });
    } else {
      // login purpose
      if (!user) {
        return res.status(404).json({ success: false, message: 'User account not found.' });
      }
    }

    await updateUserLastLogin(user.id);

    // Send Login Security Alert Email on EVERY login
    const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'Local Network';
    const userAgent = req.headers['user-agent'] || 'AI-Browser Desktop';
    const alertHtml = buildLoginAlertEmailHtml({
      email: cleanEmail,
      time: new Date().toUTCString(),
      ip: Array.isArray(clientIp) ? clientIp[0] : clientIp,
      userAgent
    });

    sendEmail({
      to: cleanEmail,
      subject: 'Security Alert: New Sign-In to your AI-Browser account',
      html: alertHtml,
      text: `Your AI-Browser account was signed in at ${new Date().toISOString()} from ${userAgent}.`
    }).catch(err => console.warn('Failed to send login alert:', err.message));

    // Generate JWT token
    const token = generateToken({ id: user.id, email: user.email, name: user.name });

    res.json({
      success: true,
      message: 'Authentication successful.',
      token,
      user: { id: user.id, email: user.email, name: user.name }
    });
  } catch (err) {
    console.error('verify-otp error:', err);
    res.status(500).json({ success: false, message: err.message || 'Verification failed.' });
  }
});

// ================= 3. PASSWORD LOGIN =================
// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!isValidEmail(email) || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await findUserByEmail(cleanEmail);

    if (!user || !user.password_hash) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const isMatch = verifyPassword(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    await updateUserLastLogin(user.id);

    // Send Login Alert Email on EVERY login
    const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'Local Network';
    const userAgent = req.headers['user-agent'] || 'AI-Browser Desktop';
    const alertHtml = buildLoginAlertEmailHtml({
      email: cleanEmail,
      time: new Date().toUTCString(),
      ip: Array.isArray(clientIp) ? clientIp[0] : clientIp,
      userAgent
    });

    sendEmail({
      to: cleanEmail,
      subject: 'Security Alert: New Sign-In to your AI-Browser account',
      html: alertHtml,
      text: `Your AI-Browser account was signed in at ${new Date().toISOString()} from ${userAgent}.`
    }).catch(err => console.warn('Failed to send login alert:', err.message));

    const token = generateToken({ id: user.id, email: user.email, name: user.name });

    res.json({
      success: true,
      message: 'Sign in successful.',
      token,
      user: { id: user.id, email: user.email, name: user.name }
    });
  } catch (err) {
    console.error('login error:', err);
    res.status(500).json({ success: false, message: err.message || 'Login failed.' });
  }
});

// ================= 4. SIGN UP (MINIMAL DETAILS: EMAIL & PASSWORD) =================
// POST /api/auth/signup
router.post('/signup', async (req, res) => {
  try {
    const { email, password, name = '' } = req.body;

    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters long.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const existingUser = await findUserByEmail(cleanEmail);

    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'An account with this email already exists. Please log in.'
      });
    }

    const passwordHash = hashPassword(password);
    const user = await createUser({
      email: cleanEmail,
      password_hash: passwordHash,
      name: name.trim() || cleanEmail.split('@')[0]
    });

    // Send Welcome & Login Alert email
    const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'Local Network';
    const userAgent = req.headers['user-agent'] || 'AI-Browser Desktop';
    const alertHtml = buildLoginAlertEmailHtml({
      email: cleanEmail,
      time: new Date().toUTCString(),
      ip: Array.isArray(clientIp) ? clientIp[0] : clientIp,
      userAgent
    });

    sendEmail({
      to: cleanEmail,
      subject: 'Welcome to AI-Browser - Account Created',
      html: alertHtml,
      text: `Welcome to AI-Browser! Your account was registered at ${new Date().toISOString()}.`
    }).catch(err => console.warn('Failed to send welcome email:', err.message));

    const token = generateToken({ id: user.id, email: user.email, name: user.name });

    res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      token,
      user: { id: user.id, email: user.email, name: user.name }
    });
  } catch (err) {
    console.error('signup error:', err);
    res.status(500).json({ success: false, message: err.message || 'Signup failed.' });
  }
});

// ================= 5. FORGOT PASSWORD - REQUEST OTP =================
// POST /api/auth/forgot-password/request
router.post('/forgot-password/request', async (req, res) => {
  try {
    const { email } = req.body;
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const user = await findUserByEmail(cleanEmail);

    if (!user) {
      return res.status(404).json({ success: false, message: 'No account found with this email.' });
    }

    const otpCode = generateNumericOtp(6);
    const emailHtml = buildOtpEmailHtml({ otpCode, purpose: 'forgot_password', email: cleanEmail });

    // Send formatted HTML email in background without blocking response
    sendEmail({
      to: cleanEmail,
      subject: 'Reset your AI-Browser password',
      html: emailHtml,
      text: `Your password reset code is: ${otpCode}. Valid for 10 minutes.`
    }).catch(err => {
      console.warn('Background email dispatch warning:', err.message);
    });

    await saveOtp({ email: cleanEmail, otp_code: otpCode, purpose: 'forgot_password', expires_in_minutes: 10 });

    res.json({
      success: true,
      message: `Password reset code sent to ${cleanEmail}.`
    });
  } catch (err) {
    console.error('forgot-password/request error:', err);
    res.status(500).json({ success: false, message: 'Failed to send reset code.' });
  }
});

// ================= 6. FORGOT PASSWORD - RESET PASSWORD =================
// POST /api/auth/forgot-password/reset
router.post('/forgot-password/reset', async (req, res) => {
  try {
    const { email, otp_code, new_password } = req.body;

    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'Valid email is required.' });
    }
    if (!otp_code || otp_code.trim().length !== 6) {
      return res.status(400).json({ success: false, message: 'Please enter the 6-digit verification code.' });
    }
    if (!new_password || new_password.length < 6) {
      return res.status(400).json({ success: false, message: 'New password must be at least 6 characters long.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = otp_code.trim();

    const verifyResult = await verifyAndConsumeOtp({ email: cleanEmail, otp_code: cleanCode, purpose: 'forgot_password' });
    if (!verifyResult.valid) {
      return res.status(400).json({ success: false, message: verifyResult.message || 'Invalid or expired code.' });
    }

    const newHash = hashPassword(new_password);
    const updated = await updateUserPassword(cleanEmail, newHash);

    if (!updated) {
      return res.status(404).json({ success: false, message: 'Account not found.' });
    }

    res.json({
      success: true,
      message: 'Password reset successfully. You can now log in with your new password.'
    });
  } catch (err) {
    console.error('forgot-password/reset error:', err);
    res.status(500).json({ success: false, message: 'Failed to reset password.' });
  }
});

// ================= 7. GET CURRENT USER =================
// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await findUserById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    res.json({ success: true, user });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
