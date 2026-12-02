import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AdminPage from "./pages/AdminPage";
import EventManagePage from "./pages/EventManagePage";
import EventRequestsPage from "./pages/EventRequestsPage";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/admin" replace />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/admin/events/:eventId" element={<EventManagePage />} />
        <Route path="/e/:slug" element={<EventRequestsPage />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </BrowserRouter>
  );
}