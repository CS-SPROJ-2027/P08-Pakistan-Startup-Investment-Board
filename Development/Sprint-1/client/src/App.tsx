/**
 * Main app component.
 * Keeps track of the logged in user and sets up the page routes.
 * New pages are added here for each use case.
 */
import { useState } from 'react';
import { Routes, Route, useNavigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import Home from './pages/Home';
import Register from './pages/Register';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import AdminUsers from './pages/AdminUsers';
import StartupProfile from './pages/StartupProfile';
import AccessSettings from './pages/AccessSettings';
import SharedStartups from './pages/SharedStartups';
import StartupDetails from './pages/StartupDetails';
import DataRoom from './pages/DataRoom';
import AdminQuarantine from './pages/AdminQuarantine';
import Readiness from './pages/Readiness';
import AdminDisputes from './pages/AdminDisputes';
import Compare from './pages/Compare';
import Memo from './pages/Memo';
import Evidence from './pages/Evidence';
import Programs from './pages/Programs';
import ProgramFormPage from './pages/ProgramForm';
import AdminAudit from './pages/AdminAudit';
import ApplyPrograms from './pages/ApplyPrograms';
import ProgramApplications from './pages/ProgramApplications';
import InvestorNetwork from './pages/InvestorNetwork';
import NotFound from './pages/NotFound';
import { getSavedUser, clearLogin } from './auth';
import { User } from './types';

function App() {
  const [user, setUser] = useState<User | null>(getSavedUser());
  const navigate = useNavigate();

  function handleLogout() {
    clearLogin();
    setUser(null);
    void navigate('/login');
  }

  return (
    <>
      <Navbar user={user} onLogout={handleLogout} />
      <main className="container">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/register" element={<Register />} />
          <Route path="/login" element={<Login onLogin={setUser} />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute user={user}>
                <Dashboard user={user as User} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute user={user} roles={['admin']}>
                <AdminUsers />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute user={user} roles={['founder']}>
                <StartupProfile />
              </ProtectedRoute>
            }
          />
          <Route
            path="/data-room"
            element={
              <ProtectedRoute user={user} roles={['founder']}>
                <DataRoom />
              </ProtectedRoute>
            }
          />
          <Route
            path="/startups/:id/memo"
            element={
              <ProtectedRoute user={user} roles={['investor', 'incubator']}>
                <Memo />
              </ProtectedRoute>
            }
          />
          <Route
            path="/startups/:id/documents/:documentId"
            element={
              <ProtectedRoute user={user} roles={['investor', 'incubator']}>
                <Evidence />
              </ProtectedRoute>
            }
          />
          <Route
            path="/compare"
            element={
              <ProtectedRoute user={user} roles={['investor', 'incubator']}>
                <Compare />
              </ProtectedRoute>
            }
          />
          <Route
            path="/readiness"
            element={
              <ProtectedRoute user={user} roles={['founder']}>
                <Readiness />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/disputes"
            element={
              <ProtectedRoute user={user} roles={['admin']}>
                <AdminDisputes />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/quarantine"
            element={
              <ProtectedRoute user={user} roles={['admin']}>
                <AdminQuarantine />
              </ProtectedRoute>
            }
          />
          <Route
            path="/access"
            element={
              <ProtectedRoute user={user} roles={['founder']}>
                <AccessSettings />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/audit"
            element={
              <ProtectedRoute user={user} roles={['admin']}>
                <AdminAudit />
              </ProtectedRoute>
            }
          />
          <Route
            path="/investor-network"
            element={
              <ProtectedRoute user={user} roles={['incubator']}>
                <InvestorNetwork />
              </ProtectedRoute>
            }
          />
          <Route
            path="/apply"
            element={
              <ProtectedRoute user={user} roles={['founder']}>
                <ApplyPrograms />
              </ProtectedRoute>
            }
          />
          <Route
            path="/programs/:id/applications"
            element={
              <ProtectedRoute user={user} roles={['incubator']}>
                <ProgramApplications />
              </ProtectedRoute>
            }
          />
          <Route
            path="/programs"
            element={
              <ProtectedRoute user={user} roles={['incubator']}>
                <Programs />
              </ProtectedRoute>
            }
          />
          <Route
            path="/programs/new"
            element={
              <ProtectedRoute user={user} roles={['incubator']}>
                <ProgramFormPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/startups"
            element={
              <ProtectedRoute user={user} roles={['investor', 'incubator']}>
                <SharedStartups />
              </ProtectedRoute>
            }
          />
          <Route
            path="/startups/:id"
            element={
              <ProtectedRoute user={user} roles={['investor', 'incubator']}>
                <StartupDetails />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </>
  );
}

export default App;
