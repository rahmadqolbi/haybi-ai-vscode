import * as vscode from 'vscode';
import { chatCompletion } from '../api/haybiClient';

export class HaybiInlineProvider implements vscode.InlineCompletionItemProvider {
    private lastRequest = 0;
    private debounceMs  = 1000; // tunggu 1 detik setelah user stop typing

    async provideInlineCompletionItems(
        document: vscode.TextDocument,
        position: vscode.Position,
        context: vscode.InlineCompletionContext,
        token: vscode.CancellationToken
    ): Promise<vscode.InlineCompletionList | null> {

        const config = vscode.workspace.getConfiguration('haybi');
        if (!config.get<boolean>('inlineSuggestion')) return null;
        if (!config.get<string>('apiKey')) return null;

        // Debounce
        const now = Date.now();
        if (now - this.lastRequest < this.debounceMs) return null;
        this.lastRequest = now;

        // Ambil konteks kode (20 baris sebelum cursor)
        const startLine = Math.max(0, position.line - 20);
        const codeContext = document.getText(
            new vscode.Range(startLine, 0, position.line, position.character)
        );

        if (codeContext.trim().length < 10) return null;

        // Cek apakah ada comment yang minta generate
        const currentLine = document.lineAt(position.line).text.trim();
        const isComment   = currentLine.startsWith('//') ||
                            currentLine.startsWith('#') ||
                            currentLine.startsWith('*');

        if (!isComment && context.triggerKind !== vscode.InlineCompletionTriggerKind.Invoke) {
            return null;
        }

        try {
            const lang = document.languageId;
            const suggestion = await chatCompletion([
                {
                    role: 'system',
                    content: `Kamu adalah AI coding assistant. Complete the ${lang} code. Return ONLY the code completion, no explanation, no markdown blocks.`
                },
                {
                    role: 'user',
                    content: `Complete this ${lang} code:\n\`\`\`${lang}\n${codeContext}\n\`\`\``
                }
            ]);

            if (!suggestion || token.isCancellationRequested) return null;

            // Bersihkan dari markdown kalau ada
            const cleanCode = suggestion
                .replace(/```[\w]*\n?/g, '')
                .replace(/```/g, '')
                .trim();

            return {
                items: [
                    new vscode.InlineCompletionItem(
                        cleanCode,
                        new vscode.Range(position, position)
                    )
                ]
            };

        } catch {
            return null;
        }
    }

}
