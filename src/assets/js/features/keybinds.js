/**
 * keybinds.js — combined Waves + Shadow keybinds
 *
 * Keybinds:
 *   Alt+W         → close active tab
 *   Alt+T         → new tab
 *   Alt+A         → toggle AI panel
 *   Alt+P / F12   → panic key (instant redirect)
 *   Escape        → close modals / AI panel
 */

// ── Panic key ─────────────────────────────────────────────────────────────────
function panic() {
    const panicUrl = localStorage.getItem('panicUrl') || 'https://classroom.google.com/';
    window.bypassPreventClosing = true;

    // If we're inside an iframe, tell the parent
    try {
        if (window !== top && top.location.origin === window.location.origin) {
            top.bypassPreventClosing = true;
            top.location.replace(panicUrl);
            return;
        }
    } catch {}

    window.location.replace(panicUrl);
}

// ── Keybind handler ───────────────────────────────────────────────────────────
document.addEventListener('keydown', (e) => {
    // Alt+P or F12 → panic
    if ((e.key === 'p' && e.altKey) || e.key === 'F12') {
        e.preventDefault();
        panic();
        return;
    }

    // Alt+A → toggle AI panel
    if (e.key === 'a' && e.altKey) {
        e.preventDefault();
        if (typeof window.toggleAIPanel === 'function') {
            window.toggleAIPanel();
        }
        return;
    }

    // Alt+W → close active tab
    if (e.key === 'w' && e.altKey) {
        e.preventDefault();
        if (typeof parent.closeTab === 'function') {
            parent.closeTab();
        }
        return;
    }

    // Alt+T → new tab
    if (e.key === 't' && e.altKey) {
        e.preventDefault();
        if (typeof parent.openNewTab === 'function') {
            parent.openNewTab();
        }
        return;
    }
});

// ── Expose panic globally so settings page can call it ───────────────────────
window.wavePanic = panic;
