import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import AppShell from './components/AppShell';
import FacultyLogin from './pages/FacultyLogin';
import StudentLogin from './pages/StudentLogin';
import FacultyDashboard from './pages/FacultyDashboard';
import FacultyClasses from './pages/FacultyClasses';
import FacultyClassDetail from './pages/FacultyClassDetail';
import FacultyExams from './pages/FacultyExams';
import FacultyAnswerKey from './pages/FacultyAnswerKey';
import FacultyQuestionnaireDetail from './pages/FacultyQuestionnaireDetail';
import FacultyExamDetail from './pages/FacultyExamDetail';
import FacultyResults from './pages/FacultyResults';
import FacultyResultDetail from './pages/FacultyResultDetail';
import FacultySettings from './pages/FacultySettings';
import StudentDashboard from './pages/StudentDashboard';
import StudentResults from './pages/StudentResults';
import StudentResultDetail from './pages/StudentResultDetail';
import { StudentProfile, StudentSettings } from './pages/StudentMisc';
import NotificationsPage from './pages/NotificationsPage';
import AdminLogin from './pages/AdminLogin';
import ResetPasswordPage from './pages/ResetPasswordPage';
import AdminShell from './components/AdminShell';
import AdminFacultyPage from './pages/AdminFacultyPage';
import AdminAcademicYears from './pages/AdminAcademicYears';

function RootRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login/faculty" replace />;
  const home = { Faculty: '/faculty/dashboard', Student: '/student/dashboard', Admin: '/admin/faculty' };
  return <Navigate to={home[user.role] || '/login/faculty'} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/login" element={<Navigate to="/login/faculty" replace />} />
          <Route path="/login/faculty" element={<FacultyLogin />} />
          <Route path="/login/student" element={<StudentLogin />} />
          <Route path="/login/admin"      element={<AdminLogin />} />
          <Route path="/reset-password"  element={<ResetPasswordPage />} />

          {/* Faculty area */}
          <Route element={<AppShell requiredRole="Faculty" />}>
            <Route path="/faculty/dashboard"            element={<FacultyDashboard />} />
            <Route path="/faculty/classes"              element={<FacultyClasses />} />
            <Route path="/faculty/classes/:id"          element={<FacultyClassDetail />} />
            <Route path="/faculty/exams"                element={<FacultyExams />} />
            <Route path="/faculty/exams/:id"            element={<FacultyExamDetail />} />
            <Route path="/faculty/exams/:id/key"           element={<FacultyAnswerKey />} />
            <Route path="/faculty/exams/:id/questionnaire" element={<FacultyQuestionnaireDetail />} />
            <Route path="/faculty/results"              element={<FacultyResults />} />
            <Route path="/faculty/results/:id"          element={<FacultyResultDetail />} />
            <Route path="/faculty/settings"             element={<FacultySettings />} />
            <Route path="/faculty/notifications"        element={<NotificationsPage />} />
          </Route>

          {/* Student area */}
          <Route element={<AppShell requiredRole="Student" />}>
            <Route path="/student/dashboard"        element={<StudentDashboard />} />
            <Route path="/student/results"          element={<StudentResults />} />
            <Route path="/student/results/:id"      element={<StudentResultDetail />} />
            <Route path="/student/profile"          element={<StudentProfile />} />
            <Route path="/student/settings"         element={<StudentSettings />} />
            <Route path="/student/notifications"    element={<NotificationsPage />} />
          </Route>

          {/* Admin area */}
          <Route element={<AdminShell />}>
            <Route path="/admin/faculty"        element={<AdminFacultyPage />} />
            <Route path="/admin/academic-years" element={<AdminAcademicYears />} />
            <Route path="/admin/overview"       element={<AdminFacultyPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
