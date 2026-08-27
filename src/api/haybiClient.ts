import axios from 'axios';
import * as vscode from 'vscode';

const BASE_URL = 'https://ai.haybi.id/api/v1';

export interface Message {
    role: 'user' | 'assistant' | 'system';
    content: string;
}

export async function chatCompletion(
    messages: Message[],
    model?: string
): Promise<string> {
    const config  = vscode.workspace.getConfiguration('haybi');
    const apiKey  = config.get<string>('apiKey') || '';
    const mdl     = model || config.get<string>('model') || 'claude-haiku-4-5';

    if (!apiKey) {
        throw new Error('API key belum diset. Jalankan command: HAYBI AI: Set API Key');
    }

    try {
        const response = await axios.post(
            `${BASE_URL}/chat`,
            { model: mdl, messages },
            {
                headers: {
                    'Authorization': `Bearer ${apiKey}`,
                    'Content-Type': 'application/json',
                },
                timeout: 60000,
            }
        );

        return response.data.choices?.[0]?.message?.content ?? 'Tidak ada respons.';

    } catch (error: any) {
        if (error.response?.status === 401) {
            throw new Error('API key tidak valid. Cek kembali API key kamu.');
        }
        if (error.response?.status === 402) {
            throw new Error('Kredit habis. Top-up di https://ai.haybi.id/topup');
        }
        throw new Error(`Error: ${error.response?.data?.error || error.message}`);
    }
}

export async function validateApiKey(apiKey: string): Promise<boolean> {
    try {
        await axios.get(`${BASE_URL}/balance`, {
            headers: { 'Authorization': `Bearer ${apiKey}` },
            timeout: 10000,
        });
        return true;
    } catch {
        return false;
    }
}
