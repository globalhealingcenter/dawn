/*
 * Wholesale application form (GHG-203).
 * Same pattern as the Contact Us form (gh_dawn_form): fetch to a Zapier catch hook,
 * the applicant stays on the page. Sent as multipart form data so files can go too.
 */
(function () {
  const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
  const ALLOWED_EXT = /\.(pdf|jpe?g|png)$/i;

  function init(root) {
    if (root.dataset.ghwaReady) return;
    root.dataset.ghwaReady = '1';

    const gate = root.querySelector('[data-ghwa-gate]');
    const agree = root.querySelector('[data-ghwa-agree]');
    const start = root.querySelector('[data-ghwa-start]');
    const panel = root.querySelector('[data-ghwa-panel]');
    const form = root.querySelector('[data-ghwa-form]');
    const files = root.querySelector('[data-ghwa-files]');
    const submit = root.querySelector('[data-ghwa-submit]');
    const errorBox = root.querySelector('[data-ghwa-error]');
    const success = root.querySelector('[data-ghwa-success]');
    const started = root.querySelector('[data-ghwa-started]');
    const themeRole = root.querySelector('[data-ghwa-theme-role]');

    const maxFiles = parseInt(root.dataset.maxFiles, 10) || 3;
    const maxBytes = (parseInt(root.dataset.maxFileMb, 10) || 10) * 1024 * 1024;
    let startedAt = 0;

    placeInPage(root, gate, panel);

    // Lets the Zap tell draft-theme tests ("unpublished") from live ("main").
    if (themeRole) themeRole.value = (window.Shopify && Shopify.theme && Shopify.theme.role) || '';

    // Gate: button stays disabled until the box is checked.
    agree.addEventListener('change', () => {
      start.disabled = !agree.checked;
    });
    start.disabled = !agree.checked;

    start.addEventListener('click', () => {
      if (!agree.checked) return;
      panel.hidden = false;
      start.setAttribute('aria-expanded', 'true');
      if (!startedAt) {
        startedAt = Date.now();
        started.value = new Date(startedAt).toISOString();
      }
      panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const first = form.querySelector('input:not([type="hidden"]):not([tabindex="-1"]), select, textarea');
      if (first) first.focus({ preventScroll: true });
    });

    files.addEventListener('change', () => checkFiles());

    function checkFiles() {
      const list = Array.from(files.files || []);
      let msg = '';
      if (list.length > maxFiles) {
        msg = `Please attach up to ${maxFiles} files.`;
      } else {
        const badType = list.find((f) => !(ALLOWED_TYPES.includes(f.type) || ALLOWED_EXT.test(f.name)));
        const tooBig = list.find((f) => f.size > maxBytes);
        if (badType) msg = `"${badType.name}" is not a PDF, JPG or PNG file.`;
        else if (tooBig) msg = `"${tooBig.name}" is larger than ${maxBytes / 1024 / 1024} MB.`;
      }
      files.setCustomValidity(msg);
      return !msg;
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      errorBox.hidden = true;
      checkFiles();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }
      send();
    });

    function send() {
      const data = new FormData(form);
      // Send each file under its own key (attachment_1, attachment_2, ...) so the Zap
      // can map them one by one.
      data.delete('attachments');
      Array.from(files.files || []).forEach((f, i) => data.append(`attachment_${i + 1}`, f, f.name));
      // Time-to-submit check: the Zap drops submissions faster than its minimum.
      data.set('seconds_to_submit', startedAt ? String(Math.round((Date.now() - startedAt) / 1000)) : '0');

      const action = form.getAttribute('action');
      if (!action || !/^https?:\/\//.test(action)) {
        console.error('Wholesale application: webhook URL is not set in the section settings.');
        errorBox.hidden = false;
        return;
      }

      const label = submit.textContent;
      submit.disabled = true;
      submit.textContent = 'Submitting…';

      fetch(action, { method: 'POST', body: data })
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          form.hidden = true;
          success.hidden = false;
          success.focus({ preventScroll: true });
          success.scrollIntoView({ behavior: 'smooth', block: 'center' });
        })
        .catch((err) => {
          console.error('Wholesale application failed:', err);
          errorBox.hidden = false;
          submit.disabled = false;
          submit.textContent = label;
        });
    }
  }

  // Put the checkbox + button inside the criteria box, the form right below it,
  // and hide the old checkbox / Zendesk link that live in the page content.
  function placeInPage(root, gate, panel) {
    const selector = root.dataset.insertAfter;
    if (!selector || root.hasAttribute('data-design-mode')) return;
    let target = null;
    try {
      target = document.querySelector(selector);
    } catch (e) {
      return;
    }
    if (!target || root.contains(target)) return;

    const oldBox = target.querySelector('#wholesale-agreements-checkbox');
    if (oldBox && oldBox.closest('label')) oldBox.closest('label').parentElement.hidden = true;
    target.querySelectorAll('.go-to-wholesale-application').forEach((el) => (el.hidden = true));

    target.appendChild(gate);
    target.insertAdjacentElement('afterend', panel);
    panel.classList.add('ghwa-panel--moved');
  }

  function boot() {
    document.querySelectorAll('[data-ghwa]').forEach(init);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  document.addEventListener('shopify:section:load', boot);
})();
