/* Anonymous feedback form on the help page. Sends only the type, the message and the page address. */
(function () {
  'use strict';
  var form = document.getElementById('feedback-form'); if (!form) return;
  var API = 'https://viora-auth-website.onrender.com', note = document.getElementById('feedback-note'), btn = form.querySelector('button[type=submit]');
  function say(text, bad) { note.textContent = text; note.dataset.error = bad ? 'true' : 'false'; }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var message = form.elements.message.value.trim();
    if (message.length < 10) return say('Please write at least a sentence so we can act on it.', true);
    btn.disabled = true; say('Sending…', false);
    fetch(API + '/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: form.elements.kind.value, message: message, website: form.elements.website.value, page: location.href }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) throw new Error(d.error || 'Could not send your feedback.'); }); })
      .then(function () { form.reset(); say('Thank you — your feedback was sent.', false); })
      .catch(function (err) { say(err.message || 'Could not send your feedback.', true); })
      .then(function () { btn.disabled = false; });
  });
})();
