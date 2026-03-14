/**
 * autoblank.js — from Shadow, adapted for Waves
 * Opens the proxy inside an about:blank or blob: popup,
 * then redirects the real tab to Google so the proxy
 * doesn't appear in browser history.
 *
 * Controlled by localStorage key: 'cloakLink'
 * Values: 'none' | 'about:blank' | 'blob:'
 */

const cloakLink = localStorage.getItem('cloakLink') || 'none';

if (cloakLink !== 'none') {
    autoblank(cloakLink);
}

function autoblank(mode) {
    // Don't run inside an iframe
    let inFrame;
    try { inFrame = window !== top; } catch { inFrame = true; }
    if (inFrame) return;

    // Firefox doesn't support this trick reliably
    if (navigator.userAgent.includes('Firefox')) return;

    const url    = location.href;
    const width  = window.innerWidth;
    const height = window.innerHeight;

    // Get decoy title/icon from settings
    const decoyName = localStorage.getItem('decoy') || 'default';
    const decoyPresets = {
        'google':           { title: 'Google',              icon: 'https://www.google.com/favicon.ico' },
        'google classroom': { title: 'Home - Classroom',    icon: 'https://www.gstatic.com/classroom/logo_square_rounded.svg' },
        'google docs':      { title: 'Google Docs',         icon: 'https://ssl.gstatic.com/docs/documents/images/kix-favicon-2023q4.ico' },
        'google drive':     { title: 'Google Drive',        icon: 'https://ssl.gstatic.com/images/branding/product/1x/drive_2020q4_32dp.png' },
        'youtube':          { title: 'YouTube',             icon: 'https://www.youtube.com/s/desktop/014dbbed/img/favicon_32x32.png' },
        'schoology':        { title: 'Home | Schoology',    icon: 'https://asset-cdn.schoology.com/sites/all/themes/schoology_theme/favicon.ico' },
        'wikipedia':        { title: 'Wikipedia',           icon: 'https://en.wikipedia.org/static/favicon/wikipedia.ico' },
        'canva':            { title: 'Home - Canva',        icon: 'https://static.canva.com/domain-assets/canva/static/images/favicon-1.ico' },
    };

    const preset = decoyPresets[decoyName];
    const title = preset?.title || localStorage.getItem('siteTitle') || 'Google';
    const icon  = preset?.icon  || localStorage.getItem('faviconURL') || 'https://www.google.com/favicon.ico';

    let popup;

    if (mode === 'about:blank') {
        popup = window.open('', '_blank', `width=${width},height=${height}`);
        if (!popup || popup.closed) {
            alert('Allow popups and redirects to hide this from your browser history.');
            return;
        }
        const doc = popup.document;
        doc.title = title;
        const link = doc.createElement('link');
        link.rel = 'icon'; link.href = icon;
        doc.head.appendChild(link);
        const iframe = doc.createElement('iframe');
        iframe.src = url;
        iframe.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:none;';
        doc.body.appendChild(iframe);

    } else if (mode === 'blob:') {
        const safeTitle = title.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
        const safeIcon  = icon.replace(/"/g,'&quot;');
        const html = `<html><head><title>${safeTitle}</title><link rel="icon" href="${safeIcon}"></head><body style="margin:0"><iframe style="position:fixed;inset:0;width:100%;height:100%;border:none" src="${url}"></iframe></body></html>`;
        const blob = new Blob([html], { type: 'text/html' });
        const blobUrl = URL.createObjectURL(blob);
        popup = window.open(blobUrl, '_blank');
        if (!popup || popup.closed) {
            alert('Allow popups and redirects to hide this from your browser history.');
            return;
        }
    }

    // Redirect the original tab away
    window.bypassPreventClosing = true;
    window.location.replace('https://classroom.google.com/');
}
