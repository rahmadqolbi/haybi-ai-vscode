import * as vscode from 'vscode';
import { HaybiInlineProvider } from './providers/inlineProvider';
import { HaybiChatProvider }   from './providers/chatProvider';
import { validateApiKey }      from './api/haybiClient';

export function activate(context: vscode.ExtensionContext) {

    console.log('HAYBI AI Extension aktif!');

    // ── Chat Panel ─────────────────────────────────────────
    const chatProvider = new HaybiChatProvider(context.extensionUri);
    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider(
            HaybiChatProvider.viewType,
            chatProvider
        )
    );

    // ── Inline Suggestion ──────────────────────────────────
    const inlineProvider = new HaybiInlineProvider();
    context.subscriptions.push(
        vscode.languages.registerInlineCompletionItemProvider(
            { pattern: '**' }, // semua file
            inlineProvider
        )
    );

    // ── Commands ───────────────────────────────────────────

    // Set API Key
    context.subscriptions.push(
        vscode.commands.registerCommand('haybi.setApiKey', async () => {
            const key = await vscode.window.showInputBox({
                prompt:      'Masukkan API Key HAYBI AI kamu',
                placeHolder: 'hv-xxxxxxxxxxxxxxxx',
                password:    true,
                ignoreFocusOut: true,
            });

            if (!key) return;

            // Validasi key
            vscode.window.withProgress(
                { location: vscode.ProgressLocation.Notification, title: 'Memvalidasi API Key...' },
                async () => {
                    const valid = await validateApiKey(key);
                    if (valid) {
                        await vscode.workspace.getConfiguration('haybi').update(
                            'apiKey', key, vscode.ConfigurationTarget.Global
                        );
                        vscode.window.showInformationMessage('✅ API Key HAYBI AI berhasil disimpan!');
                    } else {
                        vscode.window.showErrorMessage('❌ API Key tidak valid. Cek kembali di ai.haybi.id/api-keys');
                    }
                }
            );
        })
    );

    // Explain Code
    context.subscriptions.push(
        vscode.commands.registerCommand('haybi.explainCode', async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor || editor.selection.isEmpty) {
                vscode.window.showWarningMessage('Seleksi kode yang ingin dijelaskan terlebih dahulu!');
                return;
            }

            const code = editor.document.getText(editor.selection);
            const lang = editor.document.languageId;

            // Buka chat dan kirim pesan
            await vscode.commands.executeCommand('haybi.chatView.focus');
            // Trigger via webview message
            vscode.window.showInformationMessage(`HAYBI AI sedang menjelaskan kode ${lang}...`);
        })
    );

    // Fix Bug
    context.subscriptions.push(
        vscode.commands.registerCommand('haybi.fixCode', async () => {
            const editor = vscode.window.activeTextEditor;
            if (!editor || editor.selection.isEmpty) {
                vscode.window.showWarningMessage('Seleksi kode yang ingin diperbaiki!');
                return;
            }

            const code = editor.document.getText(editor.selection);
            const lang = editor.document.languageId;

            // Tampilkan progress
            await vscode.window.withProgress(
                {
                    location: vscode.ProgressLocation.Notification,
                    title: '🔧 HAYBI AI sedang memperbaiki bug...',
                    cancellable: false
                },
                async () => {
                    try {
                        const { chatCompletion } = require('./api/haybiClient');
                        const fixed = await chatCompletion([
                            {
                                role: 'system',
                                content: `Fix bugs in this ${lang} code. Return ONLY the fixed code, no explanation.`
                            },
                            {
                                role: 'user',
                                content: `\`\`\`${lang}\n${code}\n\`\`\``
                            }
                        ]);

                        const cleanCode = fixed
                            .replace(/```[\w]*\n?/g, '')
                            .replace(/```/g, '')
                            .trim();

                        await editor.edit(edit => {
                            edit.replace(editor.selection, cleanCode);
                        });

                        vscode.window.showInformationMessage('✅ Kode berhasil diperbaiki!');

                    } catch (error: any) {
                        vscode.window.showErrorMessage('❌ ' + error.message);
                    }
                }
            );
        })
    );

    // Open Chat
    context.subscriptions.push(
        vscode.commands.registerCommand('haybi.openChat', () => {
            vscode.commands.executeCommand('haybi.chatView.focus');
        })
    );

    // Cek API key saat pertama aktif
    const config = vscode.workspace.getConfiguration('haybi');
    if (!config.get<string>('apiKey')) {
        vscode.window.showInformationMessage(
            '🤖 HAYBI AI terdeteksi! Set API key untuk mulai.',
            'Set API Key'
        ).then(action => {
            if (action === 'Set API Key') {
                vscode.commands.executeCommand('haybi.setApiKey');
            }
        });
    }
}

export function deactivate() {}
