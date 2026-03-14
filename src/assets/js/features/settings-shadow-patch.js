/**
 * settings-shadow-patch.js
 *
 * Drop this AFTER features/settings.js in index.html.
 * It patches the Waves settings menu to add:
 *   - AI panel toggle button in the nav
 *   - Panic URL setting (in cloaking tab)
 *   - Autoblank / cloak-link options (already in Waves settings as cloakLink)
 *
 * Also adds the AI button to the sidebar/topbar nav if it exists.
 */

document.addEventListener('DOMContentLoaded', () => {

    // ── Add AI button to nav ──────────────────────────────────────────────────
    // Waves renders nav dynamically; we watch for it and inject the AI btn
    const injectAIButton = () => {
        // Try the notifications button area as a reference point
        const notifBtn = document.getElementById('notifications');
        if (!notifBtn) return false;

        if (document.getElementById('ai-nav-btn')) return true; // already injected

        const aiBtn = document.createElement('button');
        aiBtn.id = 'ai-nav-btn';
        aiBtn.title = 'waves ai (alt+a)';
        aiBtn.innerHTML = '<i class="fa-regular fa-sparkles"></i>';
        aiBtn.style.cssText = notifBtn.style.cssText; // copy base styles
        aiBtn.className = notifBtn.className.replace('active', ''); // copy class structure
        aiBtn.addEventListener('click', () => {
            if (typeof window.toggleAIPanel === 'function') window.toggleAIPanel();
        });

        notifBtn.parentNode.insertBefore(aiBtn, notifBtn);
        return true;
    };

    // Retry injection a few times since Waves builds the DOM after load
    let attempts = 0;
    const tryInject = () => {
        if (injectAIButton()) return;
        if (++attempts < 20) setTimeout(tryInject, 300);
    };
    tryInject();

    // ── Patch settings menu: add Shadow features tab ──────────────────────────
    // We hook into the settings initialization event
    const origInit = window.initializeSettingsMenu;
    window.initializeSettingsMenu = function () {
        if (origInit) origInit();

        // Wait a tick for the DOM to render
        setTimeout(patchSettingsMenu, 50);
    };

    function patchSettingsMenu() {
        const tabsContainer = document.querySelector('.settings-tabs');
        const contentWrapper = document.querySelector('.settings-content-wrapper');
        if (!tabsContainer || !contentWrapper) return;
        if (document.getElementById('shadow-tab')) return; // already patched

        // Add new tab button
        const shadowTabBtn = document.createElement('button');
        shadowTabBtn.className = 'tab-button';
        shadowTabBtn.id = 'shadow-tab';
        shadowTabBtn.innerHTML = '<i class="fa-regular fa-shield"></i> shadow';

        // Insert before the last "credits" tab
        const aboutTab = document.getElementById('about-tab');
        if (aboutTab) {
            tabsContainer.insertBefore(shadowTabBtn, aboutTab);
        } else {
            tabsContainer.appendChild(shadowTabBtn);
        }

        // Add tab content
        const panicUrl = localStorage.getItem('panicUrl') || 'https://classroom.google.com/';

        const content = document.createElement('div');
        content.id = 'shadow-content';
        content.className = 'tab-content';
        content.innerHTML = `
            <div class="settings-item">
                <label>ai chat</label>
                <p>open the built-in ai assistant panel.</p>
                <button class="waves-btn" id="open-ai-btn" style="margin-top:8px;">open ai panel</button>
            </div>
            <div class="settings-item">
                <label>panic key</label>
                <p>press <strong>alt+p</strong> or <strong>f12</strong> to instantly redirect to your panic url.</p>
                <input 
                    type="text" 
                    id="panic-url-input"
                    placeholder="https://classroom.google.com/"
                    value="${panicUrl}"
                    style="
                        background: var(--bg-surface-3);
                        border: 1px solid var(--border-faint);
                        color: var(--text-primary);
                        border-radius: 10px;
                        padding: 8px 10px;
                        font-size: 12px;
                        font-family: Lexend, sans-serif;
                        width: 100%;
                        margin-top: 8px;
                        outline: none;
                        box-sizing: border-box;
                    "
                />
                <button class="waves-btn" id="save-panic-url" style="margin-top:8px;">save</button>
            </div>
            <div class="settings-item">
                <label>eruda devtools</label>
                <p>inject eruda into the current proxied page for debugging.</p>
                <button class="waves-btn" id="eruda-inject-btn" style="margin-top:8px;">inject eruda</button>
            </div>
        `;
        contentWrapper.appendChild(content);

        // Wire up tab click
        shadowTabBtn.addEventListener('click', () => {
            document.querySelectorAll('.tab-button').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
            shadowTabBtn.classList.add('active');
            content.classList.add('active');
        });

        // Wire up AI open button
        document.getElementById('open-ai-btn')?.addEventListener('click', () => {
            if (typeof window.toggleAIPanel === 'function') window.toggleAIPanel();
            if (typeof window.toggleSettingsMenu === 'function') window.toggleSettingsMenu();
        });

        // Wire up panic URL save
        document.getElementById('save-panic-url')?.addEventListener('click', () => {
            const val = document.getElementById('panic-url-input')?.value.trim();
            if (val) {
                localStorage.setItem('panicUrl', val);
                if (typeof window.showToast === 'function') window.showToast('success', 'panic url saved!');
            }
        });

        // Wire up eruda inject
        document.getElementById('eruda-inject-btn')?.addEventListener('click', () => {
            // Call Waves' existing eruda toggle if available, else do it ourselves
            if (typeof window.WavesApp?.toggleEruda === 'function') {
                window.WavesApp.toggleEruda();
                return;
            }
            // Fallback: inject into active iframe
            const iframe = document.querySelector('iframe.active-iframe, iframe[data-active], .iframe iframe');
            if (iframe?.contentDocument) {
                const s = iframe.contentDocument.createElement('script');
                s.src = '//cdn.jsdelivr.net/npm/eruda';
                s.onload = () => { iframe.contentWindow.eruda?.init(); iframe.contentWindow.eruda?.show(); };
                iframe.contentDocument.head.appendChild(s);
            } else {
                if (typeof window.showToast === 'function') window.showToast('error', 'no active proxied page found');
            }
        });
    }
});
