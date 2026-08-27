import * as vscode from 'vscode';

// Mengambil API Key yang tersimpan di VS Code Settings (haybi.apiKey)
export function getApiKey(): string {
  return vscode.workspace.getConfiguration('haybi').get<string>('apiKey') || '';
}

// Mengambil nama Model AI yang dikonfigurasi (haybi.model)
export function getModel(): string {
  return vscode.workspace.getConfiguration('haybi').get<string>('model') || 'claude-haiku-4-5';
}

// Mengecek apakah fitur inline suggestion aktif (haybi.inlineSuggestion)
export function isInlineEnabled(): boolean {
  return vscode.workspace.getConfiguration('haybi').get<boolean>('inlineSuggestion') ?? true;
}