import { marked } from "https://cdn.jsdelivr.net/npm/marked/lib/marked.esm.js";

// ── DOM refs ──────────────────────────────────────────────────────────────────
const panel         = document.getElementById('ai-panel');
const closeBtn      = document.getElementById('close-ai-panel');
const newChatBtn    = document.getElementById('new-chat-btn');
const screenShareBtn = document.getElementById('screen-share-btn');
const screenStatus  = document.getElementById('screen-share-status');
const chatList      = document.getElementById('chat-list');
const messagesEl    = document.getElementById('ai-messages');
const modelSelector = document.getElementById('model-selector');
const textarea      = panel.querySelector('.input-container textarea');
const sendBtn       = panel.querySelector('.send-btn');

// ── Constants ─────────────────────────────────────────────────────────────────
const USER          = 'user';
const ASSISTANT     = 'assistant';
const STORAGE_KEY   = 'waves-ai-sessions-v1';
const CONTEXT_LIMIT = 12;

// ── State ─────────────────────────────────────────────────────────────────────
let csrfToken       = null;
let sessions        = [];
let activeSessionId = null;
let screenStream    = null;
let screenVideoTrack = null;
let captureVideo    = null;

// ── Session helpers ───────────────────────────────────────────────────────────
function createId() {
    if (typeof crypto?.randomUUID === 'function') return crypto.randomUUID();
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function createSession(title = 'new chat') {
    return { id: createId(), title, messages: [], updatedAt: Date.now() };
}

function loadSessions() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.filter(s => s && typeof s.id === 'string' && Array.isArray(s.messages));
    } catch { return []; }
}

function persistSessions() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
}

function getActiveSession() {
    return sessions.find(s => s.id === activeSessionId) || null;
}

function getSessionById(id) {
    return sessions.find(s => s.id === id) || null;
}

function getNewestSessionId() {
    if (!sessions.length) return null;
    return [...sessions].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0].id;
}

function compactTitle(input) {
    const text = String(input || '').replace(/\s+/g, ' ').trim();
    if (!text) return 'new chat';
    return text.length <= 26 ? text : `${text.slice(0, 26)}...`;
}

function formatDate(v) {
    try {
        return new Date(v).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    } catch { return ''; }
}

// ── Render ────────────────────────────────────────────────────────────────────
function renderChatList() {
    chatList.innerHTML = '';
    const sorted = [...sessions].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    for (const session of sorted) {
        const item = document.createElement('div');
        item.className = 'chat-item' + (session.id === activeSessionId ? ' active' : '');

        const top = document.createElement('div');
        top.className = 'chat-item-top';

        const title = document.createElement('p');
        title.className = 'chat-item-title';
        title.textContent = compactTitle(session.title);

        const del = document.createElement('button');
        del.className = 'chat-item-delete';
        del.textContent = '×';
        del.addEventListener('click', e => { e.stopPropagation(); deleteSession(session.id); });

        top.appendChild(title);
        top.appendChild(del);

        const meta = document.createElement('div');
        meta.className = 'chat-item-meta';
        meta.textContent = `${session.messages.length} msgs`;

        item.appendChild(top);
        item.appendChild(meta);
        item.addEventListener('click', () => switchSession(session.id));
        chatList.appendChild(item);
    }
}

function renderMessages() {
    const session = getActiveSession();
    messagesEl.innerHTML = '';
    if (!session || session.messages.length === 0) {
        addMsg('**hello! how can i help you today?**', ASSISTANT);
        return;
    }
    session.messages.forEach(m => addMsg(m.content, m.role));
}

function touchSession(session) {
    session.updatedAt = Date.now();
    persistSessions();
    renderChatList();
}

function switchSession(id) {
    if (!sessions.some(s => s.id === id)) return;
    activeSessionId = id;
    renderChatList();
    renderMessages();
}

function createAndSwitchSession() {
    const s = createSession();
    sessions.push(s);
    activeSessionId = s.id;
    persistSessions();
    renderChatList();
    renderMessages();
}

function deleteSession(id) {
    sessions = sessions.filter(s => s.id !== id);
    if (!sessions.length) { createAndSwitchSession(); return; }
    if (activeSessionId === id) activeSessionId = getNewestSessionId();
    persistSessions();
    renderChatList();
    renderMessages();
}

function addMsg(content, role, isLoading = false) {
    const el = document.createElement('div');
    el.classList.add('message', role);
    if (isLoading) {
        el.classList.add('loading');
        el.innerHTML = `<div class="spinner"></div>${content}`;
    } else {
        el.innerHTML = marked(content);
    }
    messagesEl.appendChild(el);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    setTimeout(() => el.classList.add('show'), 10);
    return el;
}

function addMessageToSession(role, content, sessionId = activeSessionId) {
    const session = getSessionById(sessionId);
    if (!session) return;
    session.messages.push({ role, content, createdAt: Date.now() });
    if (role === USER && session.messages.filter(m => m.role === USER).length === 1) {
        session.title = compactTitle(content);
    }
    touchSession(session);
}

// ── Screen share ──────────────────────────────────────────────────────────────
function ensureCaptureVideo() {
    if (captureVideo) return captureVideo;
    captureVideo = document.createElement('video');
    captureVideo.muted = true;
    captureVideo.autoplay = true;
    captureVideo.playsInline = true;
    return captureVideo;
}

function stopScreenShare() {
    if (screenStream) screenStream.getTracks().forEach(t => t.stop());
    screenStream = null;
    screenVideoTrack = null;
    if (captureVideo) captureVideo.srcObject = null;
    updateShareUI();
}

async function startScreenShare() {
    if (screenStream) return true;
    try {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: { cursor: 'always' }, audio: false });
        const track = stream.getVideoTracks()[0];
        if (!track) throw new Error('no video track');
        track.addEventListener('ended', stopScreenShare);
        const video = ensureCaptureVideo();
        video.srcObject = stream;
        await video.play().catch(() => {});
        screenStream = stream;
        screenVideoTrack = track;
        updateShareUI();
        return true;
    } catch (err) {
        addMsg(`screen share error: ${err.message}`, ASSISTANT);
        stopScreenShare();
        return false;
    }
}

function updateShareUI() {
    const sharing = Boolean(screenStream);
    screenShareBtn.querySelector('i').className = sharing ? 'fa-solid fa-display-slash' : 'fa-regular fa-display';
    screenShareBtn.classList.toggle('active', sharing);
    screenStatus.textContent = sharing ? 'sharing' : '';
}

async function captureScreenFrame() {
    if (!screenStream) throw new Error('screen sharing is not active');
    const video = ensureCaptureVideo();
    if (!video.videoWidth || !video.videoHeight) {
        await new Promise((resolve, reject) => {
            const t = setTimeout(() => reject(new Error('timed out waiting for frame')), 1200);
            video.addEventListener('loadeddata', () => { clearTimeout(t); resolve(); }, { once: true });
        });
    }
    const maxWidth = 1280;
    const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
    const w = Math.max(1, Math.round(video.videoWidth * scale));
    const h = Math.max(1, Math.round(video.videoHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    canvas.getContext('2d').drawImage(video, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.82);
}

// ── API ───────────────────────────────────────────────────────────────────────
async function fetchCsrfToken() {
    try {
        const r = await fetch('/csrf-token', { credentials: 'include' });
        const d = await r.json();
        return d.csrfToken;
    } catch { return null; }
}

async function requestAI(messages, model) {
    const r = await fetch('/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken },
        credentials: 'include',
        body: JSON.stringify({ messages, model }),
    });
    const d = await r.json();
    return d.error ? `error: ${d.error}` : d.message || String(d);
}

// ── Send message ──────────────────────────────────────────────────────────────
async function sendMsg() {
    const message = textarea.value.trim();
    if (!message) return;
    const sessionId = activeSessionId;
    if (!sessionId) return;

    addMessageToSession(USER, message, sessionId);
    addMsg(message, USER);
    textarea.value = '';
    textarea.style.height = '';

    // Build outbound messages, attach screenshot if sharing
    let outbound = getSessionById(sessionId)?.messages.slice(-CONTEXT_LIMIT).map(m => ({ role: m.role, content: m.content })) || [];

    if (screenStream && outbound.length > 0) {
        try {
            const imgData = await captureScreenFrame();
            const last = outbound[outbound.length - 1];
            if (last.role === USER && typeof last.content === 'string') {
                outbound = outbound.map((m, i) => i === outbound.length - 1 ? {
                    role: USER,
                    content: [
                        { type: 'text', text: last.content },
                        { type: 'image_url', image_url: { url: imgData, detail: 'auto' } }
                    ]
                } : m);
            }
        } catch (e) {
            addMsg(`screen capture failed: ${e.message}`, ASSISTANT);
        }
    }

    const loadingEl = addMsg('', ASSISTANT, true);

    try {
        const reply = await requestAI(outbound, modelSelector.value);
        if (activeSessionId === sessionId && loadingEl.isConnected) {
            loadingEl.innerHTML = marked(reply);
            loadingEl.classList.remove('loading');
            loadingEl.classList.add('show');
            loadingEl.title = 'click to copy';
            loadingEl.addEventListener('click', () => navigator.clipboard.writeText(reply));
        }
        addMessageToSession(ASSISTANT, reply, sessionId);
    } catch {
        if (loadingEl.isConnected) {
            loadingEl.innerHTML = 'failed to reach ai. try again.';
            loadingEl.classList.remove('loading');
            loadingEl.classList.add('show');
        }
    }
}

// ── Panel open/close ──────────────────────────────────────────────────────────
export function openAIPanel() {
    panel.style.display = 'flex';
    panel.classList.remove('closing');
}

export function closeAIPanel() {
    panel.classList.add('closing');
    panel.addEventListener('animationend', () => {
        panel.style.display = 'none';
        panel.classList.remove('closing');
    }, { once: true });
    stopScreenShare();
}

export function toggleAIPanel() {
    if (panel.style.display === 'none' || panel.style.display === '') {
        openAIPanel();
    } else {
        closeAIPanel();
    }
}

window.toggleAIPanel = toggleAIPanel;

// ── Init ──────────────────────────────────────────────────────────────────────
async function init() {
    csrfToken = await fetchCsrfToken();

    sessions = loadSessions();
    if (!sessions.length) sessions = [createSession()];
    activeSessionId = getNewestSessionId();

    renderChatList();
    renderMessages();

    sendBtn.addEventListener('click', sendMsg);

    textarea.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey) {
            e.preventDefault();
            sendMsg();
        }
    });

    // Auto-resize textarea
    textarea.addEventListener('input', () => {
        textarea.style.height = '';
        textarea.style.height = Math.min(textarea.scrollHeight, 120) + 'px';
    });

    newChatBtn.addEventListener('click', createAndSwitchSession);

    screenShareBtn.addEventListener('click', async () => {
        if (screenStream) { stopScreenShare(); return; }
        await startScreenShare();
    });

    closeBtn.addEventListener('click', closeAIPanel);

    window.addEventListener('beforeunload', () => {
        stopScreenShare();
    });
}

void init();
