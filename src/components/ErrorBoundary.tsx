import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || "Une erreur inattendue s'est produite.",
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, info);
  }

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      let friendly = 'Une erreur technique est survenue. Veuillez réessayer.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendly =
          "Accès refusé. Vérifiez que vous disposez des autorisations nécessaires ou reconnectez-vous.";
      } else if (this.state.message.toLowerCase().includes('quota')) {
        friendly =
          'Le quota quotidien de la base de données est temporairement atteint. Veuillez réessayer plus tard.';
      }

      return (
        <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 p-6 text-center">
            <div className="mx-auto mb-4 h-12 w-12 rounded-full bg-red-50 text-red-700 flex items-center justify-center">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="text-lg font-semibold text-[#0F1E33] mb-2">
              Erreur d&apos;affichage
            </h1>
            <p className="text-sm text-slate-600 mb-6">{friendly}</p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F1E33] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#1a2f4d] transition-colors cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Actualiser la page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
