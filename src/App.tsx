import { useEditorCanvasRuntime } from "./features/editor/hooks/useEditorCanvasRuntime";
import { EditorContext } from "./features/editor/EditorContext";
import { EditorShell } from "./features/editor/components/EditorShell";
import { useEditorApplicationController } from "./features/editor/hooks/useEditorApplicationController";
import { useEditorSettingsState } from "./features/editor/hooks/useEditorSettingsState";
import { useEditorUiState } from "./features/editor/hooks/useEditorUiState";
import { TemplateFeatureRoot } from './features/templates/components/TemplateFeatureRoot'
import { AuthProvider } from "./features/auth/AuthProvider";
import { useAuth } from "./features/auth/authContext";
import { AuthPage } from "./features/auth/AuthPage";
import { isSupabaseConfigured } from "./features/editor/collaboration/supabaseClient";

import "./App.css";

function EditorApplication() {
  const settings = useEditorSettingsState()
  const uiState = useEditorUiState()

  const runtime = useEditorCanvasRuntime({
    settings,
    ui: uiState,
  })

 const {
    contextValue,
    historyVersion,
    setUploadInputElement,
    setCanvasElement,
    setStageElement,
    loadTemplateIntoEditor,
  } = useEditorApplicationController({
    settings,
    ui: uiState,
    runtime,
  })

  return (
    <EditorContext.Provider value={contextValue}>
      <TemplateFeatureRoot loadTemplate={loadTemplateIntoEditor}>
        <EditorShell
          historyVersion={historyVersion}
          setUploadInputElement={setUploadInputElement}
          setCanvasElement={setCanvasElement}
          setStageElement={setStageElement}
        />
      </TemplateFeatureRoot>
    </EditorContext.Provider>
  );
}

function AuthenticatedApp() {
  const { user, loading } = useAuth();
  if (loading) {
    return <main className="auth-loading" aria-label="Loading account"><span /></main>;
  }
  if (!isSupabaseConfigured) {
    return <AuthPage configurationError="Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable account sign-in." />;
  }
  return user ? <EditorApplication /> : <AuthPage />;
}

function App() {
  return (
    <AuthProvider>
      <AuthenticatedApp />
    </AuthProvider>
  );
}

export default App;