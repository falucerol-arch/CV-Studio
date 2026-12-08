import React from 'react';

export default class ErrorBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <main className="app-error" role="alert">
      <h1>No se pudo mostrar esta pantalla</h1>
      <p>Tus documentos guardados se conservan en este navegador.</p>
      <button className="button-primary" onClick={() => { location.hash = '#/inicio'; location.reload(); }}>Volver a inicio</button>
    </main>;
    return this.props.children;
  }
}
