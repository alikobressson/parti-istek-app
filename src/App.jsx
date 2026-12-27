import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";

const AdminPage = lazy(() => import("./pages/AdminPage"));
const EventPosterPage = lazy(() => import("./pages/EventPosterPage"));
const EventRequestsPage = lazy(() => import("./pages/EventRequestsPage"));
const RequestSongPage = lazy(() => import("./pages/RequestSongPage"));
const EventMessagePage = lazy(() => import("./pages/EventMessagePage"));

function PageFallback() {
  return (
    <div className="page-shell">
      <p style={{ color: "var(--text-secondary)" }}>Yükleniyor...</p>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/e/:slug/afis" element={<EventPosterPage />} />
          <Route path="/e/:slug/iste" element={<RequestSongPage />} />
          <Route path="/e/:slug/mesaj" element={<EventMessagePage />} />
          <Route path="/e/:slug" element={<EventRequestsPage />} />
          <Route path="*" element={<EventRequestsPage />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}