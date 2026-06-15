const nodemailer = require('nodemailer');
const logger = require('../utils/logger');

let transporter = null;
let mockMode = false;

function getTransporter() {
  if (transporter) return transporter;

  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user) {
    logger.info('SMTP not configured — email service running in MOCK mode (emails logged to console)');
    mockMode = true;
    transporter = null;
    return null;
  }

  transporter = nodemailer.createTransport({
    host,
    port: parseInt(port, 10) || 587,
    secure: parseInt(port, 10) === 465,
    auth: { user, pass },
  });

  mockMode = false;
  logger.info(`Email transporter configured: ${host}:${port}`);
  return transporter;
}

function getFromAddress() {
  return process.env.SMTP_FROM || process.env.SMTP_USER || 'noreply@ai-guardrails.local';
}

// ---------- Core send ----------

async function sendEmail(to, subject, html) {
  const transport = getTransporter();

  if (mockMode) {
    logger.info('========== MOCK EMAIL ==========');
    logger.info(`TO:      ${to}`);
    logger.info(`FROM:    ${getFromAddress()}`);
    logger.info(`SUBJECT: ${subject}`);
    logger.info(`BODY:\n${html}`);
    logger.info('================================');
    return { mock: true, to, subject };
  }

  const info = await transport.sendMail({
    from: getFromAddress(),
    to,
    subject,
    html,
  });

  logger.info(`Email sent to ${to}: ${info.messageId}`);
  return { messageId: info.messageId, to, subject };
}

// ---------- Templates ----------

function welcomeTemplate(user) {
  return `
    <h1>Welcome to AI Guardrails Platform, ${user.name || 'there'}!</h1>
    <p>Your account has been created successfully.</p>
    <p>You can now start building and testing AI agents with guardrails.</p>
    <p>If you have any questions, reply to this email.</p>
    <p>— The AI Guardrails Team</p>
  `;
}

function guardrailAlertTemplate(user, agent, violation) {
  return `
    <h2>⚠️ Guardrail Alert</h2>
    <p>Hi ${user.name || 'there'},</p>
    <p>A guardrail violation was detected:</p>
    <table style="border-collapse:collapse;width:100%;max-width:600px">
      <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold">Agent</td><td style="padding:8px;border:1px solid #ddd">${agent.name || agent.id}</td></tr>
      <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold">Rule</td><td style="padding:8px;border:1px solid #ddd">${violation.ruleName || violation.ruleId || 'N/A'}</td></tr>
      <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold">Severity</td><td style="padding:8px;border:1px solid #ddd">${violation.severity || 'N/A'}</td></tr>
      <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold">Action</td><td style="padding:8px;border:1px solid #ddd">${violation.action || 'N/A'}</td></tr>
      <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold">Reason</td><td style="padding:8px;border:1px solid #ddd">${violation.reason || 'N/A'}</td></tr>
    </table>
    <p>Please review this violation in the dashboard.</p>
    <p>— AI Guardrails Platform</p>
  `;
}

function trustScoreChangeTemplate(user, agent, oldScore, newScore) {
  const direction = newScore > oldScore ? '📈 increased' : newScore < oldScore ? '📉 decreased' : '➡️ unchanged';
  return `
    <h2>Trust Score Change</h2>
    <p>Hi ${user.name || 'there'},</p>
    <p>The trust score for agent <strong>${agent.name || agent.id}</strong> has ${direction}.</p>
    <table style="border-collapse:collapse;width:100%;max-width:600px">
      <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold">Previous Score</td><td style="padding:8px;border:1px solid #ddd">${oldScore}</td></tr>
      <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold">New Score</td><td style="padding:8px;border:1px solid #ddd">${newScore}</td></tr>
      <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold">Change</td><td style="padding:8px;border:1px solid #ddd">${(newScore - oldScore).toFixed(2)}</td></tr>
    </table>
    <p>— AI Guardrails Platform</p>
  `;
}

function weeklyReportTemplate(user, stats) {
  return `
    <h2>📊 Weekly Report</h2>
    <p>Hi ${user.name || 'there'},</p>
    <p>Here is your weekly summary:</p>
    <table style="border-collapse:collapse;width:100%;max-width:600px">
      <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold">Total Agents</td><td style="padding:8px;border:1px solid #ddd">${stats.totalAgents || 0}</td></tr>
      <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold">Active Agents</td><td style="padding:8px;border:1px solid #ddd">${stats.activeAgents || 0}</td></tr>
      <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold">Total Executions</td><td style="padding:8px;border:1px solid #ddd">${stats.totalExecutions || 0}</td></tr>
      <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold">Guardrail Triggers</td><td style="padding:8px;border:1px solid #ddd">${stats.guardrailTriggers || 0}</td></tr>
      <tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold">Average Trust Score</td><td style="padding:8px;border:1px solid #ddd">${stats.avgTrustScore || 'N/A'}</td></tr>
    </table>
    <p>— AI Guardrails Platform</p>
  `;
}

// ---------- High-level helpers ----------

async function sendWelcomeEmail(user) {
  if (!user || !user.email) return null;
  return sendEmail(user.email, 'Welcome to AI Guardrails Platform', welcomeTemplate(user));
}

async function sendGuardrailAlert(user, agent, violation) {
  if (!user || !user.email) return null;
  return sendEmail(user.email, `⚠️ Guardrail Alert: ${agent.name || agent.id}`, guardrailAlertTemplate(user, agent, violation));
}

async function sendTrustScoreChange(user, agent, oldScore, newScore) {
  if (!user || !user.email) return null;
  return sendEmail(user.email, `Trust Score Change: ${agent.name || agent.id}`, trustScoreChangeTemplate(user, agent, oldScore, newScore));
}

async function sendWeeklyReport(user, stats) {
  if (!user || !user.email) return null;
  return sendEmail(user.email, 'Your Weekly AI Guardrails Report', weeklyReportTemplate(user, stats));
}

function isMockMode() {
  getTransporter(); // ensure mockMode is set
  return mockMode;
}

module.exports = {
  sendEmail,
  sendWelcomeEmail,
  sendGuardrailAlert,
  sendTrustScoreChange,
  sendWeeklyReport,
  isMockMode,
};
