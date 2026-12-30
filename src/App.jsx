import React from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { SidebarNav } from './components/SidebarNav.jsx';
import { RightRail } from './components/RightRail.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { ItemPage } from './pages/ItemPage.jsx';
import { ProfilePage } from './pages/ProfilePage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { AdminPage } from './pages/AdminPage.jsx';
import { AdminLoginPage } from './pages/AdminLoginPage.jsx';
import { ReviewDetailPage } from './pages/ReviewDetailPage.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="app-shell">
          <SidebarNav />
          <div className="center-column">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/item/:id" element={<ItemPage />} />
              <Route path="/review/:id" element={<ReviewDetailPage />} />
              <Route path="/u/:username" element={<ProfilePage />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route path="/admin" element={<AdminPage />} />
            </Routes>
          </div>
          <RightRail />
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
}
