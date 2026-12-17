import React from 'react';
import { isChunkLoadError, reloadForNewVersion, reportError } from '@/lib/errorReporter';

interface State { hasError: boolean }

/** Evita a tela branca: mostra um aviso com botão de recarregar e registra o erro */
export default class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    if (isChunkLoadError(error) && reloadForNewVersion()) return;
    reportError(error, { type: 'react', componentStack: info.componentStack?.slice(0, 2000) });
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center gap-6 p-8 text-center">
        <p className="text-amber-500 font-black uppercase italic tracking-tighter text-2xl">Algo deu errado</p>
        <p className="text-zinc-400 text-sm max-w-sm">
          Tivemos um problema ao abrir esta tela. Já fomos avisados. Tente recarregar a página.
        </p>
        <button
          onClick={() => window.location.reload()}
          className="bg-amber-500 text-black font-black py-4 px-8 rounded-2xl uppercase italic text-xs"
        >
          Recarregar
        </button>
      </div>
    );
  }
}
