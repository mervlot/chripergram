/**
 * Chirpergram OTP mail webhook (Google Apps Script)
 *
 * Sends mail via the Gmail API and immediately deletes the copy Gmail files
 * in Sent, so OTP codes do not pile up in your Sent / All Mail.
 *
 * Setup:
 *   1. Open the Apps Script project -> Services (+) -> Gmail API -> Add.
 *   2. Replace WEBHOOK_TOKEN with the same value as MAIL_WEBHOOK_TOKEN on Render.
 *   3. Deploy -> Manage deployments -> Edit -> New version -> Deploy
 *      (Execute as: Me, Who has access: Anyone).
 *   4. Authorize the new scopes when prompted.
 *
 * Note: Gmail has no "don't save to Sent" setting; this removes the Sent copy
 * right after delivery. Google still transmits/logs the message normally.
 */
const WEBHOOK_TOKEN = 'PUT_A_LONG_RANDOM_TOKEN_HERE';
const SENDER_EMAIL = Session.getActiveUser().getEmail();
const SENDER_NAME = 'Chirpergram';

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function cleanHeader_(value) {
  return String(value == null ? '' : value).replace(/[\r\n]+/g, ' ').trim();
}

function buildRawMessage_(body) {
  const to = cleanHeader_(body.to);
  const subject = cleanHeader_(body.subject);
  const text = String(body.text || '');
  const html = body.html ? String(body.html) : '';
  const boundary = 'chirpergram_' + Utilities.getUuid();

  const lines = [
    'From: ' + SENDER_NAME + ' <' + cleanHeader_(SENDER_EMAIL) + '>',
    'To: ' + to,
    'Subject: ' + subject,
    'MIME-Version: 1.0',
    'Content-Type: multipart/alternative; boundary="' + boundary + '"',
    '',
    '--' + boundary,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    text,
  ];

  if (html) {
    lines.push(
      '--' + boundary,
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: 8bit',
      '',
      html,
    );
  }
  lines.push('--' + boundary + '--');

  return Utilities.base64EncodeWebSafe(lines.join('\r\n'), Utilities.Charset.UTF_8);
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    if (body.token !== WEBHOOK_TOKEN) {
      return json_({ ok: false, error: 'Unauthorized' });
    }
    if (!body.to || !body.subject) {
      return json_({ ok: false, error: 'Missing to or subject' });
    }

    // Gmail API advanced service: body first, then path params.
    const sent = Gmail.Users.Messages.send({ raw: buildRawMessage_(body) }, 'me');

    // Gmail always files sent mail in Sent. Delete that copy permanently
    // (bypasses Trash) using the returned message ID.
    try {
      if (sent && sent.id) Gmail.Users.Messages.remove('me', sent.id);
    } catch (cleanupErr) {
      // Delivery succeeded; a failed Sent cleanup should not fail the OTP.
      console.warn('Sent-copy cleanup failed: ' + cleanupErr);
    }

    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}
