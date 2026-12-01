import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { Ambient } from './components/Ambient';
import { Lantern } from './components/Lantern';
import { Layout } from './components/Layout';
import { useApp } from './state/AppContext';
import Login from './pages/Login';
import Signup from './pages/Signup';
import VerifyEmail from './pages/VerifyEmail';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import { AccessPending } from './pages/AccessPending';
import Dashboard from './pages/Dashboard';
import Journal from './pages/Journal';
import EntryEditor from './pages/EntryEditor';
import NewEntry from './pages/NewEntry';
import Weekly from './pages/Weekly';
import ThesisRepository from './pages/ThesisRepository';
import ThesisDetail from './pages/ThesisDetail';
import SubmissionForm from './pages/SubmissionForm';
import ReviewQueue from './pages/ReviewQueue';
import Assignments from './pages/Assignments';
import AssignmentDetail from './pages/AssignmentDetail';
import AdminPanel from './pages/AdminPanel';
import SettingsPage from './pages/Settings';
import AccountSettings from './pages/AccountSettings';
import type { Role } from './types/models';

function BootScreen() {
  return (
    <div className="relative z-10 flex min-h-screen items-center justify-center px-6" role="status" aria-live="polite">
      <div className="max-w-sm text-center">
        <div className="mx-auto flex justify-center">
          <Lantern size={84} label="Lighting the lantern" />
        </div>
        <p className="mt-3 font-display text-lg">Lighting the lantern…</p>
        <p className="mt-1 text-xs muted">Checking your session and opening the journal.</p>
      </div>
    </div>
  );
}

function ProtectedShell() {
  const { user, ready } = useApp();
  const location = useLocation();
  if (!ready) return <BootScreen />;
  if (!user) return <Navigate to="/" replace />;
  if (user.status === 'pending_verification') return <AccessPending kind="verify" />;
  if (user.status === 'pending_approval') return <AccessPending kind="approval" />;
  if (user.status === 'suspended') return <AccessPending kind="suspended" />;
  if (user.mustChangePassword && location.pathname !== '/account') {
    return <Navigate to="/account" replace />;
  }
  return <Layout />;
}

function RoleGate({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user } = useApp();
  const navigate = useNavigate();
  if (!user) return null;
  if (!roles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <p className="eyebrow">Not available for this account</p>
        <h1 className="mt-2 font-display text-2xl">This area belongs to another role</h1>
        <p className="mt-2 text-sm leading-relaxed muted">
          You are signed in as a {user.role}. Ask a department administrator if you need a different role on
          your account.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button type="button" className="btn btn-primary" onClick={() => navigate('/dashboard')}>
            Back to dashboard
          </button>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <>
      <Ambient />
      <Routes>
      <Route path="/" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route element={<ProtectedShell />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route
          path="/journal"
          element={
            <RoleGate roles={['student']}>
              <Journal />
            </RoleGate>
          }
        />
        <Route
          path="/journal/week"
          element={
            <RoleGate roles={['student']}>
              <Weekly />
            </RoleGate>
          }
        />
        <Route
          path="/journal/new"
          element={
            <RoleGate roles={['student']}>
              <NewEntry />
            </RoleGate>
          }
        />
        <Route
          path="/journal/:id"
          element={
            <RoleGate roles={['student']}>
              <EntryEditor />
            </RoleGate>
          }
        />
        <Route path="/theses" element={<ThesisRepository />} />
        <Route
          path="/theses/new"
          element={
            <RoleGate roles={['student']}>
              <SubmissionForm />
            </RoleGate>
          }
        />
        <Route
          path="/theses/:id/edit"
          element={
            <RoleGate roles={['student']}>
              <SubmissionForm />
            </RoleGate>
          }
        />
        <Route path="/theses/:id" element={<ThesisDetail />} />
        <Route
          path="/review"
          element={
            <RoleGate roles={['faculty', 'admin']}>
              <ReviewQueue />
            </RoleGate>
          }
        />
        <Route path="/assignments" element={<Assignments />} />
        <Route path="/assignments/:id" element={<AssignmentDetail />} />
        <Route
          path="/admin"
          element={
            <RoleGate roles={['admin']}>
              <AdminPanel />
            </RoleGate>
          }
        />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/account" element={<AccountSettings />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      </Routes>
    </>
  );
}

function NotFound() {
  const navigate = useNavigate();
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <p className="eyebrow">404</p>
      <h1 className="mt-2 font-display text-3xl">This page has gone quiet</h1>
      <p className="mt-2 text-sm leading-relaxed muted">
        The lantern still burns, but there is nothing at this address.
      </p>
      <button type="button" className="btn btn-primary mt-5" onClick={() => navigate('/dashboard')}>
        Return to the dashboard
      </button>
    </div>
  );
}
