// Approved users are NOT listed in this file. They live in Vercel under
// Environment Variables, in one called APPROVED_USERS, separated by commas.
// After changing that list, redeploy the project so the change takes effect.

const ALLOWED_MODELS = ['claude-sonnet-5-6', 'claude-sonnet-5'];
const ALLOWED_EFFORT = ['low', 'medium', 'high'];
const MAX_TOKENS_LIMIT = 16000;

function getApprovedUsers() {
  return (process.env.APPROVED_USERS || '')
    .split(/[\s,;]+/)
    .map(function (e) { return e.replace(/['"]/g, '').toLowerCase(); })
    .filter(function (e) { return e.includes('@'); });
}

function fail(res, status, message) {
  return res.status(status).json({ error: { message: message } });
}

export default async function handler(req, res) {

  // Only allow POST requests
  if (req.method !== 'POST') {
    return fail(res, 405, 'Method not allowed');
  }

  const approvedUsers = getApprovedUsers();
  if (approvedUsers.length === 0) {
    return fail(res, 500, 'The access list has not been set up on the server.');
  }

  try {
    const body = req.body || {};
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const isApproved = approvedUsers.includes(email);

    // The access screen only needs a yes or no
    if (body.action === 'check-access') {
      return res.status(200).json({ approved: isApproved });
    }

    // Every analysis is checked again here, so the access screen cannot be skipped
    if (!isApproved) {
      return fail(res, 403, 'This email address does not have access to the tool.');
    }

    // Get the API key from Vercel environment variables (set in Vercel dashboard)
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return fail(res, 500, 'API key not configured on server.');
    }

    const { model, max_tokens, system, messages } = body;
    if (!ALLOWED_MODELS.includes(model)) {
      return fail(res, 400, 'That AI model is not enabled for this tool.');
    }

    const request = {
      model: model,
      max_tokens: Math.min(Number(max_tokens) || MAX_TOKENS_LIMIT, MAX_TOKENS_LIMIT),
      system: system,
      messages: messages
    };
    const effort = body.output_config && body.output_config.effort;
    if (ALLOWED_EFFORT.includes(effort)) {
      request.output_config = { effort: effort };
    }

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify(request)
    });

    const data = await response.json();
    return res.status(response.ok ? 200 : response.status).json(data);

  } catch (err) {
    return fail(res, 500, err.message || 'Unexpected server error.');
  }
}
