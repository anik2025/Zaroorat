
// ─── Profile & KYC Management Controller ──────────────────────────────────────

async function loadProfileSection() {
  const bizId = selectedBusinessId;
  if (!bizId) {
    BPUI.renderEmptyState(profileSection.querySelector('.sheet-body'), {
      icon: '🏢',
      title: 'No business selected',
      description: 'Please select a business from the top menu to manage its profile.',
      actionText: 'Back to Dashboard',
      onAction: () => navDashboard.click()
    });
    return;
  }

  try {
    const [bizRes, compRes, branchesRes, kycRes] = await Promise.all([
      BPUI.apiFetch(`${API}/owner/businesses/${bizId}/profile`),
      BPUI.apiFetch(`${API}/owner/businesses/${bizId}/completion`),
      BPUI.apiFetch(`${API}/owner/businesses/${bizId}/branches`).catch(() => ({ branches: [] })),
      BPUI.apiFetch(`${API}/owner/businesses/${bizId}/kyc`).catch(() => ({ documents: [] }))
    ]);

    renderProfileUI(bizRes.business, compRes, branchesRes.branches || [], kycRes.documents || []);
  } catch (err) {
    if (window.BPUI) window.BPUI.showToast(err.message, 'error');
  }
}

function renderProfileUI(business, completion, branches, documents) {
  const scoreEl = document.getElementById('profileScoreValue');
  if (scoreEl) scoreEl.textContent = `${completion.completionScore}%`;

  // Populate general info
  document.getElementById('profileName').value = business.name || '';
  document.getElementById('profileCategory').value = business.category || '';
  document.getElementById('profilePhone').value = business.phone || '';
  document.getElementById('profileAddress').value = business.address || '';
  document.getElementById('profileWebsite').value = business.website || '';
  document.getElementById('profileInstagram').value = business.socialLinks?.instagram || '';
  document.getElementById('profileFacebook').value = business.socialLinks?.facebook || '';
  document.getElementById('profileLogoUrl').value = business.logoUrl || '';
  document.getElementById('profileCoverUrl').value = business.coverUrl || '';

  // Render branches
  const branchesListContainer = document.getElementById('branchesListContainer');
  if (branchesListContainer) {
    if (!branches.length) {
      branchesListContainer.innerHTML = `<p style="color:var(--bp-text-muted);font-size:var(--bp-text-sm);">No secondary branches registered yet.</p>`;
    } else {
      branchesListContainer.innerHTML = branches.map(b => `
        <div class="branch-card">
          <div>
            <h4 style="margin:0 0 4px;font-size:var(--bp-text-base);font-weight:600;">${esc(b.name)}</h4>
            <p style="margin:0;font-size:var(--bp-text-xs);color:var(--bp-text-muted);">${esc(b.address)}, ${esc(b.area)}, ${esc(b.city)} • 📞 +91 ${esc(b.phone)}</p>
          </div>
          <span class="badge badge-success">ACTIVE</span>
        </div>
      `).join('');
    }
  }

  // Render KYC documents
  const kycList = document.getElementById('profileKycList');
  if (kycList) {
    if (!documents.length) {
      kycList.innerHTML = `<p style="color:var(--bp-text-muted);font-size:var(--bp-text-sm);">No documents uploaded yet.</p>`;
    } else {
      kycList.innerHTML = documents.map(d => `
        <div class="kyc-doc-row">
          <div>
            <div style="font-weight:600;font-size:var(--bp-text-sm);">${esc(d.docType.toUpperCase())} — ${esc(d.fileName)}</div>
            <div style="font-size:var(--bp-text-xs);color:var(--bp-text-muted);">Uploaded on ${new Date(d.createdAt).toLocaleDateString()}</div>
          </div>
          <span class="kyc-badge ${d.status}">${d.status.replace('_', ' ')}</span>
        </div>
      `).join('');
    }
  }
}

// Tab Switching
document.addEventListener('DOMContentLoaded', () => {
  const tabBtns = document.querySelectorAll('.profile-tab-btn');
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      tabBtns.forEach(b => {
        b.classList.remove('active');
        b.style.borderBottomColor = 'transparent';
        b.style.fontWeight = '500';
        b.style.color = 'var(--bp-text-muted)';
      });
      btn.classList.add('active');
      btn.style.borderBottomColor = 'var(--bp-primary)';
      btn.style.fontWeight = '600';
      btn.style.color = 'var(--bp-text-main)';

      document.querySelectorAll('.profile-tab-pane').forEach(p => p.hidden = true);
      const tabName = btn.dataset.tab;
      const targetPane = document.getElementById(`profileTab${tabName.charAt(0).toUpperCase() + tabName.slice(1)}`);
      if (targetPane) targetPane.hidden = false;
    });
  });

  // General Profile Form Submit
  const profileGeneralForm = document.getElementById('profileGeneralForm');
  if (profileGeneralForm) {
    profileGeneralForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const bizId = selectedBusinessId;
      if (!bizId) return;
      const payload = {
        website: document.getElementById('profileWebsite').value.trim(),
        socialLinks: {
          instagram: document.getElementById('profileInstagram').value.trim(),
          facebook: document.getElementById('profileFacebook').value.trim()
        },
        logoUrl: document.getElementById('profileLogoUrl').value.trim(),
        coverUrl: document.getElementById('profileCoverUrl').value.trim()
      };
      try {
        await BPUI.apiFetch(`${API}/owner/businesses/${bizId}/profile`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (window.BPUI) window.BPUI.showToast('Profile updated successfully!', 'success');
        loadProfileSection();
      } catch (err) {
        if (window.BPUI) window.BPUI.showToast(err.message, 'error');
      }
    });
  }

  // Add Branch Modal toggle
  const openAddBranchModalBtn = document.getElementById('openAddBranchModalBtn');
  const addBranchModal = document.getElementById('addBranchModal');
  const cancelAddBranchBtn = document.getElementById('cancelAddBranchBtn');
  if (openAddBranchModalBtn && addBranchModal) {
    openAddBranchModalBtn.addEventListener('click', () => { addBranchModal.hidden = false; });
  }
  if (cancelAddBranchBtn && addBranchModal) {
    cancelAddBranchBtn.addEventListener('click', () => { addBranchModal.hidden = true; });
  }

  // New Branch Form Submit
  const newBranchForm = document.getElementById('newBranchForm');
  if (newBranchForm) {
    newBranchForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const bizId = selectedBusinessId;
      if (!bizId) return;
      const fd = new FormData(newBranchForm);
      const payload = {
        name: fd.get('branchName'),
        state: fd.get('branchState'),
        city: fd.get('branchCity'),
        area: fd.get('branchArea'),
        address: fd.get('branchAddress'),
        phone: fd.get('branchPhone')
      };
      try {
        await BPUI.apiFetch(`${API}/owner/businesses/${bizId}/branches`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (window.BPUI) window.BPUI.showToast('Branch outlet created successfully!', 'success');
        addBranchModal.hidden = true;
        newBranchForm.reset();
        loadProfileSection();
      } catch (err) {
        if (window.BPUI) window.BPUI.showToast(err.message, 'error');
      }
    });
  }

  // KYC Upload Form Submit
  const profileKycUploadForm = document.getElementById('profileKycUploadForm');
  if (profileKycUploadForm) {
    profileKycUploadForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fileInput = document.getElementById('profileKycFileInput');
      const docType = document.getElementById('profileKycDocType').value;
      if (!fileInput.files[0]) return;
      const file = fileInput.files[0];
      const reader = new FileReader();
      reader.onload = async event => {
        try {
          await BPUI.apiFetch(`${API}/owner/upload-document?docType=${docType}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ data: event.target.result, filename: file.name })
          });
          if (window.BPUI) window.BPUI.showToast('KYC document uploaded successfully!', 'success');
          profileKycUploadForm.reset();
          loadProfileSection();
        } catch (err) {
          if (window.BPUI) window.BPUI.showToast(err.message, 'error');
        }
      };
      reader.readAsDataURL(file);
    });
  }
});

// Wire up Profile Nav
navProfile.addEventListener('click', () => {
    [dashboardSection, registerSection, catalogSection, billingSection, inventorySection, appointmentsSection, crmSection].forEach(s => s.hidden = true);
    profileSection.hidden = false;
    document.querySelectorAll('.sidebar-item').forEach(i => i.classList.remove('active'));
    navProfile.classList.add('active');
    loadProfileSection();
});
