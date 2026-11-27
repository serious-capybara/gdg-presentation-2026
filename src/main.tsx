import {
  getExportStageParams,
  installExportEnvironment,
  isExportStageMode,
} from "./presenter/exportVirtualClock";

async function bootstrap() {
  const exportMode = isExportStageMode();
  if (exportMode) {
    const { scale } = getExportStageParams();
    installExportEnvironment(scale);
  }

  await import("./index.css");
  const [{ StrictMode }, { createRoot }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
  ]);

  const rootEl = document.getElementById("root")!;

  if (exportMode) {
    const { default: ExportStageApp } = await import(
      "./presenter/ExportStageApp"
    );
    createRoot(rootEl).render(<ExportStageApp />);
  } else {
    const { default: App } = await import("./App");
    createRoot(rootEl).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  }
}

void bootstrap();
