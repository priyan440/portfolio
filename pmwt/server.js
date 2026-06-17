const express = require('express');
const nodemailer = require('nodemailer');
const cors = require('cors');
const dotenv = require('dotenv');
const rateLimit = require('express-rate-limit');

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Enable CORS (Cross-Origin Resource Sharing)
// Allow local files (null origin / file://) and typical frontend servers
app.use(cors({
  origin: '*'
}));

app.use(express.json());

// -------------------------------------------------------------
// SPAM PROTECTION: RATE LIMITER
// Limit contact requests to 5 per hour per IP address
// -------------------------------------------------------------
const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour window
  max: 5, // Limit each IP to 5 requests per windowMs
  message: {
    status: 'error',
    message: 'Too many contact submissions from this IP. Please try again after an hour.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// -------------------------------------------------------------
// POST ROUTE: /api/contact
// -------------------------------------------------------------
app.post('/api/contact', contactLimiter, async (req, res) => {
  const { name, email, subject, message, website_honey } = req.body;

  // 1. Honeypot check: If the hidden honeypot field is filled out, we assume it's a spambot.
  // We return a fake 200 Success status to trick the bot without sending any emails.
  if (website_honey && website_honey.trim() !== '') {
    console.log('[SPAM FILTER] Honeypot field triggered. Silently ignoring submission.');
    return res.status(200).json({
      status: 'success',
      message: 'Your message has been sent successfully. I will get back to you soon.'
    });
  }

  // 2. Server-side validation
  if (!name || name.trim() === '') {
    return res.status(400).json({ status: 'error', message: 'Name is required.' });
  }
  if (!email || email.trim() === '') {
    return res.status(400).json({ status: 'error', message: 'Email address is required.' });
  }
  if (!subject || subject.trim() === '') {
    return res.status(400).json({ status: 'error', message: 'Subject is required.' });
  }
  if (!message || message.trim() === '') {
    return res.status(400).json({ status: 'error', message: 'Message content is required.' });
  }

  // Basic email regex validator
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({ status: 'error', message: 'Please provide a valid email address.' });
  }

  // 3. Configure Nodemailer Transporter (Gmail)
  // Ensure GMAIL_USER and GMAIL_PASS are set in .env
  if (!process.env.GMAIL_USER || !process.env.GMAIL_PASS) {
    console.error('[SERVER ERROR] SMTP credentials not set in .env file.');
    return res.status(500).json({
      status: 'error',
      message: 'Server configuration error. Credentials not configured.'
    });
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_PASS // Must be a Google App Password
    }
  });

  // 4. Construct Email Bodies

  // Email to Portfolio Owner (Shanmugapriyan P)
  const ownerMailOptions = {
    from: `"Portfolio Contact Form" <${process.env.GMAIL_USER}>`,
    to: 'priyankvp210@gmail.com', // Your Gmail address
    replyTo: email, // Reply directly to the sender
    subject: `[Portfolio Inquiry] ${subject}`,
    text: `You have received a new message from your portfolio contact form:\n\n` +
          `Name: ${name}\n` +
          `Email: ${email}\n` +
          `Subject: ${subject}\n\n` +
          `Message:\n${message}\n\n` +
          `----------------------------------------\n` +
          `Sender IP: ${req.ip}\n` +
          `Timestamp: ${new Date().toLocaleString()}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e4e4e7; border-radius: 8px; background-color: #ffffff;">
        <h2 style="color: #FF6B6B; border-bottom: 2px solid #FF6B6B; padding-bottom: 10px; margin-top: 0;">New Portfolio Message</h2>
        <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
          <tr>
            <td style="padding: 8px 0; font-weight: bold; width: 120px; color: #71717a;">Name:</td>
            <td style="padding: 8px 0; color: #18181b;">${name}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; font-weight: bold; color: #71717a;">Email:</td>
            <td style="padding: 8px 0; color: #18181b;"><a href="mailto:${email}" style="color: #FF6B6B; text-decoration: none;">${email}</a></td>
          </tr>
          <tr>
            <td style="padding: 8px 0; font-weight: bold; color: #71717a;">Subject:</td>
            <td style="padding: 8px 0; color: #18181b; font-weight: bold;">${subject}</td>
          </tr>
        </table>
        <div style="background-color: #f4f4f5; padding: 15px; border-radius: 6px; border-left: 4px solid #FFD6A5; margin-bottom: 20px;">
          <h4 style="margin: 0 0 10px 0; color: #27272a;">Message:</h4>
          <p style="margin: 0; color: #27272a; white-space: pre-wrap; line-height: 1.5;">${message}</p>
        </div>
        <hr style="border: 0; border-top: 1px solid #e4e4e7; margin: 20px 0;" />
        <span style="font-size: 0.8rem; color: #a1a1aa; display: block; text-align: center;">Submitted on: ${new Date().toLocaleString()} from IP ${req.ip}</span>
      </div>
    `
  };

  // Auto-Acknowledgment Email to Visitor
  const visitorMailOptions = {
    from: `"Shanmugapriyan P" <${process.env.GMAIL_USER}>`,
    to: email, // Sends to visitor's email
    subject: `Thank you for reaching out! | Shanmugapriyan P`,
    text: `Hi ${name},\n\n` +
          `Thank you for contacting me through my portfolio website. I have received your message regarding "${subject}" and will review it as soon as possible.\n\n` +
          `Here is a copy of your message details:\n` +
          `Subject: ${subject}\n` +
          `Message: ${message}\n\n` +
          `Best regards,\n` +
          `Shanmugapriyan P\n` +
          `Aspiring Software Developer\n` +
          `Email: priyankvp210@gmail.com`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 25px; border-radius: 12px; background-color: #18181B; color: #F4F4F5; border: 1px solid rgba(255, 107, 107, 0.15);">
        <div style="text-align: center; margin-bottom: 25px;">
          <h2 style="color: #FF6B6B; font-size: 1.8rem; margin: 0 0 5px 0;">Shanmugapriyan P</h2>
          <span style="color: #FFD6A5; font-size: 0.95rem; text-transform: uppercase; letter-spacing: 0.1em;">Aspiring Software Developer</span>
        </div>
        <div style="background-color: #27272A; padding: 20px; border-radius: 8px; border-top: 3px solid #FF6B6B; margin-bottom: 25px;">
          <p style="margin-top: 0; font-size: 1.05rem; line-height: 1.5;">Hi <strong>${name}</strong>,</p>
          <p style="line-height: 1.5;">Thank you for getting in touch! I have successfully received your inquiry regarding "<strong>${subject}</strong>".</p>
          <p style="line-height: 1.5;">I am reviewing your message and will get back to you shortly at this address (<span style="color: #FFD6A5;">${email}</span>).</p>
        </div>
        <div style="background-color: rgba(255, 255, 255, 0.02); border: 1px solid rgba(255, 255, 255, 0.05); padding: 15px; border-radius: 6px; margin-bottom: 25px;">
          <h4 style="margin: 0 0 8px 0; color: #FFD6A5; font-size: 0.9rem; text-transform: uppercase;">Message Copy</h4>
          <p style="margin: 0; color: #A1A1AA; font-size: 0.95rem; font-style: italic; white-space: pre-wrap;">"${message}"</p>
        </div>
        <p style="font-size: 0.95rem; margin-bottom: 0;">Best regards,</p>
        <p style="font-size: 1rem; font-weight: bold; color: #FF6B6B; margin-top: 5px; margin-bottom: 20px;">Shanmugapriyan P</p>
        <div style="border-top: 1px solid rgba(255, 255, 255, 0.05); padding-top: 15px; text-align: center; font-size: 0.8rem; color: #71717A;">
          This is an automated receipt confirming submission to <a href="https://github.com/priyan440" style="color: #FFD6A5; text-decoration: none;">github.com/priyan440</a>.
        </div>
      </div>
    `
  };

  // 5. Send Emails in Parallel
  try {
    await Promise.all([
      transporter.sendMail(ownerMailOptions),
      transporter.sendMail(visitorMailOptions)
    ]);
    
    console.log(`[SUCCESS] Contact email sent and acknowledged for visitor: ${email}`);
    
    return res.status(200).json({
      status: 'success',
      message: 'Your message has been sent successfully. I will get back to you soon.'
    });
  } catch (error) {
    console.error('[SMTP ERROR] Nodemailer failed to send email:', error);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to send message. Please try again later or email directly.'
    });
  }
});

// Start the server
app.listen(PORT, () => {
  console.log(`[SERVER RUNNING] Contact backend active on port ${PORT}`);
});
