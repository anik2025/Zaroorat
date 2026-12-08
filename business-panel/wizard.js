// ─── Multi-Step Registration Wizard ──────────────────────────────────────────
let currentWizardStep = 1;
const totalWizardSteps = 9;
let categoriesMetaData = [];
let wizardFormData = {};

const wizardForm = document.getElementById('businessWizardForm');
const wizardPrevBtn = document.getElementById('wizardPrevBtn');
const wizardNextBtn = document.getElementById('wizardNextBtn');
const wizardSubmitBtn = document.getElementById('wizardSubmitBtn');
const wizardProgressFill = document.getElementById('wizardProgressFill');
const wizardStepsIndicator = document.getElementById('wizardStepsIndicator');
const wizardFormMessage = document.getElementById('wizardFormMessage');
const saveExitBtn = document.getElementById('saveExitBtn');

async function initWizard() {
  // Load categories meta from categories.json or fallback
  try {
    const res = await fetch('/database/categories.json');
    const data = await res.json();
    categoriesMetaData = data.categories || [];
  } catch (e) {
    categoriesMetaData = categoriesList.map(name => ({ name, subcategories: [], attributes: [] }));
  }

  const catSelect = document.getElementById('wizardCategorySelect');
  if (!catSelect) return;
  catSelect.innerHTML = '<option value="">— Select Category —</option>' + categoriesMetaData.map(c => `<option value="${esc(c.name)}">${c.icon || ''} ${esc(c.name)}</option>`).join('');

  catSelect.addEventListener('change', (e) => {
    const catName = e.target.value;
    const catObj = categoriesMetaData.find(c => c.name === catName);
    const subSelect = document.getElementById('wizardSubcategorySelect');
    subSelect.innerHTML = '<option value="">— Select Subcategory —</option>' + (catObj?.subcategories || []).map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('');

    // Render dynamic attributes for Step 4
    renderDynamicAttributes(catObj);
  });

  // Load locations into wizard state dropdowns
  const stateSelect = document.getElementById('wizardStateSelect');
  if (!stateSelect) return;
  stateSelect.innerHTML = '<option value="">— Select State —</option>' + (locations.regions || []).map(r => `<option value="${esc(r.name)}">${esc(r.name)}</option>`).join('');

  stateSelect.addEventListener('change', (e) => {
    const stateName = e.target.value;
    const reg = locations.regions.find(r => r.name === stateName);
    const citySelect = document.getElementById('wizardCitySelect');
    const areaSelect = document.getElementById('wizardAreaSelect');

    citySelect.innerHTML = '<option value="">— Select City —</option>' + (reg?.cities || []).map(c => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('');
    citySelect.disabled = !reg;
    areaSelect.innerHTML = '<option value="">— Select City First —</option>';
    areaSelect.disabled = true;
  });

  document.getElementById('wizardCitySelect').addEventListener('change', (e) => {
    const cityName = e.target.value;
    const stateName = stateSelect.value;
    const reg = locations.regions.find(r => r.name === stateName);
    const cityObj = reg?.cities?.find(c => c.name === cityName);
    const areaSelect = document.getElementById('wizardAreaSelect');

    areaSelect.innerHTML = '<option value="">— Select Area —</option>' + (cityObj?.areas || []).map(a => `<option value="${esc(a)}">${esc(a)}</option>`).join('');
    areaSelect.disabled = !cityObj || (cityObj.areas || []).length === 0;
  });

  // Try loading saved draft from backend
  await resumeWizardDraft();
  showWizardStep(currentWizardStep);
}

function renderDynamicAttributes(catObj) {
  const container = document.getElementById('dynamicAttributesContainer');
  if (!catObj || !catObj.attributes || catObj.attributes.length === 0) {
    container.innerHTML = `<p style="color:var(--bp-text-muted);">No specific attributes required for this category.</p>`;
    return;
  }
  container.innerHTML = catObj.attributes.map(attr => {
    if (attr.type === 'select') {
      return `
        <label class="input-label">${esc(attr.label)} ${attr.required ? '*' : ''}
          <select name="attr_${esc(attr.name)}" ${attr.required ? 'required' : ''} style="width:100%;padding:12px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);">
            <option value="">— Select —</option>
            ${(attr.options || []).map(opt => `<option value="${esc(opt)}">${esc(opt)}</option>`).join('')}
          </select>
        </label>`;
    } else if (attr.type === 'checkbox') {
      return `
        <label style="display:flex;align-items:center;gap:10px;font-weight:500;cursor:pointer;">
          <input type="checkbox" name="attr_${esc(attr.name)}" value="true" style="width:18px;height:18px;accent-color:var(--bp-primary);">
          <span>${esc(attr.label)}</span>
        </label>`;
    } else {
      return `
        <label class="input-label">${esc(attr.label)} ${attr.required ? '*' : ''}
          <input type="${attr.type === 'number' ? 'number' : 'text'}" name="attr_${esc(attr.name)}" ${attr.required ? 'required' : ''} placeholder="${esc(attr.placeholder || '')}" style="width:100%;padding:12px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);">
        </label>`;
    }
  }).join('');
}

function showWizardStep(step) {
  currentWizardStep = step;
  document.querySelectorAll('.wizard-step-content').forEach(el => {
    el.classList.toggle('active', Number(el.dataset.step) === step);
  });
  document.querySelectorAll('.wizard-step-chip').forEach(el => {
    const s = Number(el.dataset.step);
    el.classList.toggle('active', s === step);
    el.classList.toggle('completed', s < step);
  });
  wizardProgressFill.style.width = `${(step / totalWizardSteps) * 100}%`;

  wizardPrevBtn.style.visibility = step === 1 ? 'hidden' : 'visible';
  if (step === totalWizardSteps) {
    wizardNextBtn.hidden = true;
    wizardSubmitBtn.hidden = false;
    populateWizardPreview();
  } else {
    wizardNextBtn.hidden = false;
    wizardSubmitBtn.hidden = true;
  }
}

function populateWizardPreview() {
  const formData = new FormData(wizardForm);
  const previewCard = document.getElementById('wizardPreviewCard');
  const entries = Array.from(formData.entries());
  previewCard.innerHTML = entries.map(([k, v]) => `<div><b>${esc(k)}:</b> ${esc(v)}</div>`).join('');
}

async function saveWizardDraft() {
  if (!currentSessionToken) return;
  const formData = Object.fromEntries(new FormData(wizardForm).entries());
  try {
    await fetch(`${API}/owner/onboarding/draft`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentSessionToken}` },
      body: JSON.stringify({ draftStep: currentWizardStep, formData })
    });
  } catch (e) {}
}

async function resumeWizardDraft() {
  if (!currentSessionToken) return;
  try {
    const res = await fetch(`${API}/owner/onboarding/draft`, {
      credentials: 'include',
      headers: { Authorization: `Bearer ${currentSessionToken}` }
    });
    const data = await res.json();
    if (res.ok && data.draft && data.draft.formData) {
      const fd = data.draft.formData;
      for (const [k, v] of Object.entries(fd)) {
        const input = wizardForm.elements[k];
        if (input) {
          if (input.type === 'checkbox') input.checked = v === 'true';
          else input.value = v;
        }
      }
      if (fd.category) {
        const catObj = categoriesMetaData.find(c => c.name === fd.category);
        if (catObj) renderDynamicAttributes(catObj);
      }
      if (data.draft.draftStep) {
        currentWizardStep = Number(data.draft.draftStep);
      }
    }
  } catch (e) {}
}

wizardNextBtn.addEventListener('click', async () => {
  wizardFormMessage.textContent = '';
  // Validate current step fields
  const currentStepEl = document.querySelector(`.wizard-step-content[data-step="${currentWizardStep}"]`);
  const inputs = currentStepEl.querySelectorAll('input[required], select[required], textarea[required]');
  for (const input of inputs) {
    if (!input.value.trim()) {
      input.focus();
      wizardFormMessage.textContent = 'Please fill out all required fields in this step.';
      wizardFormMessage.className = 'form-message error';
      return;
    }
  }

  await saveWizardDraft();
  if (currentWizardStep < totalWizardSteps) {
    showWizardStep(currentWizardStep + 1);
  }
});

wizardPrevBtn.addEventListener('click', () => {
  if (currentWizardStep > 1) {
    showWizardStep(currentWizardStep - 1);
  }
});

saveExitBtn.addEventListener('click', async () => {
  await saveWizardDraft();
  alert('Onboarding progress saved successfully! You can resume later.');
  navDashboard.click();
});

const uploadKycBtn = document.getElementById('uploadKycBtn');
if (uploadKycBtn) {
  uploadKycBtn.addEventListener('click', async () => {
    const fileInput = document.getElementById('kycFileInput');
    const docType = document.getElementById('docTypeSelect').value;
    const statusEl = document.getElementById('kycUploadStatus');
    if (!fileInput || !fileInput.files[0]) {
      alert('Please select a document file first.');
      return;
    }
    const file = fileInput.files[0];
    const reader = new FileReader();
    reader.onload = async e => {
      const dataUri = e.target.result;
      try {
        const res = await fetch(`${API}/owner/upload-document?docType=${docType}`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentSessionToken}` },
          body: JSON.stringify({ data: dataUri, filename: file.name })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Upload failed');
        if (statusEl) statusEl.textContent = `✓ Uploaded successfully (${file.name})`;
      } catch (err) {
        alert('Upload error: ' + err.message);
      }
    };
    reader.readAsDataURL(file);
  });
}

wizardForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  wizardFormMessage.textContent = '';
  const consent = document.getElementById('wizardConsent');
  if (!consent?.checked) {
    wizardFormMessage.textContent = 'Please confirm that the information is accurate.';
    wizardFormMessage.className = 'form-message error';
    return;
  }

  const fd = new FormData(wizardForm);
  const splitList = value => String(value || '').split(',').map(item => item.trim()).filter(Boolean);

  const attributes = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith('attr_')) {
      attributes[k.replace('attr_', '')] = v;
    }
  }

  const payload = {
    name: String(fd.get('name') || '').trim(),
    category: String(fd.get('category') || '').trim(),
    subcategory: String(fd.get('subcategory') || '').trim(),
    ownerName: String(fd.get('ownerName') || '').trim(),
    phone: String(fd.get('phone') || '').trim(),
    whatsapp: String(fd.get('whatsapp') || '').trim(),
    state: String(fd.get('state') || '').trim(),
    city: String(fd.get('city') || '').trim(),
    area: String(fd.get('area') || '').trim(),
    address: String(fd.get('address') || '').trim(),
    description: String(fd.get('description') || '').trim(),
    pricing: String(fd.get('pricing') || '').trim(),
    operatingHours: { summary: String(fd.get('operatingHoursSummary') || '').trim() },
    products: splitList(fd.get('products')),
    images: splitList(fd.get('images')),
    attributes
  };

  wizardSubmitBtn.disabled = true;
  wizardSubmitBtn.textContent = 'Submitting...';

  try {
    const res = await fetch(`${API}/businesses`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentSessionToken}` },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Submission failed');

    // Clear draft on successful submission
    await fetch(`${API}/owner/onboarding/draft`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { Authorization: `Bearer ${currentSessionToken}` }
    });

    if (data.business?.id) localStorage.setItem('zaroorat_pending_claim_business_id', data.business.id);
    wizardForm.reset();
    alert('Business registration submitted successfully for review!');
    navDashboard.click();
  } catch (err) {
    wizardFormMessage.textContent = err.message;
    wizardFormMessage.className = 'form-message error';
  } finally {
    wizardSubmitBtn.disabled = false;
    wizardSubmitBtn.textContent = 'Submit for Approval 🚀';
  }
});

window.initWizard = initWizard;
initWizard();
