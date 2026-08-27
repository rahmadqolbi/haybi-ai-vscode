import * as vscode from 'vscode';
import { chatCompletion, Message } from '../api/haybiClient';

export class HaybiChatProvider implements vscode.WebviewViewProvider {
    public static readonly viewType = 'haybi.chatView';
    private _view?: vscode.WebviewView;
    private history: Message[] = [];

    constructor(private readonly _extensionUri: vscode.Uri) {}

    resolveWebviewView(
        webviewView: vscode.WebviewView,
        context: vscode.WebviewViewResolveContext,
        token: vscode.CancellationToken
    ) {
        this._view = webviewView;
        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this._extensionUri]
        };
        webviewView.webview.html = this.getHtml(webviewView.webview);

        // Handle pesan dari webview
        webviewView.webview.onDidReceiveMessage(async (data) => {
            switch (data.type) {
                case 'sendMessage':
                    await this.handleMessage(data.text);
                    break;
                case 'clearChat':
                    this.history = [];
                    webviewView.webview.postMessage({ type: 'cleared' });
                    break;
                case 'insertCode':
                    this.insertToEditor(data.code);
                    break;
            }
        });
    }

    private async handleMessage(text: string) {
        if (!this._view) return;

        this.history.push({ role: 'user', content: text });
        this._view.webview.postMessage({ type: 'thinking' });

        try {
            // Sertakan konteks kode aktif kalau ada
            const editor  = vscode.window.activeTextEditor;
            const selection = editor?.selection;
            let systemMsg = 'Kamu adalah HAYBI AI, coding assistant yang membantu developer Indonesia. Jawab dalam Bahasa Indonesia. Kalau ada kode, format dengan markdown code block.';

            if (editor && selection && !selection.isEmpty) {
                const selectedCode = editor.document.getText(selection);
                const lang = editor.document.languageId;
                systemMsg += `\n\nKonteks kode aktif (${lang}):\n\`\`\`${lang}\n${selectedCode}\n\`\`\``;
            }

            const messages: Message[] = [
                { role: 'system', content: systemMsg },
                ...this.history.slice(-10) // max 10 pesan terakhir
            ];

            const reply = await chatCompletion(messages);
            this.history.push({ role: 'assistant', content: reply });

            this._view.webview.postMessage({
                type: 'reply',
                text: reply,
            });

        } catch (error: any) {
            this._view.webview.postMessage({
                type: 'error',
                text: error.message,
            });
            this.history.pop();
        }
    }

    private insertToEditor(code: string) {
        const editor = vscode.window.activeTextEditor;
        if (!editor) return;

        editor.edit(editBuilder => {
            editBuilder.replace(editor.selection, code);
        });
    }

    private getHtml(webview: vscode.Webview): string {
        return `<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>HAYBI AI Chat</title>
    <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
            font-family: var(--vscode-font-family);
            font-size: var(--vscode-font-size);
            color: var(--vscode-foreground);
            background: var(--vscode-sideBar-background);
            display: flex; flex-direction: column; height: 100vh;
        }

        /* Header */
        .header {
            padding: 10px 12px;
            border-bottom: 1px solid var(--vscode-sideBarSectionHeader-border);
            display: flex; align-items: center; justify-content: space-between;
        }
        .header-title {
            font-size: 12px; font-weight: 600;
            color: var(--vscode-sideBarTitle-foreground);
            display: flex; align-items: center; gap: 6px;
        }
        .btn-clear {
            background: none; border: none;
            color: var(--vscode-descriptionForeground);
            cursor: pointer; font-size: 11px; padding: 2px 6px;
            border-radius: 3px;
        }
        .btn-clear:hover { background: var(--vscode-toolbar-hoverBackground); }

        /* Messages */
        #messages {
            flex: 1; overflow-y: auto; padding: 12px;
            display: flex; flex-direction: column; gap: 10px;
        }
        .msg { display: flex; flex-direction: column; gap: 4px; }
        .msg-role {
            font-size: 10px; font-weight: 600;
            color: var(--vscode-descriptionForeground);
            text-transform: uppercase; letter-spacing: 0.5px;
        }
        .msg-content {
            padding: 8px 10px; border-radius: 6px;
            font-size: 12px; line-height: 1.6; white-space: pre-wrap;
        }
        .msg.user .msg-content {
            background: var(--vscode-button-background);
            color: var(--vscode-button-foreground);
        }
        .msg.ai .msg-content {
            background: var(--vscode-editor-inactiveSelectionBackground);
        }
        .msg.error .msg-content {
            background: var(--vscode-inputValidation-errorBackground);
            color: var(--vscode-inputValidation-errorForeground);
        }

        /* Code block in response */
        pre {
            background: var(--vscode-textBlockQuote-background);
            border: 1px solid var(--vscode-textBlockQuote-border);
            border-radius: 4px; padding: 8px; margin: 6px 0;
            overflow-x: auto; position: relative;
        }
        code { font-family: var(--vscode-editor-font-family); font-size: 11px; }
        .btn-insert {
            position: absolute; top: 4px; right: 4px;
            background: var(--vscode-button-background);
            color: var(--vscode-button-foreground);
            border: none; border-radius: 3px;
            padding: 2px 8px; font-size: 10px; cursor: pointer;
        }
        .btn-insert:hover { background: var(--vscode-button-hoverBackground); }

        /* Thinking */
        .thinking {
            display: flex; gap: 4px; align-items: center;
            padding: 8px 10px;
            color: var(--vscode-descriptionForeground);
            font-size: 12px;
        }
        .dot {
            width: 5px; height: 5px; border-radius: 50%;
            background: currentColor; opacity: 0.5;
            animation: bounce 1.2s infinite;
        }
        .dot:nth-child(2) { animation-delay: 0.2s; }
        .dot:nth-child(3) { animation-delay: 0.4s; }
        @keyframes bounce {
            0%,80%,100% { transform: translateY(0); opacity: 0.4; }
            40%          { transform: translateY(-4px); opacity: 1; }
        }

        /* Input area */
        .input-area {
            padding: 10px 12px;
            border-top: 1px solid var(--vscode-sideBarSectionHeader-border);
        }
        .input-wrap {
            display: flex; gap: 6px; align-items: flex-end;
        }
        textarea {
            flex: 1; resize: none; max-height: 100px;
            background: var(--vscode-input-background);
            color: var(--vscode-input-foreground);
            border: 1px solid var(--vscode-input-border);
            border-radius: 4px; padding: 6px 8px;
            font-family: var(--vscode-font-family);
            font-size: 12px; outline: none;
        }
        textarea:focus { border-color: var(--vscode-focusBorder); }
        .btn-send {
            background: var(--vscode-button-background);
            color: var(--vscode-button-foreground);
            border: none; border-radius: 4px;
            padding: 6px 10px; cursor: pointer;
            font-size: 14px; flex-shrink: 0;
        }
        .btn-send:hover  { background: var(--vscode-button-hoverBackground); }
        .btn-send:disabled { opacity: 0.5; cursor: not-allowed; }

        .input-hint {
            font-size: 10px; color: var(--vscode-descriptionForeground);
            margin-top: 4px;
        }

        /* Welcome */
        .welcome {
            text-align: center; padding: 20px 12px;
            color: var(--vscode-descriptionForeground);
        }
        .welcome h3 { font-size: 13px; margin-bottom: 8px; }
        .welcome p  { font-size: 11px; line-height: 1.6; }
        .shortcut {
            display: inline-block; margin-top: 12px;
            background: var(--vscode-textBlockQuote-background);
            border: 1px solid var(--vscode-textBlockQuote-border);
            border-radius: 4px; padding: 6px 10px;
            font-size: 11px; text-align: left;
        }
        .shortcut div { margin-bottom: 3px; }
        kbd {
            background: var(--vscode-keybindingLabel-background);
            border: 1px solid var(--vscode-keybindingLabel-border);
            border-radius: 3px; padding: 1px 5px; font-size: 10px;
        }
    </style>
</head>
<body>

<div class="header">
    <div class="header-title">
        🤖 HAYBI AI Chat
    </div>
    <button class="btn-clear" onclick="clearChat()">🗑 Clear</button>
</div>

<div id="messages">
    <div class="welcome">
        <h3>Selamat datang di HAYBI AI!</h3>
        <p>Tanya apa saja tentang kode kamu.<br>
        Seleksi kode di editor untuk konteks lebih baik.</p>
        <div class="shortcut">
            <div><kbd>Ctrl+Shift+H</kbd> — Buka chat</div>
            <div><kbd>Ctrl+Shift+E</kbd> — Explain kode</div>
            <div>Klik kanan → HAYBI AI menu</div>
        </div>
    </div>
</div>

<div class="input-area">
    <div class="input-wrap">
        <textarea id="input" placeholder="Tanya sesuatu... (Enter kirim, Shift+Enter baris baru)"
                  rows="1" onkeydown="handleKey(event)" oninput="autoResize(this)"></textarea>
        <button class="btn-send" id="sendBtn" onclick="sendMessage()">➤</button>
    </div>
    <div class="input-hint">Powered by HAYBI AI · ai.haybi.id</div>
</div>

<script>
const vscode = acquireVsCodeApi();
const messagesEl = document.getElementById('messages');
const inputEl    = document.getElementById('input');
const sendBtn    = document.getElementById('sendBtn');
let isThinking   = false;
let thinkingEl   = null;

function autoResize(el) {
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 100) + 'px';
}

function handleKey(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
}

function sendMessage() {
    const text = inputEl.value.trim();
    if (!text || isThinking) return;

    // Hapus welcome
    const welcome = messagesEl.querySelector('.welcome');
    if (welcome) welcome.remove();

    appendMsg('user', text);
    inputEl.value = '';
    inputEl.style.height = 'auto';
    setThinking(true);

    vscode.postMessage({ type: 'sendMessage', text });
}

function appendMsg(role, content) {
    const div = document.createElement('div');
    div.className = 'msg ' + role;

    const roleEl = document.createElement('div');
    roleEl.className = 'msg-role';
    roleEl.textContent = role === 'user' ? '👤 Kamu' : role === 'ai' ? '🤖 HAYBI AI' : '⚠️ Error';

    const contentEl = document.createElement('div');
    contentEl.className = 'msg-content';

    if (role === 'ai') {
        contentEl.innerHTML = formatContent(content);
        // Tambah tombol Insert ke semua code block
        contentEl.querySelectorAll('pre').forEach(pre => {
            const code = pre.querySelector('code')?.innerText || '';
            const btn = document.createElement('button');
            btn.className = 'btn-insert';
            btn.textContent = '↙ Insert';
            btn.onclick = () => vscode.postMessage({ type: 'insertCode', code });
            pre.appendChild(btn);
        });
    } else {
        contentEl.textContent = content;
    }

    div.appendChild(roleEl);
    div.appendChild(contentEl);
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
}

function formatContent(text) {
    // Format code blocks
    text = text.replace(/\`\`\`(\w*)\n?([\s\S]*?)\`\`\`/g, (_, lang, code) => {
        const escaped = code.trim()
            .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
        const label = lang ? \`<span style="font-size:10px;opacity:0.6;">\${lang}</span>\n\` : '';
        return \`<pre>\${label}<code>\${escaped}</code></pre>\`;
    });
    // Bold
    text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    // Inline code
    text = text.replace(/\`([^\`]+)\`/g, '<code style="background:var(--vscode-textBlockQuote-background);padding:1px 4px;border-radius:3px;">$1</code>');
    // Newlines
    text = text.replace(/\n/g, '<br>');
    return text;
}

function setThinking(val) {
    isThinking = val;
    sendBtn.disabled = val;
    inputEl.disabled = val;

    if (val) {
        thinkingEl = document.createElement('div');
        thinkingEl.className = 'thinking';
        thinkingEl.innerHTML = '<div class="dot"></div><div class="dot"></div><div class="dot"></div> HAYBI AI sedang berpikir...';
        messagesEl.appendChild(thinkingEl);
        messagesEl.scrollTop = messagesEl.scrollHeight;
    } else if (thinkingEl) {
        thinkingEl.remove();
        thinkingEl = null;
    }
}

function clearChat() {
    messagesEl.innerHTML = '';
    vscode.postMessage({ type: 'clearChat' });
}

window.addEventListener('message', event => {
    const data = event.data;
    switch (data.type) {
        case 'thinking':
            // sudah dihandle di sendMessage
            break;
        case 'reply':
            setThinking(false);
            appendMsg('ai', data.text);
            break;
        case 'error':
            setThinking(false);
            appendMsg('error', data.text);
            break;
        case 'cleared':
            messagesEl.innerHTML = '<div class="welcome"><h3>Chat dibersihkan</h3></div>';
            break;
    }
});
</script>
</body>
</html>`;
    }
}
