function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getStandaloneEventId() {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('event') || params.get('event_id');
    if (fromQuery && /^\d+$/.test(fromQuery)) return fromQuery;
    const fromPath = window.location.pathname.split('/').pop();
    return fromPath && /^\d+$/.test(fromPath) ? fromPath : '';
}

const eventId = getStandaloneEventId();

document.addEventListener('DOMContentLoaded', async () => {
    const resultsDiv = document.getElementById('search-results');
    if (resultsDiv) {
        resultsDiv.addEventListener('click', (event) => {
            const btn = event.target && typeof event.target.closest === 'function'
                ? event.target.closest('button[data-prereg-youth-id]')
                : null;
            if (!btn || btn.disabled) return;
            const youthId = Number(btn.getAttribute('data-prereg-youth-id'));
            if (!Number.isInteger(youthId) || youthId <= 0) return;
            btn.disabled = true;
            submitPreRegistration(youthId);
        });
    }

    if (!eventId) {
        document.getElementById('public-title').innerText = "Event Not Found";
        return;
    }

    try {
        const response = await fetch(`/api/events/${encodeURIComponent(eventId)}`);
        if (response.ok) {
            const event = await response.json();
            document.getElementById('public-title').innerText = event.prereg_title || event.name;
            document.getElementById('public-info').innerText = event.prereg_info || event.additional_info || '';
            
            const bannerUrl = event.prereg_banner_url || event.poster_url;
            if (bannerUrl) {
                const banner = document.getElementById('public-banner');
                banner.src = bannerUrl;
                banner.classList.remove('hidden');
            }
        } else {
            document.getElementById('public-title').innerText = "Event Not Found";
        }
    } catch (error) {
        console.error("Error loading event:", error);
    }
});

function showSearch() {
    document.getElementById('search-section').classList.remove('hidden');
    document.getElementById('new-user-section').classList.add('hidden');
    document.getElementById('search-results').innerHTML = ''; 
}

function showNewForm() {
    document.getElementById('new-user-section').classList.remove('hidden');
    document.getElementById('search-section').classList.add('hidden');
}

async function searchUser() {
    const query = document.getElementById('search-name').value.trim();
    const resultsDiv = document.getElementById('search-results');
    if (query.length < 3) {
        resultsDiv.innerHTML = '<p style="color:#666; text-align:center;">Type at least 3 letters of your name to search...</p>';
        return;
    }

    try {
        const response = await fetch(
            `/api/preregister/search?event_id=${encodeURIComponent(eventId)}&q=${encodeURIComponent(query)}`
        );
        if (!response.ok) {
            resultsDiv.innerHTML = '<p style="color:red; text-align:center;">Unable to search right now. Please try again.</p>';
            return;
        }
        const data = await response.json();
        const users = Array.isArray(data && data.results) ? data.results : [];
        resultsDiv.innerHTML = ''; 

        if (users.length === 0) {
            resultsDiv.innerHTML = '<p style="color:red; text-align:center;">No records found. Please register as new.</p>';
            return;
        }

        resultsDiv.innerHTML = users.map(user => {
            const memberId = Number(user.id);
            const safeName = escapeHtml(user.name || 'Unknown');
            const btnHtml = user.already_registered
                ? `<button type="button" class="btn" style="background:#95a5a6;" disabled>Already registered</button>`
                : `<button type="button" class="btn" style="background:#27ae60;" data-prereg-youth-id="${memberId}">Pre-register Now</button>`;
            return `
                <div class="search-result">
                    <span><strong>${safeName}</strong></span>
                    ${btnHtml}
                </div>
            `;
        }).join('');
    } catch (error) {
        console.error("Search error:", error);
        resultsDiv.innerHTML = '<p style="color:red; text-align:center;">Connection error. Please try again.</p>';
    }
}

async function submitPreRegistration(youthId, fallbackQrCode, fallbackName) {
    try {
        const response = await fetch('/api/preregister', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ youth_id: youthId, event_id: eventId })
        });

        const result = await response.json().catch(() => ({}));
        
        if (response.ok && result.success) {
            showSuccessScreen(result.qr_code || fallbackQrCode, result.name || fallbackName || 'Friend');
        } else {
            alert(result.error || 'Unable to complete pre-registration.');
        }
    } catch (error) {
        console.error("Registration error:", error);
        alert('An error occurred. Please try again.');
    }
}

async function registerNewUser() {
    const name = document.getElementById('new-name').value;
    const age = document.getElementById('new-age').value;
    const mobile = document.getElementById('new-mobile').value;

    if (!name || !age) return alert('Name and Age are required.');

    try {
        const userRes = await fetch('/api/youth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, age, mobile })
        });
        const newUser = await userRes.json();

        if (newUser.id) {
            await submitPreRegistration(newUser.id, newUser.qr_code, newUser.name);
        } else {
            alert(newUser.error || 'Failed to create registration.');
        }
    } catch (error) {
        console.error("Error creating user:", error);
    }
}

function showSuccessScreen(qrCodeString, youthName) {
    document.getElementById('divider').style.display = 'none';

    const regSection = document.getElementById('registration-section');
    const qrData = qrCodeString && qrCodeString !== 'null' ? String(qrCodeString) : `FOG-ID-${String(youthName || '')}`;
    const safeName = escapeHtml(youthName || 'Friend');
    const safeQrData = escapeHtml(qrData);

    regSection.innerHTML = `
        <div class="success-message">
            <h2>🎉 You are all set, ${safeName}!</h2>
            <p>Your pre-registration was successful. Please take a screenshot of your QR Pass below and present it at the entrance.</p>
            <div id="qrcode"></div>
            <p style="font-size: 12px; color: #888; margin-top: 10px;">ID: ${safeQrData}</p>
        </div>
    `;

    new QRCode(document.getElementById("qrcode"), {
        text: qrData,
        width: 200,
        height: 200,
        colorDark : "#000000",
        colorLight : "#ffffff",
        correctLevel : QRCode.CorrectLevel.H
    });
}
