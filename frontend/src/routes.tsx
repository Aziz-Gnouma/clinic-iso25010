import { Route } from 'react-router-dom';
import { RequireAuth } from './auth/AuthContext';
import { AuditPage, MedicationsPage, UsersPage } from './pages/AdminPages';

/** Admin-only screens (the API enforces ADMIN on every one of these endpoints too). */
export function AdminPagesRoutes() {
  return [
    <Route key="medications" path="medications" element={<RequireAuth roles={['ADMIN']}><MedicationsPage /></RequireAuth>} />,
    <Route key="users" path="users" element={<RequireAuth roles={['ADMIN']}><UsersPage /></RequireAuth>} />,
    <Route key="audit" path="audit" element={<RequireAuth roles={['ADMIN']}><AuditPage /></RequireAuth>} />,
  ];
}
