'use client';

import dynamic from 'next/dynamic';

// The workspace pulls in browser-only modules (Excalidraw, the file viewer)
// that touch `window` at import time, so it must not be prerendered by
// `next build`. Same pattern as `app/[[...slug]]/client-app.tsx`.
const StandaloneDesignWorkspace = dynamic(
  () =>
    import('../../src/components/StandaloneDesignWorkspace').then(
      (m) => m.StandaloneDesignWorkspace,
    ),
  { ssr: false },
);

export function StandaloneDesignClientPage() {
  return <StandaloneDesignWorkspace />;
}
