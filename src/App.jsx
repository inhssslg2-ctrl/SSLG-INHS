import { useEffect } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import PageLoader from './components/PageLoader';
import AccessGate from './components/AccessGate';
import Header from './components/Header';
import Footer from './components/Footer';
import HomePage from './pages/HomePage';
import OfficersPage from './pages/OfficersPage';
import AnnouncementsPage from './pages/AnnouncementsPage';
import ResolutionsPage from './pages/ResolutionsPage';
import FeedbackPage from './pages/FeedbackPage';
import StudentDashboardPage from './pages/StudentDashboardPage';
import AdminLoginPage from './pages/AdminLoginPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import AuthActionPage from './pages/AuthActionPage';

const PAGE_TITLES = {
  '/': 'INHS SSLG | Iloilo National High School',
  '/officers': 'SSLG Officers | Iloilo National High School',
  '/announcements': 'Announcements | INHS SSLG',
  '/resolutions': 'Resolutions Passed | INHS SSLG',
  '/feedback': 'Submit Feedback | INHS SSLG',
  '/student-dashboard': 'Student Dashboard | INHS SSLG',
  '/auth/action': 'Account Verification | INHS SSLG',
  '/admin/login': 'SSLG Admin Login',
  '/admin/dashboard': 'SSLG Admin Dashboard',
};

function ScrollAndTitleManager() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    document.title =
      PAGE_TITLES[pathname] || 'INHS SSLG | Iloilo National High School';
  }, [pathname]);

  return null;
}

function PublicLayout() {
  return (
    <>
      <PageLoader />
      <AccessGate />
      <Header />
      <Outlet />
      <Footer />
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <ScrollAndTitleManager />
          <Routes>
            <Route element={<PublicLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/officers" element={<OfficersPage />} />
              <Route path="/announcements" element={<AnnouncementsPage />} />
              <Route path="/resolutions" element={<ResolutionsPage />} />
              <Route path="/feedback" element={<FeedbackPage />} />
              <Route path="/student-dashboard" element={<StudentDashboardPage />} />
            </Route>

            <Route path="/auth/action" element={<AuthActionPage />} />
            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
            <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
